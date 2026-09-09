# Atea Build Info

Date: 2026-09-09

## Maintained Variants

- MASTER: `npm.cmd run build:master`, then `npm.cmd run cap:sync:android`.
- DEMO: `npm.cmd run build:demo`, then `npm.cmd run cap:sync:android`.
- Firmware for both: `firmware`, environment `seeed_xiao_esp32c6_hbridge`.

## MASTER

MASTER is the complete current application: login/account flow, installer access, BLE commissioning, MQTT device control, roof controls, scenes, schedules, lighting, accessories, safety/weather behavior, timed installer calibration, and Home Show showcase access.

## DEMO

DEMO is built from the same source with Vite mode `demo`. It starts directly in the homeowner app as `Home Show Guest`, avoids cloud sign-in, keeps Installer Mode reachable from Settings, and includes the Home Show showcase.

## Board And Pins

- Board: Seeed Studio XIAO ESP32-C6.
- Driver: BTS7960-style H-bridge.
- Open/RPWM: D8 / GPIO19.
- Close/LPWM: D9 / GPIO20.
- D10 / GPIO18: unused.
- Wall open: D3 / GPIO21 to GND.
- Wall close: D4 / GPIO22 to GND.
- Wall lights: D1 / GPIO1 to GND.
- LED PWM 1: D5 / GPIO23.
- LED PWM 2: D6 / GPIO16.

## Protocol

- Command topic: `atea/{tenantId}/{userId}/{deviceId}/cmd`.
- State topic: `atea/{tenantId}/{userId}/{deviceId}/state`.
- Sensor topic: `atea/{tenantId}/{userId}/{deviceId}/sensors`.
- Louver: `{"cmd":"louver","zone":1,"open":true,"angle":85}`.
- Stop: `{"cmd":"stop","zone":1}`.
- Lights: `{"cmd":"led","zone":1,"on":true,"brightness":153}`.

## Safety Notes

- Motor movement is dead-man in Installer Mode: release sends `stop`.
- Firmware starts RPWM, LPWM, and LED PWM outputs inactive.
- The normal `seeed_xiao_esp32c6` environment remains network-only; the default build is the deliberate H-bridge environment.
- Do not claim physical motor or LED verification from a build alone.

## 2026-09-09 Local Release Hashes

- `outputs/ATEA_MASTER_2026-09-09/Atea-Master-debug.apk`: `b640d09991d2002398767fdad1ec09d6cffec09e7637e17e8bd4f16c012fd79c`
- `outputs/ATEA_MASTER_2026-09-09/atea-master-xiao-c6-bts7960.factory.bin`: `516f138848f30cf90e01b998ace84262e7c98be681b266c8f212901483417e9b`
- `outputs/ATEA_HOME_SHOW_DEMO_2026-09-09/Atea-Home-Show-Demo-debug.apk`: `961d8e3b9b37327c098dda1a17e25c97cdfd3dec84fd1ad6dccf749b771ea5ef`
- `outputs/ATEA_HOME_SHOW_DEMO_2026-09-09/atea-home-show-xiao-c6-bts7960.factory.bin`: `516f138848f30cf90e01b998ace84262e7c98be681b266c8f212901483417e9b`
