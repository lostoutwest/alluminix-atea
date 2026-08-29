#pragma once

// Copy this file to secrets.h and replace the placeholders. secrets.h is
// ignored by git so broker credentials are never committed.
#define MQTT_HOST "your-cluster.s1.eu.hivemq.cloud"
#define MQTT_PORT 8883
#define MQTT_USER "your-device-username"
#define MQTT_PASS "your-device-password"

// Six-digit installer app access PIN. This is the same code entered at the
// app's Installer Mode keypad and is separate from customer credentials.
#define INSTALLER_ACCESS_PIN "replace-with-six-digit-installer-access-pin"
