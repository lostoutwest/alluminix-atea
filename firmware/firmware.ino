/*
 ╔══════════════════════════════════════════════════════════════════╗
 ║  ATEA AUTOMATION  ·  ESP32 Control Box Firmware  v1.0           ║
 ║  Hardware: ESP32-S3 DevKit (or ESP32 DevKit v4)                 ║
 ╠══════════════════════════════════════════════════════════════════╣
 ║  SUPPORTED HARDWARE                                             ║
 ║  ─ LINAK LA25 actuators (up to 4 zones)                        ║
 ║  ─ 24V warm white LED strips via N-channel MOSFET              ║
 ║  ─ Bromac 230V heater via relay                                 ║
 ║  ─ Optical rain sensor (analog)                                 ║
 ║  ─ Wind anemometer (pulse counter, optional)                    ║
 ║  ─ MeanWell HLG-480H-24 (24V rail)                             ║
 ╚══════════════════════════════════════════════════════════════════╝

 ══════════════════════════════════════════════════════════════════
  WIRING GUIDE
 ══════════════════════════════════════════════════════════════════

  LINAK LA25 ACTUATOR (repeat per zone, up to 4)
  ─────────────────────────────────────────────
  Wire colour   Function              ESP32 connection
  Brown         24V +                 24V PSU +
  Blue          GND                   Common GND
  Red           Extend (open)         Via relay → 24V+ (active HIGH)
  Black         Retract (close)       Via relay → 24V+ (active HIGH)
  Violet        0–10V position        Voltage divider → ADC input
                feedback              (10kΩ to GND, 3.3kΩ series)
                                      Output: 0–3.1V range for ESP32

  Note: Never drive Red and Black HIGH simultaneously — damage will occur.
  Use two relays per zone (extend relay + retract relay), interlock in firmware.

  ZONE RELAY PINS (extend / retract pairs)
  GPIO 18  →  Zone 1 EXTEND relay (active HIGH → LA25 red wire via relay)
  GPIO 19  →  Zone 1 RETRACT relay (active HIGH → LA25 black wire via relay)
  GPIO 20  →  Zone 2 EXTEND relay
  GPIO 21  →  Zone 2 RETRACT relay
  GPIO 35  →  Zone 3 EXTEND relay
  GPIO 36  →  Zone 3 RETRACT relay
  GPIO 37  →  Zone 4 EXTEND relay
  GPIO 38  →  Zone 4 RETRACT relay

  POSITION FEEDBACK (violet wire, one per zone)
  GPIO 1  (ADC) →  Zone 1 feedback (via voltage divider)
  GPIO 2  (ADC) →  Zone 2 feedback
  GPIO 3  (ADC) →  Zone 3 feedback
  GPIO 4  (ADC) →  Zone 4 feedback

  Voltage divider per zone:
  LA25 violet (0–10V) ── 10kΩ ── ADC pin ── 3.3kΩ ── GND
  This scales 0–10V to 0–2.5V (safe for ESP32 3.3V ADC)

  24V LED STRIPS (warm white, per zone)
  GPIO 5   →  MOSFET gate Zone 1 (IRLZ44N or similar logic-level)
  GPIO 6   →  MOSFET gate Zone 2
  GPIO 7   →  MOSFET gate Zone 3
  GPIO 8   →  MOSFET gate Zone 4
  MOSFET drain → LED strip V- (24V common)
  MOSFET source → GND
  LED strip V+ → 24V PSU +

  HEATER (Bromac 230V)
  GPIO 9   →  Relay IN (active LOW, 230V relay coil)
  !! 230V MAINS — must be wired by licensed electrician !!

  SENSORS
  GPIO 10  →  Rain sensor signal (optical, analog ADC)
              Dry = high (3.3V), Wet = low (~0.5V)
  GPIO 11  →  Wind anemometer pulse (interrupt, optional)
              Floating when not installed — use INPUT_PULLUP

  STATUS LED
  GPIO 2   →  Onboard LED (WiFi / MQTT heartbeat)

  POWER SUPPLY
  VIN (ESP32) →  5V from buck converter off 24V rail
  Relays      →  12V or 24V coil (match relay spec)
  Common GND  →  All grounds tied together

 ══════════════════════════════════════════════════════════════════
  REQUIRED LIBRARIES (Arduino Library Manager)
  ─ PubSubClient       by Nick O'Leary      (MQTT)
  ─ ArduinoJson        by Benoit Blanchon   (JSON v6+)
  ─ Preferences        (built-in ESP32)     (NVS flash)
  ─ WiFiClientSecure   (built-in ESP32)     (TLS)

  BOARD: ESP32-S3 Dev Module  (or ESP32 Dev Module)
  UPLOAD SPEED: 921600
  PARTITION SCHEME: Default 4MB with spiffs
 ══════════════════════════════════════════════════════════════════
*/

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include "secrets.h"

// ── DEVICE IDENTITY ────────────────────────────────────────────
#define FIRMWARE_VERSION    "v1.0.1"
#define HARDWARE_REV        "r1"
#define MAX_ZONES           4

// The current GPIO map is for ESP32-S3 hardware. On a classic ESP32,
// GPIO 6-11 are connected to flash and GPIO 35-38 cannot drive outputs.
// Keep networking/provisioning alive, but block hardware I/O until the
// production classic-ESP32 pin map is supplied.
#if defined(CONFIG_IDF_TARGET_ESP32S3)
  #define ATEA_HARDWARE_IO_ENABLED 1
#else
  #define ATEA_HARDWARE_IO_ENABLED 0
