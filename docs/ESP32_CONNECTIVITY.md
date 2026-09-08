# ESP32 connectivity

## Architecture

The app and ESP32 connect independently to one MQTT broker:

```text
Capacitor/Web app -- WSS/TLS --> MQTT broker <-- MQTT/TLS -- ESP32
```

The ESP32 exposes PIN-protected, encrypted BLE commissioning until handoff. BLE configures installed blocks, Wi-Fi, and the MQTT identity; normal control and telemetry then use MQTT. If a commissioned controller cannot reach Wi-Fi for two minutes, BLE recovery reopens and still requires the device-specific setup PIN.

## Broker configuration

Create separate least-privilege credentials for the app and device. Both identities need access only to one installation topic tree:

```text
atea/{tenantId}/{userId}/{deviceId}/cmd
atea/{tenantId}/{userId}/{deviceId}/state
atea/{tenantId}/{userId}/{deviceId}/sensors
```

Recommended ACLs:

- App: publish `cmd`; subscribe `state` and `sensors`.
- Device: subscribe `cmd`; publish `state` and `sensors`.
- Deny access to every other tenant/user/device topic.

The firmware connects with MQTT TLS on port 8883. The web runtime requires the broker's secure WebSocket listener, commonly exposed separately with a `/mqtt` path. Use the exact WSS URL supplied by your broker.

## App configuration

Copy `.env.example` to `.env.local` and set:

- `VITE_MQTT_URL`: secure WebSocket broker URL (`wss://...`).
- `VITE_MQTT_USERNAME` and `VITE_MQTT_PASSWORD`: app-scoped broker credentials.
- `VITE_MQTT_TENANT_ID`, `VITE_MQTT_USER_ID`, and `VITE_MQTT_DEVICE_ID`: installation identity.

Vite embeds `VITE_*` values in the built application. Broker ACLs are therefore mandatory. For a public production release, replace long-lived passwords with short-lived broker credentials issued by an authenticated backend.

## Production account boundary

The active demo build can connect directly to MQTT for bench testing. Production accounts must authenticate through the cloud account service first. The installer account claims and signs off a controller; only then is a homeowner membership created. The app should receive a short-lived, device-scoped command credential from the backend rather than shipping a shared MQTT password in the APK. Supabase Auth and the installer-first schema in `docs/SUPABASE_INSTALLER_FIRST_SCHEMA.sql` are the planned account boundary; the SQL has not been applied to a cloud project yet.

## Command contract

Commands are JSON objects published to the command topic:

```json
{"cmd":"louver","zone":1,"open":true,"angle":45}
{"cmd":"stop","zone":1}
{"cmd":"led","zone":1,"on":true,"brightness":128}
{"cmd":"heater","on":true,"target":22,"power":50}
{"cmd":"scene","sceneId":"evening"}
{"cmd":"autoClose","enabled":true}
{"cmd":"zonesLocked","locked":true}
{"cmd":"ping"}
```

Omit `zone` to target all enabled zones while they are locked. Angles are degrees from 0 to 85. LED brightness is an 8-bit value from 0 to 255.

The explicitly armed XIAO ESP32-C6 H-bridge bench environment has no position feedback. It accepts only full OPEN, full CLOSE, and STOP, applies a separate 1.5-second one-shot cutoff, and ignores duplicate movement commands without extending that cutoff.

## Presence and telemetry

The firmware publishes retained state with `status: "online"` and registers a retained MQTT last will with `status: "offline"`. The app only shows the ESP32 as online after receiving a device message; connecting to the broker alone is not treated as device presence.

Sensor messages contain rain, wind, RSSI, and device identity. State messages contain firmware version, actuator feedback, movement, lighting, heating, automation, and zone state.

## Hardware safety

Bench-test with actuator and heater power disconnected first. Verify relay polarity, limit/feedback calibration, emergency stop behavior, rain/wind arbitration, and MQTT disconnect behavior before connecting mains-powered heaters or full-size actuators.

The normal `seeed_xiao_esp32c6` environment is network-only. `seeed_xiao_esp32c6_hbridge` is the demo target: D8/GPIO19 drives actuator direction A, D9/GPIO20 drives actuator direction B, and D10/GPIO18 supplies actuator PWM. The wall OPEN and CLOSE momentary inputs are D3/GPIO21 and D4/GPIO22 respectively, and the maintained wall LIGHTS switch is D1/GPIO1; all are wired to GND and internally pulled up. The two separate 24V LED PWM module inputs are D5/GPIO23 and D6/GPIO16. The firmware uses 15kHz actuator PWM, 1kHz LED PWM, debounces wall inputs, stops on release or conflicting inputs, makes the maintained LIGHTS switch authoritative for LED enable, and starts all outputs inactive. Confirm common ground, module input polarity, and external pull-downs before applying motor or LED power.

## XIAO motor direction test

`firmware/motor_direction_test` is a standalone Seeed XIAO ESP32-C6 HC-160A smoke test. It opens for two seconds, stops for two seconds, closes for two seconds, then repeats. It uses D8/D9 for actuator direction and D10 for 15kHz PWM.

Build and upload it from that folder with:

```text
pio run --target upload
```

Connect the actuator to the capital `A/B` output pair. Confirm a shared ground and external pull-downs on the HC-160A direction/PWM inputs before applying motor power.
