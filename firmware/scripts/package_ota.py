"""Create an Atea OTA envelope from the Nano build's application image.

Usage: python firmware/scripts/package_ota.py
The initial USB flash uses PlatformIO's bootloader/partition/app images;
wireless updates use only the .atea package made here.
"""
from pathlib import Path
import hashlib
import json
import re
import struct

ROOT = Path(__file__).resolve().parents[1]
HARDWARE = "atea-c6-nano-hbridge-v1"
HEADER_SIZE = 512
MAGIC = b"ATEAOTA1\n"
MAX_SIZE = 0x600000


def make_package(image: bytes, version: str) -> bytes:
    # Espressif image header: magic at 0, target chip ID uint16 at 12.
    if len(image) < 288 or len(image) > MAX_SIZE or image[0] != 0xE9:
        raise ValueError("Not a supported application image")
    if struct.unpack_from("<H", image, 12)[0] != 13:
        raise ValueError("Image is not for ESP32-C6")
    # The app description starts after the 24-byte image/8-byte segment headers.
    if struct.unpack_from("<I", image, 32)[0] != 0xABCD5432:
        raise ValueError("ESP app description missing; do not use a factory image")
    metadata = {
        "hardware": HARDWARE,
        "version": version,
        "size": len(image),
        "sha256": hashlib.sha256(image).hexdigest(),
    }
    header = MAGIC + json.dumps(metadata, separators=(",", ":")).encode()
    if len(header) >= HEADER_SIZE:
        raise ValueError("Package metadata too long")
    return header.ljust(HEADER_SIZE, b"\0") + image


def main():
    source = (ROOT / "include/atea_version.h").read_text(encoding="utf-8")
    version = re.search(r'#else\s*\n#define FIRMWARE_VERSION\s+"([^"]+)"', source)[1]
    image_path = ROOT / ".pio/build/esp32c6_nano_hbridge/firmware.bin"
    package = make_package(image_path.read_bytes(), version)
    output = ROOT / f"Atea-C6-Nano-{version}.atea"
    output.write_bytes(package)
    print(f"Created {output.name} ({len(package)} bytes)")


if __name__ == "__main__":
    main()