#endif

// ── NETWORK CONFIG (set at provisioning, stored in NVS) ────────
// These are overridden by NVS values after first provisioning.
// Change these for initial flashing only.
#define DEFAULT_WIFI_SSID   "Pay Me B#TC#"
#define DEFAULT_WIFI_PASS   "Weeeeeeee505"
#define DEFAULT_DEVICE_ID   "ATEACONTROLBOX"

// ── MQTT — HiveMQ Cloud (free tier) ───────────────────────────
// Broker credentials live in ignored firmware/secrets.h. Copy
// firmware/secrets.example.h when setting up a fresh checkout.

// ── GPIO MAP ───────────────────────────────────────────────────
// Relay pins per zone [extend, retract]
const int RELAY_EXTEND[MAX_ZONES]  = {18, 20, 35, 37};
const int RELAY_RETRACT[MAX_ZONES] = {19, 21, 36, 38};

// ADC feedback pins per zone (violet wire via voltage divider)
const int ADC_FEEDBACK[MAX_ZONES]  = {1, 2, 3, 4};

// LED MOSFET PWM pins per zone
const int LED_PWM[MAX_ZONES]       = {5, 6, 7, 8};

// Other
#define PIN_HEATER_RELAY    9    // Active LOW (230V relay coil)
#define PIN_RAIN_SENSOR     10   // Analog — dry=high, wet=low
#define PIN_WIND_PULSE      11   // Interrupt — anemometer pulse
#define PIN_STATUS_LED      2    // Onboard LED

// ── PWM CONFIG ─────────────────────────────────────────────────
#define PWM_FREQ            1000    // 1kHz for MOSFET dimming
#define PWM_RESOLUTION      8       // 8-bit (0–255)
#define PWM_CHANNEL_BASE    0       // Channels 0–3 for 4 zones

// ── THRESHOLDS ─────────────────────────────────────────────────
#define RAIN_THRESHOLD      1500    // ADC < this = rain detected
#define WIND_PULSES_PER_KMH 1.2f
#define ACTUATOR_RUNTIME_MS 25000   // Max 25s full travel, safety cutoff

// ── STATE STRUCTURES ───────────────────────────────────────────
struct ZoneState {
  bool    enabled       = false;
  bool    isOpen        = false;
  float   angleDeg      = 0;
  float   targetAngle   = 0;
  bool    moving        = false;
  unsigned long moveStart = 0;
  // Calibration (from installer, stored in NVS)
  float   openLimit     = 85.0f;
  float   closeLimit    = 0.0f;
  int     feedbackMin   = 200;   // ADC at full close
  int     feedbackMax   = 3700;  // ADC at full open
};

struct SystemState {
  // LED
  bool    ledOn         = false;
  uint8_t brightness    = 60;
  uint8_t ledR          = 255;
  uint8_t ledG          = 190;
  uint8_t ledB          = 120;
  // Heater
  bool    heaterOn      = false;
  uint8_t heaterTarget  = 22;
  uint8_t heaterPower   = 50;
  // Automation
  bool    autoCloseRain = true;
  bool    windSensorEnabled = false;
  float   windThreshold = 40.0f;
  float   windReliefAngle = 70.0f;
  bool    zonesLocked   = true;
  // Active scene
  char    activeScene[16] = "";
};

struct SensorData {
  bool    raining       = false;
  int     rainRaw       = 0;
  float   windSpeedKmh  = 0;
  volatile unsigned long windPulses = 0;
  unsigned long lastWindCalc = 0;
};

// ── GLOBALS ────────────────────────────────────────────────────
ZoneState   zones[MAX_ZONES];
SystemState sys;
SensorData  sensors;
Preferences prefs;
WiFiClientSecure wifiClient;
PubSubClient     mqtt(wifiClient);

// MQTT topics (built at runtime from device ID)
String TOPIC_CMD;
String TOPIC_STATE;
String TOPIC_SENSOR;
String DEVICE_ID = DEFAULT_DEVICE_ID;

// Timing
unsigned long lastSensorRead    = 0;
unsigned long lastStatePublish  = 0;
unsigned long lastMqttRetry     = 0;
unsigned long lastHeartbeat     = 0;
bool          stateChanged      = false;

// Arduino IDE does not always auto-generate prototypes carrying IRAM_ATTR.
void IRAM_ATTR windISR();

