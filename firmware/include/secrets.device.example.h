#pragma once

#define MQTT_HOST "your-cluster.s1.eu.hivemq.cloud"
#define MQTT_PORT 8883
#define MQTT_USER "your-device-username"
#define MQTT_PASS "your-device-password"
#define INSTALLER_ACCESS_PIN "replace-with-six-digit-installer-access-pin"

// Supply the corresponding PUBLIC P-256 PEM at the initial USB installation.
// Keep the private signing key outside this repository. Without a public key,
// wireless package installation fails closed; USB flashing remains available.
// #define ATEA_OTA_PUBLIC_KEY_PEM R"KEY(-----BEGIN PUBLIC KEY-----
// ...
// -----END PUBLIC KEY-----
// )KEY"
