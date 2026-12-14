"""Package the bare NodeMCU-32S network-only application for local OTA."""
from pathlib import Path
import hashlib
import json
import re
import struct

ROOT = Path(__file__).resolve().parents[1]
HARDWARE = "atea-nodemcu32s-network-v1"
MAX_SIZE = 0x1e0000

def make_package(image, version):
    if len(image) < 288 or len(image) > MAX_SIZE or image[0] != 0xe9:
        raise ValueError("Not a supported Node32 application image")
    if struct.unpack_from("<H", image, 12)[0] != 0:
        raise ValueError("Image is not for classic ESP32")
    if struct.unpack_from("<I", image, 32)[0] != 0xabcd5432:
        raise ValueError("Application description missing; do not use a factory image")
    metadata = dict(hardware=HARDWARE, version=version, size=len(image),
                    sha256=hashlib.sha256(image).hexdigest())
    header = b"ATEAOTA1\n" + json.dumps(metadata, separators=(",", ":")).encode()
    if len(header) >= 512:
        raise ValueError("Package metadata too long")
    return header.ljust(512, b"\0") + image

if __name__ == "__main__":
    source = (ROOT / "include/atea_version.h").read_text(encoding="utf-8")
    version = re.search(r'#define FIRMWARE_VERSION "(v[^"]+-node32-ota)"', source)[1]
    image = (ROOT / ".pio/build/nodemcu_32s/firmware.bin").read_bytes()
    output = ROOT / f"Atea-NodeMCU32S-{version}.atea"
    output.write_bytes(make_package(image, version))
    print(f"Created {output.name}: {output.stat().st_size} bytes")