// ── HiveMQ Cloud Root CA ───────────────────────────────────────
// Download from: https://www.hivemq.com/blog/mqtt-client-library-encyclopedia-arduino-esp32/
const char* MQTT_ROOT_CA = R"EOF(
-----BEGIN CERTIFICATE-----
MIIFazCCA1OgAwIBAgIRAIIQz7DSQONZRGPgu2OCiwAwDQYJKoZIhvcNAQELBQAw
TzELMAkGA1UEBhMCVVMxKTAnBgNVBAoTIEludGVybmV0IFNlY3VyaXR5IFJlc2Vh
cmNoIEdyb3VwMRUwEwYDVQQDEwxJU1JHIFJvb3QgWDEwHhcNMTUwNjA0MTEwNDM4
WhcNMzUwNjA0MTEwNDM4WjBPMQswCQYDVQQGEwJVUzEpMCcGA1UEChMgSW50ZXJu
ZXQgU2VjdXJpdHkgUmVzZWFyY2ggR3JvdXAxFTATBgNVBAMTDElTUkcgUm9vdCBY
MTCCAiIwDQYJKoZIhvcNAQEBBQADggIPADCCAgoCggIBAK3oJHP0FDfzm54rVygc
h77ct984kIxuPOZXoHj3dcKi/vVqbvYATyjb3miGbESTtrFj/RQSa78f0uoxmyF+
0TM8ukj13Xnfs7j/EvEhmkvBioZxaUpmZmyPfjxwv60pIgbz5MDmgK7iS4+3mX6U
A5/TR5d8mUgjU+g4rk8Kb4Mu0UlXjIB0ttov0DiNewNwIRt18jA8+o+u3dpjq+sW
T8KOEUt+zwvo/7V3LvSye0rgTBIlDHCNAymg4VMk7BPZ7hm/ELNKjD+Jo2FR3qyH
B5T0Y3HsLuJvW5iB4YlcNHlsdu87kGJ55tukmi8mxdAQ4Q7e2RCOFvu396j3x+UC
B5iPNgiV5+I3lg02dZ77DnKxHZu8A/lJBdiB3QW0KtZB6awBdpUKD9jf1b0SHzUv
KBds0pjBqAlkd25HN7rOrFleaJ1/ctaJxQZBKT5ZPt0m9STJEadao0xAH0ahmbWn
OlFuhjuefXKnEgV4We0+UXgVCwOPjdAvBbI+e0ocS3MFEvzG6uBQE3xDk3SzynTn
jh8BCNAw1FtxNrQHusEwMFxIt4I7mKZ9YIqioymCzLq9gwQbooMDQaHWBfEbwrbw
qHyGO0aoSCqI3Haadr8faqU9GY/rOPNk3sgrDQoo//fb4hVC1CLQJ13hef4Y53CI
rU7m2Ys6xt0nUW7/vGT1M0NPAgMBAAGjQjBAMA4GA1UdDwEB/wQEAwIBBjAPBgNV
HRMBAf8EBTADAQH/MB0GA1UdDgQWBBR5tFnme7bl5AFzgAiIyBpY9umbbjANBgkq
hkiG9w0BAQsFAAOCAgEAVR9YqbyyqFDQDLHYGmkgJykIrGF1XIpu+ILlaS/V9lZL
ubhzEFnTIZd+50xx+7LSYK05qAvqFyFWhfFQDlnrzuBZ6brJFe+GnY+EgPbk6ZGQ
3BebYhtF8GaV0nxvwuo77x/Py9auJ/GpsMiu/X1+mvoiBOv/2X/qkSsisRcOj/KK
NFtY2PwByVS5uCbMiogziUwthDyC3+6WVwW6LLv3xLfHTjuCvjHIInNzktHCgKQ5
ORAzI4JMPJ+GslWYHb4phowim57iaztXOoJwTdwJx4nLCgdNbOhdjsnvzqvHu7Ur
TkXWStAmzOVyyghqpZXjFaH3pO3JLF+l+/+sKAIuvtd7u+Nxe5AW0wdeRlN8NwdC
jNPElpzVmbUq4JUagEiuTDkHzsxHpFKVK7q4+63SM1N95R1NbdWhscdCb+ZAJzVc
oyi3B43njTOQ5yOf+1CceWxG1bQVs5ZufpsMljq4Ui0/1lvh+wjChP4kqKOJ2qxq
4RgqsahDYVvTH9w7jXbyLeiNdd8XM2w9U/t7y0Ff/9yi0GE44Za4rF2LN9d11TPA
mRGunUHBcnWEvgJBQl9nJEiU0Zsnvgc/ubhPgXRR4Xq37Z0j4r7g1SgEEzwxA57d
emyPxgcYxn/eR44/KJ4EBs+lVDR3veyJm+kXQ99b21/+jh5Xos1AnX5iItreGCc=
-----END CERTIFICATE-----
)EOF";

// ══════════════════════════════════════════════════════════════
//  SETUP
// ══════════════════════════════════════════════════════════════
void setup() {
  Serial.begin(115200);
  Serial.println("\n╔═══════════════════════════════╗");
  Serial.println("║  ATEA AUTOMATION  ·  v1.0.0  ║");
  Serial.println("╚═══════════════════════════════╝");

  // Load config from NVS flash
  loadConfig();

#if ATEA_HARDWARE_IO_ENABLED
  // GPIO setup
  initGPIO();

  // PWM channels for LED dimming
  for (int i = 0; i < MAX_ZONES; i++) {
#if ESP_ARDUINO_VERSION_MAJOR >= 3
    ledcAttachChannel(LED_PWM[i], PWM_FREQ, PWM_RESOLUTION, PWM_CHANNEL_BASE + i);
    ledcWriteChannel(PWM_CHANNEL_BASE + i, 0);  // Start off
#else
    ledcSetup(PWM_CHANNEL_BASE + i, PWM_FREQ, PWM_RESOLUTION);
    ledcAttachPin(LED_PWM[i], PWM_CHANNEL_BASE + i);
    ledcWrite(PWM_CHANNEL_BASE + i, 0);  // Start off
#endif
  }

  // Heater relay off
  digitalWrite(PIN_HEATER_RELAY, HIGH);

  // Wind sensor interrupt
  if (sys.windSensorEnabled) {
    pinMode(PIN_WIND_PULSE, INPUT_PULLUP);
    attachInterrupt(digitalPinToInterrupt(PIN_WIND_PULSE), windISR, FALLING);
    Serial.println("✓ Wind sensor enabled");
  } else {
    Serial.println("  Wind sensor disabled (not installed)");
  }
#else
  Serial.println("⚠ SAFE MODE: classic ESP32 detected; S3 hardware GPIO disabled");
#endif

  // Connect WiFi
  connectWiFi();

  // Setup MQTT
  wifiClient.setCACert(MQTT_ROOT_CA);
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  mqtt.setBufferSize(1024);
  connectMQTT();

#if ATEA_HARDWARE_IO_ENABLED
  // Apply saved state to hardware
  applyLED(-1);      // All zones
  applyHeater();
#endif

  Serial.println("✓ Ready");
#if ATEA_HARDWARE_IO_ENABLED
  statusBlinks(3);
#endif
}

