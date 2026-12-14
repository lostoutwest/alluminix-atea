# NodeMCU-32S bench profile
Board confirmed over esptool on COM21: ESP32-D0WD-V3 revision 3.1, 4 MB flash.
Build: platformio run -d firmware -e nodemcu_32s
Package: python firmware/scripts/package_node32.py
This is a bare-board network-only build. Motor, lights, heater and physical
wall controls remain disabled until a Node32 wiring map is approved and implemented.
GPIO2 is the status LED. Do not reuse C6 GPIO6/7 assignments on classic ESP32.
The partition table contains two 0x1e0000-byte OTA slots within 4 MB.
Updates use hardware ID atea-nodemcu32s-network-v1; C6 packages are rejected.
Device-specific credentials remain in ignored secrets.device.h.
A clean erase clears Wi-Fi commissioning and configuration. Recommission over BLE.
No successful on-device OTA or automatic rollback is claimed by a compile check.
