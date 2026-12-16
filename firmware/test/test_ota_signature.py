"""Run production manifest verification with OpenSSL adapters for mbedTLS APIs.
This tests the signed byte format and rejection paths; target builds check the
real mbedTLS APIs. Hardware boot/flash remains a separate integration check.
"""
from pathlib import Path
import importlib.util
import json
import struct
import subprocess
import tempfile
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
root=Path(__file__).parents[1]
spec=importlib.util.spec_from_file_location('package_ota',root/'scripts/package_ota.py')
package=importlib.util.module_from_spec(spec);spec.loader.exec_module(package)
key=ec.generate_private_key(ec.SECP256R1())
pem=key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption())
public=key.public_key().public_bytes(serialization.Encoding.PEM,serialization.PublicFormat.SubjectPublicKeyInfo).decode()
image=bytearray(1024);image[0]=0xe9;struct.pack_into('<H',image,12,13);struct.pack_into('<I',image,32,0xabcd5432)
meta=json.loads(package.make_package(bytes(image),'test',pem)[9:512].rstrip(b'\0'))
source=(root/'include/atea_ota.h').read_text()
a=source.index('bool otaVerifyManifest(JsonDocument& manifest) {')
handler=source[a:source.index('\nvoid otaUpload() {',a)]
prefix=r'''
#include <ArduinoJson.h>
#include <openssl/evp.h>
#include <openssl/pem.h>
#include <openssl/sha.h>
#include <cassert>
#include <cctype>
#include <cstring>
#include <cstdint>
#define MBEDTLS_VERSION_MAJOR 3
constexpr int MBEDTLS_PK_ECDSA=1,MBEDTLS_MD_SHA256=2;
struct mbedtls_pk_context{EVP_PKEY* key=nullptr;};
void mbedtls_pk_init(mbedtls_pk_context*){}
void mbedtls_pk_free(mbedtls_pk_context*c){EVP_PKEY_free(c->key);}
int mbedtls_pk_parse_public_key(mbedtls_pk_context*c,const uint8_t* data,size_t size){
 BIO*bio=BIO_new_mem_buf(data,size);c->key=PEM_read_bio_PUBKEY(bio,nullptr,nullptr,nullptr);BIO_free(bio);return c->key?0:-1;
}
bool mbedtls_pk_can_do(mbedtls_pk_context*c,int){return EVP_PKEY_is_a(c->key,"EC");}
int mbedtls_pk_get_bitlen(mbedtls_pk_context*c){return EVP_PKEY_get_bits(c->key);}
int mbedtls_sha256(const uint8_t* data,size_t size,uint8_t*out,int){return SHA256(data,size,out)?0:-1;}
int mbedtls_pk_verify(mbedtls_pk_context*c,int,const uint8_t* digest,size_t digestSize,const uint8_t* signature,size_t signatureSize){
 EVP_PKEY_CTX*ctx=EVP_PKEY_CTX_new(c->key,nullptr);EVP_PKEY_verify_init(ctx);EVP_PKEY_CTX_set_signature_md(ctx,EVP_sha256());
 int ok=EVP_PKEY_verify(ctx,signature,signatureSize,digest,digestSize);EVP_PKEY_CTX_free(ctx);return ok==1?0:-1;
}
size_t otaExpectedBytes=1024;
const char* OTA_HARDWARE="atea-c6-nano-hbridge-v1";
const char* testPublicKey;
#define ATEA_OTA_PUBLIC_KEY_PEM testPublicKey
'''
tests='''
int main(){
 testPublicKey=R"KEY(%s)KEY";
 const char* json=R"JSON(%s)JSON";
 StaticJsonDocument<1024>doc;
 assert(!deserializeJson(doc,json));assert(otaVerifyManifest(doc));
 doc["version"]="forged";assert(!otaVerifyManifest(doc));
 deserializeJson(doc,json);otaExpectedBytes=999;assert(!otaVerifyManifest(doc));otaExpectedBytes=1024;
 deserializeJson(doc,json);doc["sha256"]="0000000000000000000000000000000000000000000000000000000000000000";assert(!otaVerifyManifest(doc));
 deserializeJson(doc,json);doc["signature"]="00";assert(!otaVerifyManifest(doc));
 deserializeJson(doc,json);doc["signature"]="zzzzzzzzzzzzzzzz";assert(!otaVerifyManifest(doc));
 deserializeJson(doc,json);testPublicKey="";assert(!otaVerifyManifest(doc));
}
'''%(public,json.dumps(meta))
with tempfile.TemporaryDirectory() as tmp:
 cpp=Path(tmp)/'signature.cpp';binary=Path(tmp)/'signature';cpp.write_text(prefix+handler+tests)
 subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Werror','-I',str(root/'.pio/libdeps/esp32c6_nano_hbridge/ArduinoJson/src'),str(cpp),'-lcrypto','-o',str(binary)],check=True)
 subprocess.run([str(binary)],check=True)
print('PASS: production signature parser accepts release signer and rejects forged metadata, malformed signatures, missing trust key')