// ══════════════════════════════════════════════════════════════
//  MAIN LOOP
// ══════════════════════════════════════════════════════════════
void loop() {
  unsigned long now = millis();

  // Accept first-run provisioning commands at any time.
  checkSerialProvisioning();

  // ── MQTT keepalive ──
  if (!mqtt.connected()) {
    if (now - lastMqttRetry > 5000) {
      lastMqttRetry = now;
      connectMQTT();
    }
  }
  mqtt.loop();

  // ── Sensor read every 5s ──
  if (ATEA_HARDWARE_IO_ENABLED && now - lastSensorRead > 5000) {
    lastSensorRead = now;
    readSensors();
    runSafetyLogic();
    publishSensors();
  }

  // ── Wind speed calculation every 3s ──
  if (ATEA_HARDWARE_IO_ENABLED && sys.windSensorEnabled && now - sensors.lastWindCalc > 3000) {
    float elapsed = (now - sensors.lastWindCalc) / 1000.0f;
    sensors.windSpeedKmh = (sensors.windPulses / elapsed) / WIND_PULSES_PER_KMH;
    sensors.windPulses = 0;
    sensors.lastWindCalc = now;
  }

  // ── Actuator safety cutoff ──
  // Stop any zone that's been moving longer than ACTUATOR_RUNTIME_MS
  if (ATEA_HARDWARE_IO_ENABLED) {
    for (int i = 0; i < MAX_ZONES; i++) {
      if (zones[i].moving && (now - zones[i].moveStart > ACTUATOR_RUNTIME_MS)) {
        stopZone(i);
        Serial.printf("⚠ Zone %d safety cutoff — max runtime exceeded\n", i+1);
        stateChanged = true;
      }
    }
  }

  // ── Publish state heartbeat every 30s or on change ──
  if (stateChanged || (now - lastStatePublish > 30000)) {
    lastStatePublish = now;
    stateChanged = false;
    publishState();
    saveState();
  }

  // ── Status LED ──
  if (ATEA_HARDWARE_IO_ENABLED) {
    if (mqtt.connected()) {
      digitalWrite(PIN_STATUS_LED, (now / 2000) % 2);  // Slow blink
    } else {
      digitalWrite(PIN_STATUS_LED, (now / 200) % 2);   // Fast blink
    }
  }
}

// ══════════════════════════════════════════════════════════════
//  MQTT MESSAGE HANDLER
//  Topic: atea/{tenantId}/{userId}/cmd
// ══════════════════════════════════════════════════════════════
void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  Serial.printf("\n📨 CMD [%s]\n", topic);

  StaticJsonDocument<512> doc;
  if (deserializeJson(doc, payload, length)) {
    Serial.println("  ✗ JSON parse error");
    return;
  }

  const char* cmd = doc["cmd"] | "";

  // ── LOUVER CONTROL ──
  if (strcmp(cmd, "louver") == 0) {
    int zoneIdx = doc["zone"] | -1;  // -1 = all zones (when locked)
    bool openCmd = doc["open"] | false;
    float angle  = doc["angle"] | (openCmd ? 60.0f : 0.0f);

    if (zoneIdx == -1 || sys.zonesLocked) {
      // All zones
      for (int i = 0; i < MAX_ZONES; i++) {
        if (zones[i].enabled) moveZoneTo(i, angle);
      }
    } else if (zoneIdx >= 1 && zoneIdx <= MAX_ZONES) {
      moveZoneTo(zoneIdx - 1, angle);
    }
  }

  // ── LED ──
  else if (strcmp(cmd, "led") == 0) {
    if (doc.containsKey("on"))         sys.ledOn      = doc["on"].as<bool>();
    if (doc.containsKey("brightness")) sys.brightness = doc["brightness"].as<uint8_t>();
    if (doc.containsKey("r"))          sys.ledR       = doc["r"].as<uint8_t>();
    if (doc.containsKey("g"))          sys.ledG       = doc["g"].as<uint8_t>();
    if (doc.containsKey("b"))          sys.ledB       = doc["b"].as<uint8_t>();
    int zoneIdx = doc["zone"] | -1;
    applyLED(zoneIdx == -1 ? -1 : zoneIdx - 1);
  }

  // ── HEATER ──
  else if (strcmp(cmd, "heater") == 0) {
    if (doc.containsKey("on"))     sys.heaterOn     = doc["on"].as<bool>();
    if (doc.containsKey("target")) sys.heaterTarget = doc["target"].as<uint8_t>();
    if (doc.containsKey("power"))  sys.heaterPower  = doc["power"].as<uint8_t>();
    applyHeater();
  }

  // ── SCENE ──
  else if (strcmp(cmd, "scene") == 0) {
    const char* sceneId = doc["sceneId"] | "off";
    applyScene(sceneId);
  }

  // ── AUTO SETTINGS ──
  else if (strcmp(cmd, "autoClose") == 0) {
    sys.autoCloseRain = doc["enabled"] | true;
  }

  // ── ZONES LOCK ──
  else if (strcmp(cmd, "zonesLocked") == 0) {
    sys.zonesLocked = doc["locked"] | true;
  }

  // ── STOP ──
  else if (strcmp(cmd, "stop") == 0) {
    int zoneIdx = doc["zone"] | -1;
    if (zoneIdx == -1) { for (int i=0;i<MAX_ZONES;i++) stopZone(i); }
    else stopZone(zoneIdx - 1);
  }

  // ── PING ──
  else if (strcmp(cmd, "ping") == 0) {
    publishState();
    return;
  }

  // ── OTA ──
  else if (strcmp(cmd, "ota") == 0) {
    const char* url = doc["url"] | "";
    if (strlen(url) > 0) performOTA(url);
    return;
  }

  stateChanged = true;
}

