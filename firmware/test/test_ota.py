"""Host test the actual upload state machine with stubbed ESP flash/JSON/hash APIs.

This tests ordering, chunking, rejection and interruption. Real ESP validation,
hash implementation, bootloader and radio remain hardware integration checks.
"""
from pathlib import Path
import importlib.util
import json
import struct
import subprocess
import tempfile
import unittest
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.exceptions import InvalidSignature

TEST_KEY = ec.generate_private_key(ec.SECP256R1())
TEST_PEM = TEST_KEY.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())

ROOT = Path(__file__).parents[1]
spec = importlib.util.spec_from_file_location("package_ota", ROOT / "scripts/package_ota.py")
package_ota = importlib.util.module_from_spec(spec)
spec.loader.exec_module(package_ota)


class PackageTests(unittest.TestCase):
    def image(self):
        image = bytearray(1024)
        image[0] = 0xE9
        struct.pack_into("<H", image, 12, 13)
        struct.pack_into("<I", image, 32, 0xABCD5432)
        return bytes(image)

    def test_envelope(self):
        package = package_ota.make_package(self.image(), "test", TEST_PEM)
        self.assertEqual(package[:9], b"ATEAOTA2\n")
        metadata = json.loads(package[9:512].rstrip(b"\0"))
        self.assertEqual(metadata["size"], 1024)
        self.assertEqual(metadata["hardware"], package_ota.HARDWARE)
        self.assertEqual(package[512:], self.image())
        import hashlib
        self.assertEqual(metadata["sha256"], hashlib.sha256(package[512:]).hexdigest())

    def test_rejects_factory_wrong_chip_and_oversize(self):
        wrong_chip = bytearray(self.image())
        struct.pack_into("<H", wrong_chip, 12, 9)
        for image in [b"factory", bytes(wrong_chip), b"\xe9" * (package_ota.MAX_SIZE + 1)]:
            with self.assertRaises(ValueError):
                package_ota.make_package(image, "test", TEST_PEM)

    def test_signature_binds_metadata_and_image(self):
        envelope = package_ota.make_package(self.image(), "test", TEST_PEM)
        meta = json.loads(envelope[9:512].rstrip(b"\0"))
        payload = package_ota.signing_payload(meta["hardware"], meta["version"], meta["size"], meta["sha256"])
        signature = bytes.fromhex(meta["signature"])
        TEST_KEY.public_key().verify(signature, payload, ec.ECDSA(hashes.SHA256()))
        for field, value in [("hardware", "other"), ("version", "forged"), ("size", 999), ("sha256", "0" * 64)]:
            bad = {**meta, field: value}
            payload = package_ota.signing_payload(bad["hardware"], bad["version"], bad["size"], bad["sha256"])
            with self.assertRaises(InvalidSignature):
                TEST_KEY.public_key().verify(signature, payload, ec.ECDSA(hashes.SHA256()))
        with self.assertRaises(InvalidSignature):
            ec.generate_private_key(ec.SECP256R1()).public_key().verify(signature, package_ota.signing_payload(meta["hardware"], meta["version"], meta["size"], meta["sha256"]), ec.ECDSA(hashes.SHA256()))

    def test_partitions(self):
        rows = [line.split(",") for line in (ROOT / "partitions_ota_16mb.csv").read_text().splitlines() if line and not line.startswith("#")]
        previous = 0x9000
        slots = []
        for name, kind, subtype, offset, size, *_ in rows:
            offset, size = int(offset, 0), int(size, 0)
            self.assertGreaterEqual(offset, previous)
            previous = offset + size
            if kind == "app":
                self.assertEqual(offset % 0x10000, 0)
                slots.append(size)
        self.assertEqual(slots, [package_ota.MAX_SIZE] * 2)
        self.assertEqual(previous, 16 * 1024 * 1024)

    def test_upload_handler(self):
        source = (ROOT / "include/atea_ota.h").read_text()
        handler = source[source.index("void otaUpload() {"):source.index("\nvoid initWirelessUpdate()")]
        prefix = r"""
#include <algorithm>
#include <atomic>
#include <cassert>
#include <cstdint>
#include <cstring>
#include <string>
#include <vector>
using std::min;
using String=std::string;
enum { UPLOAD_FILE_START, UPLOAD_FILE_WRITE, UPLOAD_FILE_END, UPLOAD_FILE_ABORTED };
struct HTTPUpload { int status; size_t currentSize; uint8_t* buf; } upload;
struct { HTTPUpload& upload() { return ::upload; } } otaServer;
bool authorized=true, otaReadyToReboot=false, otaReceiving=false, otaWritten=false;
bool parseFail=false, hashFail=false, signatureValid=true;
int beginResult=0, writeResult=0, endResult=0, bootResult=0;
int begins=0, writes=0, aborts=0, ends=0, boots=0;
unsigned long clockNow=100, otaUploadAt=0, otaOpenedAt=100;
std::atomic<bool> otaCancelRequested{false};
unsigned long millis() { return clockNow; }
bool otaAuthorized() { return authorized; }
String otaError, otaExpectedSha;
size_t otaHeaderUsed=0, otaBytes=0, otaExpectedBytes=0;
uint8_t otaHeader[512];
const char* OTA_HARDWARE="atea-c6-nano-hbridge-v1";
const char* manifestHardware=OTA_HARDWARE;
unsigned int manifestSize=1024;
const char* digest="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
struct Variant {
  const char* key;
  const char* operator|(const char*) const { return strcmp(key,"hardware")==0 ? manifestHardware : digest; }
  unsigned int operator|(unsigned int) const { return manifestSize; }
};
template<int N> struct StaticJsonDocument { Variant operator[](const char* key){return {key};} };
template<class T> bool otaVerifyManifest(T&) {return signatureValid;}
template<class T> bool deserializeJson(T&, uint8_t*, size_t) {return parseFail;}
using esp_ota_handle_t=int;
using esp_err_t=int;
constexpr int ESP_OK=0;
struct esp_partition_t {size_t size=0x600000;} partition;
const esp_partition_t* otaTarget=nullptr;
esp_ota_handle_t otaHandle=0;
const esp_partition_t* esp_ota_get_next_update_partition(void*) {return &partition;}
int esp_ota_begin(const esp_partition_t*,size_t,int*) {++begins;return beginResult;}
int esp_ota_write(int,uint8_t*,size_t) {++writes;return writeResult;}
int esp_ota_end(int) {++ends;return endResult;}
int esp_ota_set_boot_partition(const esp_partition_t*) {++boots;return bootResult;}
void otaHashStart() {}
void otaHashAdd(uint8_t*,size_t) {}
String otaHashFinish() {return hashFail?"wrong":digest;}
void otaFail(const char* error) {otaError=error;if(otaReceiving)++aborts;otaReceiving=false;otaWritten=false;}
"""
        tests = r"""
void reset() {
  authorized=true;otaReadyToReboot=otaReceiving=otaWritten=false;
  signatureValid=true;parseFail=hashFail=false;beginResult=writeResult=endResult=bootResult=0;
  begins=writes=aborts=ends=boots=0;manifestHardware=OTA_HARDWARE;manifestSize=1024;
  clockNow=100;otaOpenedAt=100;otaCancelRequested=false;otaError="";
  upload={UPLOAD_FILE_START,0,nullptr};otaUpload();
}
void stream(size_t chunk, size_t count=1536, bool goodMagic=true) {
  std::vector<uint8_t> bytes(count, 0);
  memcpy(bytes.data(),goodMagic?"ATEAOTA2\n":"WRONGMAGC",9);
  for(size_t i=0;i<bytes.size();i+=chunk) {
    upload={UPLOAD_FILE_WRITE,min(chunk,bytes.size()-i),bytes.data()+i};otaUpload();
  }
}
void finish() { upload={UPLOAD_FILE_END,0,nullptr};otaUpload(); }
int main() {
  for(size_t chunk : {1,7,511,512,513,1024,2048}) {
    reset();stream(chunk);assert(boots==0 && !otaWritten);finish();
    assert(otaWritten && boots==0 && ends==1 && otaBytes==1024);
  }
  reset();stream(100,1000);finish();assert(!otaWritten && boots==0 && aborts==1);
  reset();stream(100,1600);finish();assert(!otaWritten && boots==0 && aborts==1);
  reset();stream(100,1536,false);finish();assert(!otaWritten && begins==0);
  reset();signatureValid=false;stream(700);finish();assert(!otaWritten && begins==0);
  reset();parseFail=true;stream(700);finish();assert(!otaWritten && begins==0);
  reset();manifestHardware="other";stream(700);finish();assert(!otaWritten && begins==0);
  reset();manifestSize=0x600001;stream(700);finish();assert(!otaWritten && begins==0);
  reset();hashFail=true;stream(700);finish();assert(!otaWritten && ends==0 && boots==0 && aborts==1);
  reset();beginResult=1;stream(700);finish();assert(!otaWritten && boots==0 && aborts==0);
  reset();writeResult=1;stream(700);finish();assert(!otaWritten && boots==0 && aborts==1);
  reset();endResult=1;stream(700);finish();assert(!otaWritten && boots==0);
  reset();authorized=false;stream(700);finish();assert(!otaWritten && begins==0);
  reset();stream(700);upload={UPLOAD_FILE_ABORTED,0,nullptr};otaUpload();assert(aborts==1 && boots==0);
  reset();clockNow+=300001;stream(700);finish();assert(!otaWritten && begins==0);
  reset();otaCancelRequested=true;stream(700);finish();assert(!otaWritten && begins==0);
  reset();clockNow+=600001;stream(700);finish();assert(!otaWritten && begins==0);
}
"""
        # Replace C string double escape used inside the Python raw fixture.
        tests = tests.replace(r"ATEAOTA2\\n", r"ATEAOTA2\n")
        with tempfile.TemporaryDirectory() as tmp:
            cpp = Path(tmp) / "ota.cpp"
            binary = Path(tmp) / "ota"
            cpp.write_text(prefix + handler + tests)
            subprocess.run(["g++", "-std=c++17", "-Wall", "-Wextra", "-Werror", str(cpp), "-o", str(binary)], check=True)
            subprocess.run([str(binary)], check=True)


if __name__ == "__main__":
    unittest.main()
