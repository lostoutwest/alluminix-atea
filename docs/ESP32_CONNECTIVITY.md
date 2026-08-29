# ESP32 connectivity

## Architecture

The app and ESP32 connect independently to one MQTT broker:

```text
Capacitor/Web app -- WSS/TLS --> MQTT broker <-- MQTT/TLS -- ESP32
```

The ESP32 does not expose BLE. Its first-run network identity is provisioned over Serial, after which control and telemetry are remote through MQTT.

## Broker configuration

Create separate least-privilege credentials for the app and device. Both identities need access only to one installation topic tree:

```text
atea/{tenantId}/{userId}/cmd
atea/{tenantId}/{userId}/state
atea/{tenantId}/{userId}/sensors
```

Recommended ACLs:

- App: publish `cmd`; subscribe `state` and `sensors`.
- Device: subscribe `cmd`; publish `state` and `sensors`.
- Deny access to every other tenant/user topic.

The firmware connects with MQTT TLS on port 8883. The web runtime requires the broker's secure WebSocket listener, commonly exposed separately with a `/mqtt` path. Use the exact WSS URL supplied by your broker.

## App configuration

Copy `.env.example` to `.env.local` and set:

- `VITE_MQTT_URL`: secure WebSocket broker URL (`wss://...`).
- `VITE_MQTT_USERNAME` and `VITE_MQTT_PASSWORD`: app-scoped broker credentials.
- `VITE_MQTT_TENANT_ID`, `VITE_MQTT_USER_ID`, and `VITE_MQTT_DEVICE_ID`: installation identity.

Vite embeds `VITE_*` values in the built application. Broker ACLs are therefore mandatory. For a public production release, replace long-lived passwords with short-lived broker credentials issued by an authenticated backend.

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

## Presence and telemetry

The firmware publishes retained state with `status: "online"` and registers a retained MQTT last will with `status: "offline"`. The app only shows the ESP32 as online after receiving a device message; connecting to the broker alone is not treated as device presence.

Sensor messages contain rain, wind, RSSI, and device identity. State messages contain firmware version, actuator feedback, movement, lighting, heating, automation, and zone state.

## Hardware safety

Bench-test with actuator and heater power disconnected first. Verify relay polarity, limit/feedback calibration, emergency stop behavior, rain/wind arbitration, and MQTT disconnect behavior before connecting mains-powered heaters or full-size actuators.