// ══════════════════════════════════════════════════════════════
//  ACTUATOR CONTROL — LINAK LA25
// ══════════════════════════════════════════════════════════════

void moveZoneTo(int idx, float targetDeg) {
  if (!ATEA_HARDWARE_IO_ENABLED) {
    Serial.println("⚠ Actuator command ignored in safe mode");
    return;
  }
  if (idx < 0 || idx >= MAX_ZONES || !zones[idx].enabled) return;
  targetDeg = constrain(targetDeg, zones[idx].closeLimit, zones[idx].openLimit);
  zones[idx].targetAngle = targetDeg;

  float current = readFeedbackDeg(idx);
  float diff = targetDeg - current;

  if (abs(diff) < 2.0f) {
    stopZone(idx);
    Serial.printf("  Zone %d already at %.1f° — no move\n", idx+1, current);
    return;
  }

  if (diff > 0) {
    // Extend (open) — energise extend relay, release retract
    digitalWrite(RELAY_RETRACT[idx], LOW);
    delay(50); // Safety interlock delay
    digitalWrite(RELAY_EXTEND[idx], HIGH);
    Serial.printf("  Zone %d → EXTEND to %.1f° (from %.1f°)\n", idx+1, targetDeg, current);
  } else {
    // Retract (close) — energise retract relay, release extend
    digitalWrite(RELAY_EXTEND[idx], LOW);
    delay(50);
    digitalWrite(RELAY_RETRACT[idx], HIGH);
    Serial.printf("  Zone %d → RETRACT to %.1f° (from %.1f°)\n", idx+1, targetDeg, current);
  }

  zones[idx].moving    = true;
  zones[idx].moveStart = millis();
  zones[idx].isOpen    = (targetDeg > 5.0f);
  zones[idx].angleDeg  = targetDeg;

  // Start position monitoring task
  xTaskCreate(monitorZoneTask, "zoneMonitor", 2048, (void*)(intptr_t)idx, 1, NULL);
}

// FreeRTOS task: monitors feedback and stops actuator when target reached
void monitorZoneTask(void* param) {
  int idx = (intptr_t)param;
  float target = zones[idx].targetAngle;
  TickType_t start = xTaskGetTickCount();

  while (zones[idx].moving) {
    float current = readFeedbackDeg(idx);
    float diff = abs(current - target);

    Serial.printf("    Zone %d feedback: %.1f° → target %.1f° (diff %.1f°)\n", idx+1, current, target, diff);

    if (diff < 3.0f) {
      stopZone(idx);
      zones[idx].angleDeg = current;
      Serial.printf("  ✓ Zone %d reached %.1f°\n", idx+1, current);
      stateChanged = true;
      break;
    }

    // Timeout check
    if ((xTaskGetTickCount() - start) > pdMS_TO_TICKS(ACTUATOR_RUNTIME_MS)) {
      stopZone(idx);
      Serial.printf("  ⚠ Zone %d timeout\n", idx+1);
      break;
    }

    vTaskDelay(pdMS_TO_TICKS(200)); // Check every 200ms
  }
  vTaskDelete(NULL);
}

void stopZone(int idx) {
  if (!ATEA_HARDWARE_IO_ENABLED) return;
  if (idx < 0 || idx >= MAX_ZONES) return;
  digitalWrite(RELAY_EXTEND[idx],  LOW);
  digitalWrite(RELAY_RETRACT[idx], LOW);
  zones[idx].moving = false;
  Serial.printf("  Zone %d STOPPED\n", idx+1);
}

float readFeedbackDeg(int idx) {
  if (!ATEA_HARDWARE_IO_ENABLED) return 0;
  if (idx < 0 || idx >= MAX_ZONES) return 0;
  int raw = analogRead(ADC_FEEDBACK[idx]);  // 12-bit: 0–4095
  raw = constrain(raw, zones[idx].feedbackMin, zones[idx].feedbackMax);
  float pct = (float)(raw - zones[idx].feedbackMin) / (zones[idx].feedbackMax - zones[idx].feedbackMin);
  return zones[idx].closeLimit + pct * (zones[idx].openLimit - zones[idx].closeLimit);
}

// ══════════════════════════════════════════════════════════════
//  LED CONTROL — 24V warm white via MOSFET PWM
// ══════════════════════════════════════════════════════════════

void applyLED(int zoneIdx) {
  if (!ATEA_HARDWARE_IO_ENABLED) {
    Serial.println("⚠ LED command ignored in safe mode");
    return;
  }
  // zoneIdx = -1 means all zones
  uint8_t pwmVal = sys.ledOn ? sys.brightness : 0;

  int start = (zoneIdx == -1) ? 0 : zoneIdx;
  int end   = (zoneIdx == -1) ? MAX_ZONES : zoneIdx + 1;

  for (int i = start; i < end; i++) {
    if (zones[i].enabled || zoneIdx == -1) {
#if ESP_ARDUINO_VERSION_MAJOR >= 3
      ledcWriteChannel(PWM_CHANNEL_BASE + i, pwmVal);
#else
      ledcWrite(PWM_CHANNEL_BASE + i, pwmVal);
#endif
    }
  }
  Serial.printf("  LED → %s %d%% (PWM %d)\n", sys.ledOn?"ON":"OFF", sys.brightness, pwmVal);
}

// ══════════════════════════════════════════════════════════════
//  HEATER — Bromac 230V via relay
// ══════════════════════════════════════════════════════════════

void applyHeater() {
  if (!ATEA_HARDWARE_IO_ENABLED) {
    Serial.println("⚠ Heater command ignored in safe mode");
    return;
  }
  // Active LOW relay
  digitalWrite(PIN_HEATER_RELAY, sys.heaterOn ? LOW : HIGH);
  Serial.printf("  Heater → %s (target %d°C)\n", sys.heaterOn ? "ON" : "OFF", sys.heaterTarget);
}

// ══════════════════════════════════════════════════════════════
//  SCENE PRESETS
// ══════════════════════════════════════════════════════════════

void applyScene(const char* sceneId) {
  Serial.printf("  Scene → %s\n", sceneId);
  strncpy(sys.activeScene, sceneId, 15);

  if      (strcmp(sceneId, "entertain") == 0) { moveAllZones(75); sys.brightness=165; sys.ledOn=true;  sys.heaterOn=false; }
  else if (strcmp(sceneId, "shade")     == 0) { moveAllZones(15); sys.brightness=76;  sys.ledOn=true;  sys.heaterOn=false; }
  else if (strcmp(sceneId, "evening")   == 0) { moveAllZones(50); sys.brightness=115; sys.ledOn=true;  sys.heaterOn=true;  sys.heaterTarget=23; }
  else if (strcmp(sceneId, "storm")     == 0) { moveAllZones(0);  sys.brightness=0;   sys.ledOn=false; sys.heaterOn=false; }
  else if (strcmp(sceneId, "sunrise")   == 0) { moveAllZones(85); sys.brightness=230; sys.ledOn=true;  sys.heaterOn=false; }
  else if (strcmp(sceneId, "open")      == 0) { moveAllZones(90); sys.brightness=0;   sys.ledOn=false; sys.heaterOn=false; }
  else /* off */                              { moveAllZones(0);  sys.brightness=0;   sys.ledOn=false; sys.heaterOn=false; }

  applyLED(-1);
  applyHeater();
}

void moveAllZones(float deg) {
  for (int i = 0; i < MAX_ZONES; i++) {
    if (zones[i].enabled) moveZoneTo(i, deg);
  }
}

// ══════════════════════════════════════════════════════════════
//  SENSORS
// ══════════════════════════════════════════════════════════════

void readSensors() {
  if (!ATEA_HARDWARE_IO_ENABLED) return;
  // Rain sensor — optical, analog
  sensors.rainRaw  = analogRead(PIN_RAIN_SENSOR);
  sensors.raining  = (sensors.rainRaw < RAIN_THRESHOLD);  // Low = wet

  Serial.printf("  Sensors: Rain=%s (ADC:%d)  Wind=%.1fkm/h\n",
    sensors.raining ? "YES" : "no", sensors.rainRaw, sensors.windSpeedKmh);
}

// ══════════════════════════════════════════════════════════════
//  SAFETY LOGIC  (wind vs rain arbitration)
// ══════════════════════════════════════════════════════════════

void runSafetyLogic() {
  bool windHigh = sys.windSensorEnabled && (sensors.windSpeedKmh > sys.windThreshold);
  bool rainOn   = sensors.raining;

  // Wind + Rain → WIND WINS → open to relief angle
  if (windHigh && rainOn) {
    Serial.println("  ⚡ SAFETY: Wind + Rain → opening to relief angle");
    moveAllZones(sys.windReliefAngle);
    stateChanged = true;
  }
  // Wind only → open to relief angle
  else if (windHigh) {
    Serial.println("  💨 SAFETY: High wind → opening to relief angle");
    moveAllZones(sys.windReliefAngle);
    stateChanged = true;
  }
  // Rain only → close all (if auto-close enabled)
  else if (rainOn && sys.autoCloseRain) {
    // Only close if not already closed
    bool anyOpen = false;
    for (int i = 0; i < MAX_ZONES; i++) {
      if (zones[i].enabled && zones[i].angleDeg > 5.0f) anyOpen = true;
    }
    if (anyOpen) {
      Serial.println("  🌧 SAFETY: Rain → closing all zones");
      moveAllZones(0);
      stateChanged = true;
    }
  }
}

// ══════════════════════════════════════════════════════════════
//  MQTT PUBLISHERS
// ══════════════════════════════════════════════════════════════

void publishState() {
  StaticJsonDocument<768> doc;
  doc["deviceId"]       = DEVICE_ID;
  doc["firmware"]       = FIRMWARE_VERSION;
  doc["status"]         = "online";
  doc["ts"]             = millis();
  doc["ledOn"]          = sys.ledOn;
  doc["brightness"]     = sys.brightness;
  doc["ledR"]           = sys.ledR;
  doc["ledG"]           = sys.ledG;
  doc["ledB"]           = sys.ledB;
  doc["heaterOn"]       = sys.heaterOn;
  doc["heaterTarget"]   = sys.heaterTarget;
  doc["heaterPower"]    = sys.heaterPower;
  doc["autoCloseRain"]  = sys.autoCloseRain;
  doc["zonesLocked"]    = sys.zonesLocked;
  doc["activeScene"]    = sys.activeScene;
  doc["rssi"]           = WiFi.RSSI();
  doc["uptime"]         = millis() / 1000;

  // Zone states
  JsonArray zArr = doc.createNestedArray("zones");
  for (int i = 0; i < MAX_ZONES; i++) {
    JsonObject z = zArr.createNestedObject();
    z["index"]    = i + 1;
    z["enabled"]  = zones[i].enabled;
    z["open"]     = zones[i].isOpen;
    z["angle"]    = zones[i].angleDeg;
    z["moving"]   = zones[i].moving;
    z["feedback"] = readFeedbackDeg(i);
  }

  char buf[768];
  serializeJson(doc, buf);
  mqtt.publish(TOPIC_STATE.c_str(), buf, true);  // retained=true
  Serial.println("  ↑ State published");
}

void publishSensors() {
  StaticJsonDocument<256> doc;
  doc["deviceId"]  = DEVICE_ID;
  doc["ts"]        = millis();
  doc["rain"]      = sensors.raining;
  doc["rainRaw"]   = sensors.rainRaw;
  doc["wind"]      = sensors.windSpeedKmh;
  doc["rssi"]      = WiFi.RSSI();

  char buf[256];
  serializeJson(doc, buf);
  mqtt.publish(TOPIC_SENSOR.c_str(), buf);
}

// ══════════════════════════════════════════════════════════════
//  WIFI + MQTT
// ══════════════════════════════════════════════════════════════

void connectWiFi() {
  String ssid = DEFAULT_WIFI_SSID;
  String pass = DEFAULT_WIFI_PASS;
  String tenId = "t1";
  String usrId = "u1";
  DEVICE_ID = DEFAULT_DEVICE_ID;

  if (prefs.begin("atea", true)) {
    ssid      = prefs.getString("wifi_ssid", DEFAULT_WIFI_SSID);
    pass      = prefs.getString("wifi_pass", DEFAULT_WIFI_PASS);
    DEVICE_ID = prefs.getString("device_id", DEFAULT_DEVICE_ID);
    tenId     = prefs.getString("tenant_id", "t1");
    usrId     = prefs.getString("user_id", "u1");
    prefs.end();
  } else {
    Serial.println("  No provisioned network config; using firmware defaults");
  }

  TOPIC_CMD    = "atea/" + tenId + "/" + usrId + "/cmd";
  TOPIC_STATE  = "atea/" + tenId + "/" + usrId + "/state";
  TOPIC_SENSOR = "atea/" + tenId + "/" + usrId + "/sensors";

  Serial.printf("WiFi → %s\n", ssid.c_str());
  WiFi.begin(ssid.c_str(), pass.c_str());

  int tries = 0;
  while (WiFi.status() != WL_CONNECTED && tries++ < 20) {
    delay(500); Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\n✓ WiFi: %s\n", WiFi.localIP().toString().c_str());
  } else {
    Serial.println("\n✗ WiFi failed — will retry");
  }
}

void connectMQTT() {
  String clientId = "atea-" + DEVICE_ID;
  String willPayload = "{\"status\":\"offline\",\"device\":\"" + DEVICE_ID + "\"}";
  Serial.printf("MQTT → %s:%d\n", MQTT_HOST, MQTT_PORT);

  if (mqtt.connect(
        clientId.c_str(),
        MQTT_USER,
        MQTT_PASS,
        TOPIC_STATE.c_str(),
        1,
        true,
        willPayload.c_str())) {
    Serial.println("✓ MQTT connected");
    mqtt.subscribe(TOPIC_CMD.c_str());
    publishState();
    statusBlinks(2);
  } else {
    Serial.printf("✗ MQTT failed rc=%d\n", mqtt.state());
  }
}

// ══════════════════════════════════════════════════════════════
//  PERSISTENT CONFIG (NVS flash)
// ══════════════════════════════════════════════════════════════

void loadConfig() {
  if (!prefs.begin("atea_cfg", true)) {
    zones[0].enabled = true;
    Serial.println("  No saved NVS config; using safe defaults");
    return;
  }
  sys.ledOn          = prefs.getBool("led_on",     false);
  sys.brightness     = prefs.getUChar("bri",       60);
  sys.heaterOn       = prefs.getBool("heat_on",    false);
  sys.heaterTarget   = prefs.getUChar("heat_tgt",  22);
  sys.autoCloseRain  = prefs.getBool("auto_rain",  true);
  sys.windSensorEnabled = prefs.getBool("wind_en", false);
  sys.windThreshold  = prefs.getFloat("wind_thr",  40.0f);
  sys.windReliefAngle= prefs.getFloat("wind_rel",  70.0f);
  sys.zonesLocked    = prefs.getBool("zones_lock", true);

  for (int i = 0; i < MAX_ZONES; i++) {
    char key[20];
    snprintf(key, 20, "z%d_en", i);  zones[i].enabled   = prefs.getBool(key, i==0);
    snprintf(key, 20, "z%d_ang", i); zones[i].angleDeg  = prefs.getFloat(key, 0);
    snprintf(key, 20, "z%d_opl", i); zones[i].openLimit = prefs.getFloat(key, 85);
    snprintf(key, 20, "z%d_cll", i); zones[i].closeLimit= prefs.getFloat(key, 0);
    snprintf(key, 20, "z%d_fmn", i); zones[i].feedbackMin= prefs.getInt(key, 200);
    snprintf(key, 20, "z%d_fmx", i); zones[i].feedbackMax= prefs.getInt(key, 3700);
  }
  prefs.end();
  Serial.println("✓ Config loaded from NVS");
}

void saveState() {
  prefs.begin("atea_cfg", false);
  prefs.putBool("led_on",   sys.ledOn);
  prefs.putUChar("bri",     sys.brightness);
  prefs.putBool("heat_on",  sys.heaterOn);
  prefs.putUChar("heat_tgt",sys.heaterTarget);
  prefs.putBool("auto_rain",sys.autoCloseRain);
  prefs.putBool("zones_lock",sys.zonesLocked);
  for (int i = 0; i < MAX_ZONES; i++) {
    char key[20];
    snprintf(key, 20, "z%d_ang", i); prefs.putFloat(key, zones[i].angleDeg);
  }
  prefs.end();
}

// ══════════════════════════════════════════════════════════════
//  PROVISIONING via Serial
//  Send: PROVISION:tenantId:userId:deviceId:wifiSSID:wifiPass
//  Example: PROVISION:t1:u1:HVN-00142:HomeWiFi:pass1234
// ══════════════════════════════════════════════════════════════

void checkSerialProvisioning() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\n');
  line.trim();
  if (!line.startsWith("PROVISION:")) return;

  // Parse
  String fields[6];
  int start = 10, field = 0;
  for (int i = 10; i <= (int)line.length() && field < 6; i++) {
    if (i == (int)line.length() || line[i] == ':') {
      fields[field++] = line.substring(start, i);
      start = i + 1;
    }
  }

  if (field != 5) {
    Serial.println("✗ Provisioning failed — expected tenant:user:device:ssid:password");
    return;
  }

  prefs.begin("atea", false);
  prefs.putString("tenant_id", fields[0]);
  prefs.putString("user_id",   fields[1]);
  prefs.putString("device_id", fields[2]);
  prefs.putString("wifi_ssid", fields[3]);
  prefs.putString("wifi_pass", fields[4]);
  prefs.end();

  Serial.println("✓ Provisioned — restarting in 2s");
  delay(2000);
  ESP.restart();
}

// ══════════════════════════════════════════════════════════════
//  OTA UPDATE
// ══════════════════════════════════════════════════════════════

void performOTA(const char* url) {
  Serial.printf("OTA: %s\n", url);
  // Stop all actuators before OTA
  for (int i = 0; i < MAX_ZONES; i++) stopZone(i);
  digitalWrite(PIN_HEATER_RELAY, HIGH);  // Heater off
  applyLED(-1);  // LEDs off
  // TODO: Implement with ESP32 HTTPUpdate library
  // #include <HTTPUpdate.h>
  // WiFiClientSecure client;
  // httpUpdate.update(client, url);
  Serial.println("OTA: Add HTTPUpdate library to enable");
}

// ── Utilities ──────────────────────────────────────────────────
void IRAM_ATTR windISR() { sensors.windPulses++; }

void initGPIO() {
  for (int i = 0; i < MAX_ZONES; i++) {
    pinMode(RELAY_EXTEND[i],  OUTPUT); digitalWrite(RELAY_EXTEND[i],  LOW);
    pinMode(RELAY_RETRACT[i], OUTPUT); digitalWrite(RELAY_RETRACT[i], LOW);
    pinMode(ADC_FEEDBACK[i],  INPUT);
  }
  pinMode(PIN_HEATER_RELAY, OUTPUT); digitalWrite(PIN_HEATER_RELAY, HIGH);
  pinMode(PIN_RAIN_SENSOR,  INPUT);
  pinMode(PIN_STATUS_LED,   OUTPUT);
  Serial.println("✓ GPIO initialised");
}

void statusBlinks(int n) {
  for (int i = 0; i < n; i++) {
    digitalWrite(PIN_STATUS_LED, HIGH); delay(100);
    digitalWrite(PIN_STATUS_LED, LOW);  delay(100);
  }
}

/*
 ══════════════════════════════════════════════════════════════
  CALIBRATION GUIDE — LINAK LA25 FEEDBACK
 ══════════════════════════════════════════════════════════════

  The violet wire outputs 0–10V proportional to stroke position.
  After the voltage divider the ESP32 reads 0–2.5V (0–3100 ADC raw).

  To calibrate each zone:
  1. Manually fully retract the actuator (close position)
  2. Note the ADC value from Serial Monitor → set feedbackMin
  3. Manually fully extend (open position)
  4. Note the ADC value → set feedbackMax
  5. Save to NVS via provisioning command or hardcode above

  Typical values:
  ─ Fully retracted: ~200–400 ADC
  ─ Fully extended:  ~3600–3900 ADC
  ─ Mid-stroke:      ~2000 ADC

  The firmware then maps ADC range → angle in degrees (0–85°)

 ══════════════════════════════════════════════════════════════
  QUICK START CHECKLIST
 ══════════════════════════════════════════════════════════════

  □ Install libraries via Arduino Library Manager
  □ Set MQTT_HOST, MQTT_USER, MQTT_PASS
  □ Paste HiveMQ Cloud root CA certificate
  □ Flash to ESP32-S3
  □ Open Serial Monitor (115200 baud)
  □ Send PROVISION command with WiFi + IDs
  □ Verify "MQTT connected" in Serial Monitor
  □ Test in Atea app — ping command
  □ Calibrate feedback per zone
  □ Installer handoff via app

*/
