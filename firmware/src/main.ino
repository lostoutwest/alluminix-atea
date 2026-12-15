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
#include <driver/gpio.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <time.h>
#if defined(ATEA_NODEMCU32S)
#include <NimBLEDevice.h>
#include <freertos/queue.h>
#include <atomic>
// Keep TLS and commissioning work off the small NimBLE host stack.
size_t getArduinoLoopTaskStackSize() { return 12288; }
using BLEDevice = NimBLEDevice;
using BLEServer = NimBLEServer;
using BLECharacteristic = NimBLECharacteristic;
using BLEService = NimBLEService;
using BLEAdvertising = NimBLEAdvertising;
using BLEAdvertisementData = NimBLEAdvertisementData;
using BLEServerCallbacks = NimBLEServerCallbacks;
using BLECharacteristicCallbacks = NimBLECharacteristicCallbacks;
#else
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLESecurity.h>
#endif
#include "secrets.device.h"

// ── DEVICE IDENTITY ────────────────────────────────────────────
#include "atea_version.h"
#define HARDWARE_REV        "r1"
#define MAX_ZONES           4
#define MAX_SCHEDULES       8

// ── NETWORK CONFIG (set at provisioning, stored in NVS) ────────
// These are overridden by NVS values after first provisioning.
// Change these for initial flashing only.
#define DEFAULT_WIFI_SSID   "YourWiFiSSID"
#define DEFAULT_WIFI_PASS   "YourWiFiPassword"
#define DEFAULT_DEVICE_ID   "HVN-00001"

// BLE commissioning service. The PIN is generated per device on first boot,
// stored in NVS, and should be printed on the control-box setup label.
#define BLE_SERVICE_UUID         "7f8a0001-6c3d-4a9b-8e2f-47c3a8d10001"
#define BLE_COMMAND_UUID         "7f8a0002-6c3d-4a9b-8e2f-47c3a8d10001"
#define BLE_STATUS_UUID          "7f8a0003-6c3d-4a9b-8e2f-47c3a8d10001"

// ── MQTT — HiveMQ Cloud (free tier) ───────────────────────────
// Broker credentials live in ignored firmware/secrets.h. Copy
// firmware/secrets.example.h when setting up a fresh checkout.

// ── GPIO MAP ───────────────────────────────────────────────────
// ESP32-C6 Nano profile: IBT-2 actuator, two LED PWM modules, and wall inputs.
// Unused zones are deliberately unmapped.
#if defined(ATEA_NODEMCU32S)
const int RELAY_EXTEND[MAX_ZONES] = {25, -1, -1, -1};
const int RELAY_RETRACT[MAX_ZONES] = {26, -1, -1, -1};
const int WALL_OPEN_PIN = 32;
const int WALL_CLOSE_PIN = 33;
const int WALL_LIGHT_PIN = 13;
const int BENCH_LIGHT_PWM_1 = 27;
const int BENCH_LIGHT_PWM_2 = 14;
const int ADC_FEEDBACK[MAX_ZONES] = {-1, -1, -1, -1};
#elif defined(CONFIG_IDF_TARGET_ESP32C6)
const int RELAY_EXTEND[MAX_ZONES]  = {19, -1, -1, -1};  // GPIO19 → IBT-2 RPWM
const int RELAY_RETRACT[MAX_ZONES] = {20, -1, -1, -1};  // GPIO20 → IBT-2 LPWM
const int WALL_OPEN_PIN             = 21;                 // GPIO21, switch to GND
const int WALL_CLOSE_PIN            = 22;                 // GPIO22, switch to GND
const int WALL_LIGHT_PIN            = 1;                  // GPIO1, maintained switch to GND
const int BENCH_LIGHT_PWM_1         = 6;                  // GPIO6 -> LED MOSFET TRIG/PWM
const int BENCH_LIGHT_PWM_2         = 7;                  // GPIO7 -> LED MOSFET TRIG/PWM module 2
const int ADC_FEEDBACK[MAX_ZONES]  = {-1, -1, -1, -1};
#else
const int RELAY_EXTEND[MAX_ZONES]  = {18, 20, 35, 37};
const int RELAY_RETRACT[MAX_ZONES] = {19, 21, 36, 38};
const int PROTOTYPE_HBRIDGE_ENABLE = -1;
const int PROTOTYPE_ACTUATOR_PWM   = -1;
const int WALL_OPEN_PIN             = -1;
const int WALL_CLOSE_PIN            = -1;
const int WALL_LIGHT_PIN            = -1;
const int BENCH_LIGHT_PWM_1         = -1;
const int BENCH_LIGHT_PWM_2         = -1;

// ADC feedback pins per zone (violet wire via voltage divider)
const int ADC_FEEDBACK[MAX_ZONES]  = {1, 2, 3, 4};
#endif

#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(ATEA_NODEMCU32S)
// Bench profiles use BENCH_LIGHT_PWM_1/2; never inherit the legacy zone outputs.
const int LED_PWM[MAX_ZONES]       = {-1, -1, -1, -1};
#else
// Legacy full-hardware LED MOSFET PWM pins per zone
const int LED_PWM[MAX_ZONES]       = {5, 6, 7, 8};
#endif

constexpr uint32_t HC160_PWM_FREQ = 15000;
constexpr uint8_t HC160_PWM_RESOLUTION = 8;
constexpr uint8_t HC160_PWM_MAX = 250;
constexpr uint8_t DEMO_LIGHT_PWM_MAX = 255;
constexpr uint8_t BTS7960_RPWM_CHANNEL = 0;
constexpr uint8_t BTS7960_LPWM_CHANNEL = 1;
constexpr uint8_t DEMO_LIGHT_PWM_CHANNEL_1 = 2;
constexpr uint8_t DEMO_LIGHT_PWM_CHANNEL_2 = 3;

struct LightPwmCalibration {
  uint8_t offDuty = DEMO_LIGHT_PWM_MAX;
  uint8_t fullDuty = 0;
};
LightPwmCalibration lightPwmCalibration[2];

// Other
#if defined(ATEA_NODEMCU32S)
#define PIN_HEATER_RELAY 23
#define PIN_RAIN_SENSOR -1
#define PIN_WIND_PULSE -1
#else
#define PIN_HEATER_RELAY    9    // Active LOW (230V relay coil)
#define PIN_RAIN_SENSOR     10   // Analog — dry=high, wet=low
#define PIN_WIND_PULSE      11   // Interrupt — anemometer pulse
#endif
#if defined(ATEA_C6_NANO)
// No board-specific status LED has been confirmed for this Nano.
const int PIN_STATUS_LED = -1;
#elif defined(CONFIG_IDF_TARGET_ESP32C6)
const int PIN_STATUS_LED = LED_BUILTIN;
#else
const int PIN_STATUS_LED = 2;    // Onboard LED
#endif

// Wire a momentary service switch between this configured GPIO and GND. The
// default avoids a boot strap pin until the enclosure wiring is finalised.
#ifndef SERVICE_BUTTON_PIN
#define SERVICE_BUTTON_PIN  -1
#endif
#define SERVICE_BUTTON_HOLD_MS 10000UL

// ── PWM CONFIG ─────────────────────────────────────────────────
#define PWM_FREQ            1000    // 1kHz for MOSFET dimming
#define PWM_RESOLUTION      8       // 8-bit (0–255)
#define PWM_CHANNEL_BASE    0       // Channels 0–3 for 4 zones

// ── THRESHOLDS ─────────────────────────────────────────────────
#define RAIN_THRESHOLD      1500    // ADC < this = rain detected
#define WIND_PULSES_PER_KMH 1.2f
#define ACTUATOR_RUNTIME_MS 25000   // Max 25s full travel, safety cutoff
#define PROTOTYPE_JOG_MS    1500    // Minimum protected prototype movement pulse
#define WALL_DEBOUNCE_MS    40
#define WIFI_RETRY_MS       10000UL
#define WIFI_BLE_RECOVERY_MS 120000UL

// The normal XIAO build is network-only. The separate
// seeed_xiao_esp32c6_hbridge environment must be selected deliberately to arm
// D8/D9 after the bridge input logic and external pull-downs are confirmed.
#ifndef ATEA_C6_HBRIDGE_ARMED
#define ATEA_C6_HBRIDGE_ARMED 0
#endif

// ── STATE STRUCTURES ───────────────────────────────────────────
struct ZoneState {
  bool    enabled       = false;
  bool    isOpen        = false;
  float   angleDeg      = 0;
  float   targetAngle   = 0;
  bool    moving        = false;
  int8_t  direction     = 0;  // -1 close, 0 stopped, +1 open
  unsigned long moveStart = 0;
  unsigned long prototypeRunMs = PROTOTYPE_JOG_MS;
  unsigned long timedTravelMs = ACTUATOR_RUNTIME_MS;
  // Calibration (from installer, stored in NVS)
  float   openLimit     = 160.0f;
  float   closeLimit    = 0.0f;
  int     feedbackMin   = 200;   // ADC at full close
  int     feedbackMax   = 3700;  // ADC at full open
};

struct SystemState {
  // LED
  bool    ledOn         = false;
  uint8_t brightness    = 60;
  uint8_t ledR          = 255;
  uint8_t ledG          = 224;
  uint8_t ledB          = 178;
  // Heater
  bool    heaterOn      = false;
  uint8_t heaterTarget  = 22;
  uint8_t heaterPower   = 50;
  bool    heaterInstalled = false;
  bool    lightingInstalled = false;
  bool    warmWhiteInstalled = false;
  bool    rgbLightingInstalled = false;
  bool    rainSensorEnabled = false;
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

struct ScheduleEntry {
  bool    on = false;
  uint8_t hour = 0;
  uint8_t minute = 0;
  uint8_t daysMask = 0;
  char    sceneId[16] = "";
  uint32_t lastRunKey = 0;
  bool    hasSceneSettings = false;
  float   angle = 0;
  uint8_t brightness = 0;
  bool    lightsOn = false;
  bool    heaterOn = false;
  uint8_t heaterTarget = 22;
  bool    weather = true;
};

struct LegacyScheduleEntry {
  bool    on = false;
  uint8_t hour = 0;
  uint8_t minute = 0;
  uint8_t daysMask = 0;
  char    sceneId[16] = "";
  uint32_t lastRunKey = 0;
};

// ── GLOBALS ────────────────────────────────────────────────────
ZoneState   zones[MAX_ZONES];
SystemState sys;
SensorData  sensors;
ScheduleEntry schedules[MAX_SCHEDULES];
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
unsigned long lastWiFiRetry     = 0;
unsigned long wifiDisconnectedSince = 0;
bool          stateChanged      = false;
bool          deviceCommissioned = false;
bool          bleProvisioningActive = false;
bool          bleProvisioningInitialized = false;
unsigned long pendingProvisioningRestart = 0;
unsigned long serviceButtonHoldStart = 0;
bool          serviceButtonTriggered = false;
String        provisionedWifiSsid;
String        provisionedWifiPass;
bool          wifiConfigured = false;
bool          clockConfigured = false;
int           lastScheduleMinute = -1;
BLEServer*    provisioningServer = nullptr;
BLECharacteristic* provisioningStatus = nullptr;
#if defined(ATEA_NODEMCU32S)
struct QueuedBleCommand {
  uint32_t generation;
  uint32_t queuedAt;
  uint16_t connection;
  char json[513];
};
static QueueHandle_t bleCommands = nullptr;
static std::atomic<uint32_t> bleGeneration{0};
// Keep formatting and UART output off the NimBLE host stack.
static std::atomic<uint32_t> bleLinks{0}, bleAuthEvents{0}, bleMtu{0}, bleHostFree{0};
static std::atomic<int> bleReason{0};
static std::atomic<bool> bleEncrypted{false};
#endif
TimerHandle_t prototypeMotorTimer = nullptr;
volatile int prototypeTimerZone = -1;
unsigned long travelCalibrationStart[MAX_ZONES] = {};
bool travelCalibrationPending[MAX_ZONES] = {};
bool wallOpenStable = false;
bool wallCloseStable = false;
bool wallOpenCandidate = false;
bool wallCloseCandidate = false;
bool wallLightStable = false;
bool wallLightCandidate = false;
unsigned long wallCandidateSince = 0;
int8_t wallAction = 0;

// Full roof I/O remains S3-only. The C6 build enables only the isolated
// HC-160A actuator/light bench channels; sensors and heater stay disabled.
#if defined(ATEA_NODEMCU32S)
constexpr bool PROTOTYPE_HBRIDGE = true;
constexpr bool FULL_HARDWARE_GPIO_ENABLED = false;
constexpr bool HARDWARE_GPIO_ENABLED = true;
constexpr bool MOTOR_FEEDBACK_ENABLED = false;
#elif defined(CONFIG_IDF_TARGET_ESP32C6)
constexpr bool PROTOTYPE_HBRIDGE = ATEA_C6_HBRIDGE_ARMED == 1;
constexpr bool FULL_HARDWARE_GPIO_ENABLED = false;
constexpr bool HARDWARE_GPIO_ENABLED = PROTOTYPE_HBRIDGE;
constexpr bool MOTOR_FEEDBACK_ENABLED = false;
#elif defined(CONFIG_IDF_TARGET_ESP32S3)
constexpr bool PROTOTYPE_HBRIDGE = false;
constexpr bool FULL_HARDWARE_GPIO_ENABLED = true;
constexpr bool HARDWARE_GPIO_ENABLED = true;
constexpr bool MOTOR_FEEDBACK_ENABLED = true;
#else
constexpr bool PROTOTYPE_HBRIDGE = false;
constexpr bool FULL_HARDWARE_GPIO_ENABLED = false;
constexpr bool HARDWARE_GPIO_ENABLED = false;
constexpr bool MOTOR_FEEDBACK_ENABLED = false;
#endif

#if defined(ATEA_NODEMCU32S)
constexpr bool HEATER_HARDWARE_GPIO_ENABLED = true;
#else
constexpr bool HEATER_HARDWARE_GPIO_ENABLED = FULL_HARDWARE_GPIO_ENABLED;
#endif

bool zoneHardwareMapped(int idx) {
  if (idx < 0 || idx >= MAX_ZONES) return false;
  if (PROTOTYPE_HBRIDGE) return idx == 0;
  return RELAY_EXTEND[idx] >= 0 && RELAY_RETRACT[idx] >= 0;
}

bool zoneControlEnabled(int idx) {
  return zoneHardwareMapped(idx) && zones[idx].enabled;
}

const char* hardwareModeName() {
  if (PROTOTYPE_HBRIDGE) return "prototype-hbridge";
  if (FULL_HARDWARE_GPIO_ENABLED) return "full";
  return "network-only";
}

void startBleProvisioning(bool allowCommissioned = false);
void stopBleProvisioning();
void handleBleCommand(const String& message);
bool saveState();
void publishBleStatus(const char* type, bool ok, const char* message);
void checkServiceButton(unsigned long now);
void enterServiceMode();
void initMotorOutputsSafe();
void checkWallControls(unsigned long now);
void prototypeMotorTimerCallback(TimerHandle_t timer);
void maintainWiFi(unsigned long now);
void runSchedules();
void loadSchedules();
void saveSchedules();
void handleScheduleCommand(JsonDocument& doc);
void applyScene(const char* sceneId, JsonDocument* overrides = nullptr);
void IRAM_ATTR windISR();
void stopZone(int idx);
void applyHeater();
#include "atea_ota.h"

class ProvisioningServerCallbacks : public BLEServerCallbacks {
#if defined(ATEA_NODEMCU32S)
  void onConnect(BLEServer*, NimBLEConnInfo& peer) override {
    bleEncrypted = peer.isEncrypted();
    bleMtu = peer.getMTU();
    ++bleLinks;
  }
  void onMTUChange(uint16_t mtu, NimBLEConnInfo&) override { bleMtu = mtu; }
  void onAuthenticationComplete(NimBLEConnInfo& peer) override {
    bleEncrypted = peer.isEncrypted();
    bleHostFree = uxTaskGetStackHighWaterMark(nullptr);
    ++bleAuthEvents;
  }
  void onDisconnect(BLEServer*, NimBLEConnInfo&, int reason) override {
    bleReason = reason;
    bleEncrypted = false;
    ++bleGeneration; // Discard commands from ended sessions.
#else
  void onDisconnect(BLEServer*) override {
#endif
    if (bleProvisioningActive) {
      BLEDevice::startAdvertising();
    }
  }
};

class ProvisioningCommandCallbacks : public BLECharacteristicCallbacks {
#if defined(ATEA_NODEMCU32S)
  void onWrite(BLECharacteristic* characteristic, NimBLEConnInfo& peer) override {
    if (!bleCommands || !peer.isEncrypted()) return;
    const auto value = characteristic->getValue();
    if (!value.size() || value.size() > 512) return;
    QueuedBleCommand command{};
    command.generation = bleGeneration.load();
    command.queuedAt = millis();
    command.connection = peer.getConnHandle();
    memcpy(command.json, value.data(), value.size());
    if (xQueueSend(bleCommands, &command, 0) != pdPASS)
      Serial.println("BLE command queue full; command rejected");
    bleHostFree = uxTaskGetStackHighWaterMark(nullptr);
#else
  void onWrite(BLECharacteristic* characteristic) override {
    String raw = characteristic->getValue().c_str();
    if (raw.length() > 0) handleBleCommand(raw);
#endif
  }
};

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
  otaMotorMutex = xSemaphoreCreateMutex();
  // Put both H-bridge inputs in the inactive state before BLE, Wi-Fi or NVS
  // setup can delay the rest of startup.
  initMotorOutputsSafe();
  Serial.println("\n╔═══════════════════════════════╗");
  Serial.println("║  ATEA AUTOMATION  ·  v1.0.1  ║");
  Serial.println("╚═══════════════════════════════╝");

  // Load commissioning identity before starting BLE or network services.
  loadProvisioningState();

  // Load hardware/system config from NVS flash
  loadConfig();
#if defined(ATEA_NODEMCU32S)
  sys.heaterOn = false;
  sys.ledOn = false;
  Serial.printf("ATEA NodeMCU-32S %s: motor=25/26, lights=27/14, switches=32/33/13, heater=23\n", FIRMWARE_VERSION);
  Serial.printf("Node32 heater GPIO23 boot level=%d (HIGH/OFF expected)\n", digitalRead(PIN_HEATER_RELAY));
#endif

  if (PROTOTYPE_HBRIDGE) {
    prototypeMotorTimer = xTimerCreate(
      "c6MotorStop",
      pdMS_TO_TICKS(PROTOTYPE_JOG_MS),
      pdFALSE,
      nullptr,
      prototypeMotorTimerCallback
    );
    if (!prototypeMotorTimer) {
      Serial.println("FATAL: C6 motor safety timer unavailable; H-bridge commands disabled");
    }
  }

  if (SERVICE_BUTTON_PIN >= 0) {
    pinMode(SERVICE_BUTTON_PIN, INPUT_PULLUP);
    Serial.printf("Service button enabled on GPIO %d; hold for 10 seconds to reopen BLE setup\n", SERVICE_BUTTON_PIN);
  }

  // Keep the control box discoverable after handoff, unpairing, and power cycles.
  // BLE commands remain protected by the encrypted commissioning characteristic.
#if defined(ATEA_NODEMCU32S)
  bleCommands = xQueueCreate(3, sizeof(QueuedBleCommand));
  if (!bleCommands) Serial.println("BLE command queue unavailable");
#endif
  startBleProvisioning(true);

  if (HARDWARE_GPIO_ENABLED) {
    initGPIO();

    if (FULL_HARDWARE_GPIO_ENABLED && sys.warmWhiteInstalled) {
      for (int i = 0; i < MAX_ZONES; i++) {
        if (!zones[i].enabled) continue;
        ledcAttachChannel(LED_PWM[i], PWM_FREQ, PWM_RESOLUTION, PWM_CHANNEL_BASE + i);
        ledcWriteChannel(PWM_CHANNEL_BASE + i, 0);
      }
    }

    if (HEATER_HARDWARE_GPIO_ENABLED && sys.heaterInstalled) digitalWrite(PIN_HEATER_RELAY, HIGH);

    if (FULL_HARDWARE_GPIO_ENABLED && sys.windSensorEnabled) {
      pinMode(PIN_WIND_PULSE, INPUT_PULLUP);
      attachInterrupt(digitalPinToInterrupt(PIN_WIND_PULSE), windISR, FALLING);
      Serial.println("✓ Wind sensor enabled");
    } else if (FULL_HARDWARE_GPIO_ENABLED) {
      Serial.println("  Wind sensor disabled (not installed)");
    }
    if (PROTOTYPE_HBRIDGE) {
      Serial.printf(
        "H-bridge armed: RPWM=GPIO%d, LPWM=GPIO%d, wall OPEN=GPIO%d, CLOSE=GPIO%d, LIGHT=GPIO%d, LED PWM1=GPIO%d, PWM2=GPIO%d\n",
        RELAY_EXTEND[0], RELAY_RETRACT[0], WALL_OPEN_PIN, WALL_CLOSE_PIN,
        WALL_LIGHT_PIN, BENCH_LIGHT_PWM_1, BENCH_LIGHT_PWM_2
      );
    }
  } else {
    Serial.println("SAFE MODE: hardware GPIO disabled");
  }

  initWirelessUpdate();

  // Connect WiFi
  connectWiFi();

  // Setup MQTT
  wifiClient.setCACert(MQTT_ROOT_CA);
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  mqtt.setBufferSize(3072);
  connectMQTT();

  loadSchedules();

  // Apply saved state to hardware
  applyLED(-1);      // All zones
  applyHeater();

  Serial.println("✓ Ready");
#if defined(ATEA_C6_NANO)
  Serial.println("ATEA C6 NANO READY: LED MOSFET PWM=GPIO6; USB serial=115200");
#endif
  statusBlinks(3);
}

// ══════════════════════════════════════════════════════════════
//  MAIN LOOP
// ══════════════════════════════════════════════════════════════
void loop() {
  unsigned long now = millis();
#if defined(ATEA_NODEMCU32S)
  // Keep this before OTA servicing so an authenticated updateCancel can run.
  static uint32_t lastReport = 0;
  if (now - lastReport >= 10000UL) {
    lastReport = now;
    Serial.printf("BLE links=%u authEvents=%u encrypted=%d lastMTU=%u disconnects=%u lastReason=%d hostFree=%u loopFree=%u heap=%u mqtt=%d\n",
                  bleLinks.load(), bleAuthEvents.load(), int(bleEncrypted.load()), bleMtu.load(),
                  bleGeneration.load(), bleReason.load(), bleHostFree.load(),
                  unsigned(uxTaskGetStackHighWaterMark(nullptr)), ESP.getFreeHeap(), int(mqtt.connected()));
  }
  QueuedBleCommand command;
  if (bleCommands && xQueueReceive(bleCommands, &command, 0) == pdPASS &&
      !pendingProvisioningRestart && command.generation == bleGeneration.load() &&
      provisioningServer && provisioningServer->getPeerInfoByHandle(command.connection).isEncrypted()) {
    // Do not replay a movement/configuration request after the phone times out.
    if (millis() - command.queuedAt < 5000UL)
      handleBleCommand(String(command.json));
    else
      publishBleStatus("error", false, "Expired Bluetooth command; retry");
  }
  now = millis();
#endif
  if (serviceWirelessUpdate()) return;
  confirmWirelessBoot();

  if (pendingProvisioningRestart > 0 && now >= pendingProvisioningRestart) {
    ESP.restart();
  }

  // Accept first-run provisioning commands at any time.
  checkSerialProvisioning();
  checkServiceButton(now);

  // ── MQTT keepalive ──
  maintainWiFi(now);
  if (!mqtt.connected()) {
    if (now - lastMqttRetry > 5000) {
      lastMqttRetry = now;
      connectMQTT();
    }
  }
  mqtt.loop();

  // Controller-side routines continue to run while the phone is closed.
  runSchedules();
  checkWallControls(now);

  // ── Sensor read every 5s ──
  if (FULL_HARDWARE_GPIO_ENABLED && now - lastSensorRead > 5000) {
    lastSensorRead = now;
    readSensors();
    runSafetyLogic();
    publishSensors();
  }

  // ── Wind speed calculation every 3s ──
  if (FULL_HARDWARE_GPIO_ENABLED && sys.windSensorEnabled && now - sensors.lastWindCalc > 3000) {
    float elapsed = (now - sensors.lastWindCalc) / 1000.0f;
    sensors.windSpeedKmh = (sensors.windPulses / elapsed) / WIND_PULSES_PER_KMH;
    sensors.windPulses = 0;
    sensors.lastWindCalc = now;
  }

  // ── Actuator safety cutoff ──
  // Backstop the feedback controller and the C6 bench jog.
  for (int i = 0; i < MAX_ZONES; i++) {
    const unsigned long maxRuntime = PROTOTYPE_HBRIDGE ? max(zones[i].timedTravelMs, (unsigned long)PROTOTYPE_JOG_MS) : ACTUATOR_RUNTIME_MS;
    if (zones[i].moving && (millis() - zones[i].moveStart > maxRuntime)) {
      stopZone(i);
      Serial.printf("⚠ Zone %d safety cutoff — max runtime exceeded\n", i+1);
      stateChanged = true;
    }
  }

  // ── Publish state heartbeat every 30s or on change ──
  const bool changed = stateChanged;
  bool roofMoving = false;
  for (int i = 0; i < MAX_ZONES; i++) roofMoving = roofMoving || zones[i].moving;
  if (changed || (now - lastStatePublish > (roofMoving ? 250UL : 30000UL))) {
    lastStatePublish = now;
    stateChanged = false;
    publishState();
    if (changed) saveState();
  }

  // ── Status LED ──
  if (HARDWARE_GPIO_ENABLED) {
    if (mqtt.connected()) {
      if (PIN_STATUS_LED >= 0) digitalWrite(PIN_STATUS_LED, (now / 2000) % 2);  // Slow blink
    } else {
      if (PIN_STATUS_LED >= 0) digitalWrite(PIN_STATUS_LED, (now / 200) % 2);   // Fast blink
    }
  }
}

void checkServiceButton(unsigned long now) {
  if (SERVICE_BUTTON_PIN < 0) return;

  if (digitalRead(SERVICE_BUTTON_PIN) == LOW) {
    if (serviceButtonHoldStart == 0) {
      serviceButtonHoldStart = now;
      serviceButtonTriggered = false;
      Serial.println("Service button held; keep holding for 10 seconds");
    }
    if (!serviceButtonTriggered && now - serviceButtonHoldStart >= SERVICE_BUTTON_HOLD_MS) {
      serviceButtonTriggered = true;
      enterServiceMode();
    }
    return;
  }

  serviceButtonHoldStart = 0;
  serviceButtonTriggered = false;
}

void checkWallControls(unsigned long now) {
  if (!PROTOTYPE_HBRIDGE) return;
  if (otaControlPaused()) return;
  if (otaRearmWall) {
    if (digitalRead(WALL_OPEN_PIN) == LOW || digitalRead(WALL_CLOSE_PIN) == LOW) {
      wallCandidateSince = now;
      return;
    }
    if (now - wallCandidateSince < WALL_DEBOUNCE_MS) return;
    wallOpenStable = wallOpenCandidate = false;
    wallCloseStable = wallCloseCandidate = false;
    wallAction = 0;
    otaRearmWall = false;
  }

  const bool openPressed = digitalRead(WALL_OPEN_PIN) == LOW;
  const bool closePressed = digitalRead(WALL_CLOSE_PIN) == LOW;
  const bool lightsEnabled = digitalRead(WALL_LIGHT_PIN) == LOW;
  if (openPressed != wallOpenCandidate || closePressed != wallCloseCandidate ||
      lightsEnabled != wallLightCandidate) {
    wallOpenCandidate = openPressed;
    wallCloseCandidate = closePressed;
    wallLightCandidate = lightsEnabled;
    wallCandidateSince = now;
    return;
  }
  if (now - wallCandidateSince < WALL_DEBOUNCE_MS) return;
  if (wallOpenStable == wallOpenCandidate && wallCloseStable == wallCloseCandidate &&
      wallLightStable == wallLightCandidate) return;

  wallOpenStable = wallOpenCandidate;
  wallCloseStable = wallCloseCandidate;
  const bool lightChanged = wallLightStable != wallLightCandidate;
  wallLightStable = wallLightCandidate;
#if defined(ATEA_NODEMCU32S)
  // Momentary LIGHT input toggles only on a debounced press.
  if (lightChanged && wallLightStable) {
    sys.ledOn = !sys.ledOn;
#else
  if (lightChanged) {
    sys.ledOn = wallLightStable;
#endif
    applyLED(-1);
    stateChanged = true;  // A lights-only edge must also publish/save state.
    Serial.printf("  Wall lights: %s\n", sys.ledOn ? "ON" : "OFF");
  }
  const int8_t requestedAction = (wallOpenStable == wallCloseStable) ? 0 : (wallOpenStable ? 1 : -1);
  if (requestedAction == wallAction) return;

  wallAction = requestedAction;
  if (wallAction == 0) {
    stopZone(0);
    Serial.println("  Wall control released or conflicting: actuator stopped");
  } else {
    moveZoneTo(0, wallAction > 0 ? zones[0].openLimit : zones[0].closeLimit);
    Serial.printf("  Wall control: %s\n", wallAction > 0 ? "OPEN" : "CLOSE");
  }
  stateChanged = true;
}

void enterServiceMode() {
  for (int i = 0; i < MAX_ZONES; i++) {
    if (zones[i].moving) stopZone(i);
  }

  prefs.begin("atea", false);
  prefs.remove("wifi_ssid");
  prefs.remove("wifi_pass");
  prefs.remove("tenant_id");
  prefs.remove("user_id");
  prefs.putBool("commissioned", false);
  prefs.end();

  deviceCommissioned = false;
  mqtt.disconnect();
  Serial.println("Service mode enabled; Wi-Fi/cloud settings cleared and BLE setup will reopen");
  pendingProvisioningRestart = millis() + 750;
}

// ══════════════════════════════════════════════════════════════
//  MQTT MESSAGE HANDLER
//  Topic: atea/{tenantId}/{userId}/{deviceId}/cmd
// ══════════════════════════════════════════════════════════════
void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  if (otaControlPaused()) return;
  Serial.printf("\n📨 CMD [%s]\n", topic);

  StaticJsonDocument<512> doc;
  if (deserializeJson(doc, payload, length)) {
    Serial.println("  ✗ JSON parse error");
    return;
  }

  const char* cmd = doc["cmd"] | "";
  if (strlen(cmd) == 0) {
    Serial.println("  Command rejected: missing cmd");
    return;
  }

  // ── LOUVER CONTROL ──
  if (strcmp(cmd, "louver") == 0) {
    int zoneIdx = doc["zone"] | -1;  // -1 = all zones (when locked)
    bool openCmd = doc["open"] | false;
    float angle  = doc["angle"] | (openCmd ? 60.0f : 0.0f);

    if (!isfinite(angle) || angle < 0.0f || angle > 160.0f || zoneIdx < -1 || zoneIdx > MAX_ZONES) {
      Serial.println("  Louver command rejected: invalid zone or angle");
      return;
    }

    if (zoneIdx == -1 || sys.zonesLocked) {
      // All zones
      for (int i = 0; i < MAX_ZONES; i++) {
        if (zoneControlEnabled(i)) moveZoneTo(i, angle);
      }
    } else if (zoneIdx >= 1 && zoneIdx <= MAX_ZONES) {
      moveZoneTo(zoneIdx - 1, angle);
    }
  }

  // ── LED ──
  else if (strcmp(cmd, "led") == 0) {
    int zoneIdx = doc["zone"] | -1;
    if (zoneIdx < -1 || zoneIdx > MAX_ZONES) {
      Serial.println("  LED command rejected: invalid zone");
      return;
    }
    if (doc.containsKey("on"))         sys.ledOn      = doc["on"].as<bool>();
    if (doc.containsKey("brightness")) sys.brightness = constrain(doc["brightness"].as<int>(), 0, 255);
    if (doc.containsKey("r"))          sys.ledR       = doc["r"].as<uint8_t>();
    if (doc.containsKey("g"))          sys.ledG       = doc["g"].as<uint8_t>();
    if (doc.containsKey("b"))          sys.ledB       = doc["b"].as<uint8_t>();
    applyLED(zoneIdx == -1 ? -1 : zoneIdx - 1);
  }

  // ── HEATER ──
  else if (strcmp(cmd, "heater") == 0) {
    if (doc.containsKey("on"))     sys.heaterOn     = doc["on"].as<bool>();
    if (doc.containsKey("target")) sys.heaterTarget = constrain(doc["target"].as<int>(), 5, 35);
    if (doc.containsKey("power"))  sys.heaterPower  = constrain(doc["power"].as<int>(), 0, 100);
    applyHeater();
  }

  // ── SCENE ──
  else if (strcmp(cmd, "scene") == 0) {
    const char* sceneId = doc["sceneId"] | "off";
    const bool knownScene = strcmp(sceneId, "entertain") == 0 || strcmp(sceneId, "shade") == 0 ||
      strcmp(sceneId, "evening") == 0 || strcmp(sceneId, "storm") == 0 ||
      strcmp(sceneId, "sunrise") == 0 || strcmp(sceneId, "open") == 0 || strcmp(sceneId, "off") == 0;
    if (!knownScene) {
      Serial.println("  Scene command rejected: unknown scene");
      return;
    }
    applyScene(sceneId, &doc);
  }

  // ── AUTO SETTINGS ──
  else if (strcmp(cmd, "autoClose") == 0) {
    sys.autoCloseRain = doc["enabled"] | true;
  }

  // ── ZONES LOCK ──
  else if (strcmp(cmd, "zonesLocked") == 0) {
    sys.zonesLocked = doc["locked"] | true;
  }

  // ── CONTROLLER SCHEDULE ──
  else if (strcmp(cmd, "schedule") == 0) {
    handleScheduleCommand(doc);
    return;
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
  OtaMotorGuard motorGuard;
  if (!motorGuard.locked) return;
  if (otaControlPaused() || otaRearmWall) return;
  if (!zoneControlEnabled(idx)) return;
  if (!HARDWARE_GPIO_ENABLED) {
    Serial.printf("  SAFE MODE: Zone %d hardware command ignored\n", idx + 1);
    return;
  }
  targetDeg = constrain(targetDeg, zones[idx].closeLimit, zones[idx].openLimit);

  if (PROTOTYPE_HBRIDGE) {
    if (!prototypeMotorTimer) {
      Serial.println("  C6 motor command rejected: safety timer unavailable");
      return;
    }

    // Preserve a duplicate command's timer; otherwise stop and capture position
    // before calculating a new target or reversing direction.
    if (zones[idx].moving && abs(zones[idx].targetAngle - targetDeg) < 0.1f) return;
    if (zones[idx].moving) stopZone(idx);
    const float current = constrain(zones[idx].angleDeg, zones[idx].closeLimit, zones[idx].openLimit);
    const float travel = max(1.0f, zones[idx].openLimit - zones[idx].closeLimit);
    const float distance = abs(targetDeg - current);
    if (distance < 1.0f) {
      stopZone(idx);
      Serial.printf("  Zone %d already at %.0f%%\n", idx + 1, ((current - zones[idx].closeLimit) / travel) * 100.0f);
      return;
    }

    const int8_t requestedDirection = targetDeg > current ? 1 : -1;

    // Both bridge inputs must be inactive before changing direction.
    ledcWriteChannel(BTS7960_RPWM_CHANNEL, 0);
    ledcWriteChannel(BTS7960_LPWM_CHANNEL, 0);
    delay(50);
    ledcWriteChannel(requestedDirection > 0 ? BTS7960_RPWM_CHANNEL : BTS7960_LPWM_CHANNEL, HC160_PWM_MAX);

    zones[idx].moving = true;
    zones[idx].direction = requestedDirection;
    zones[idx].moveStart = millis();
    // Small percentage moves must not be stretched into a 1.5-second pulse.
    zones[idx].prototypeRunMs = constrain((unsigned long)((distance / travel) * zones[idx].timedTravelMs), 20UL, zones[idx].timedTravelMs);
    if (travelCalibrationPending[idx] && requestedDirection > 0 && current <= zones[idx].closeLimit + 1.0f) {
      travelCalibrationStart[idx] = millis();
      travelCalibrationPending[idx] = false;
      Serial.printf("  Zone %d travel timing started\n", idx + 1);
    }
    zones[idx].targetAngle = targetDeg;
    zones[idx].isOpen = targetDeg > zones[idx].closeLimit + 1.0f;
    if (prototypeMotorTimer) {
      xTimerChangePeriod(prototypeMotorTimer, pdMS_TO_TICKS(zones[idx].prototypeRunMs), 0);
      xTimerStart(prototypeMotorTimer, 0);
    }
    prototypeTimerZone = idx;
    Serial.printf("  Zone %d C6 TIMED %s to %.0f%% for at most %lu ms\n", idx + 1, requestedDirection > 0 ? "OPEN" : "CLOSE", ((targetDeg - zones[idx].closeLimit) / travel) * 100.0f, zones[idx].prototypeRunMs);
    stateChanged = true;
    return;
  }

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
  zones[idx].direction = diff > 0 ? 1 : -1;
  zones[idx].moveStart = millis();
  zones[idx].isOpen    = (targetDeg > 5.0f);
  zones[idx].angleDeg  = targetDeg;

  // The C6 prototype has no position feedback. It runs until a STOP command,
  // reversal, or the global actuator safety timeout. Full hardware continues
  // to use closed-loop feedback monitoring.
  if (MOTOR_FEEDBACK_ENABLED) {
    xTaskCreate(monitorZoneTask, "zoneMonitor", 2048, (void*)(intptr_t)idx, 1, NULL);
  }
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
  if (!zoneControlEnabled(idx)) return;
  if (!HARDWARE_GPIO_ENABLED) {
    zones[idx].moving = false;
    return;
  }
  if (PROTOTYPE_HBRIDGE && zones[idx].moving) {
    const unsigned long elapsed = min(millis() - zones[idx].moveStart, zones[idx].prototypeRunMs);
    const float span = max(1.0f, zones[idx].openLimit - zones[idx].closeLimit);
    const float moved = ((float)elapsed / (float)max(1UL, zones[idx].timedTravelMs)) * span;
    zones[idx].angleDeg = constrain(zones[idx].angleDeg + (zones[idx].direction * moved), zones[idx].closeLimit, zones[idx].openLimit);
    zones[idx].targetAngle = zones[idx].angleDeg;
    zones[idx].isOpen = zones[idx].angleDeg > zones[idx].closeLimit + 1.0f;
  }
  if (PROTOTYPE_HBRIDGE) {
    ledcWriteChannel(BTS7960_RPWM_CHANNEL, 0);
    ledcWriteChannel(BTS7960_LPWM_CHANNEL, 0);
  } else {
    digitalWrite(RELAY_EXTEND[idx],  LOW);
    digitalWrite(RELAY_RETRACT[idx], LOW);
  }
  if (PROTOTYPE_HBRIDGE && prototypeTimerZone == idx) prototypeTimerZone = -1;
  zones[idx].moving = false;
  zones[idx].direction = 0;
  stateChanged = true;
  Serial.printf("  Zone %d STOPPED\n", idx+1);
}

float readFeedbackDeg(int idx) {
  if (idx < 0 || idx >= MAX_ZONES) return 0;
  if (!MOTOR_FEEDBACK_ENABLED) return zones[idx].angleDeg;
  int raw = analogRead(ADC_FEEDBACK[idx]);  // 12-bit: 0–4095
  raw = constrain(raw, zones[idx].feedbackMin, zones[idx].feedbackMax);
  float pct = (float)(raw - zones[idx].feedbackMin) / (zones[idx].feedbackMax - zones[idx].feedbackMin);
  return zones[idx].closeLimit + pct * (zones[idx].openLimit - zones[idx].closeLimit);
}

// ══════════════════════════════════════════════════════════════
//  LED CONTROL — 24V warm white via MOSFET PWM
// ══════════════════════════════════════════════════════════════

void applyLED(int zoneIdx) {
  if (PROTOTYPE_HBRIDGE) {
    const uint8_t duties[2] = {
      sys.ledOn ? (uint8_t)map(sys.brightness, 0, DEMO_LIGHT_PWM_MAX, lightPwmCalibration[0].offDuty, lightPwmCalibration[0].fullDuty) : lightPwmCalibration[0].offDuty,
      sys.ledOn ? (uint8_t)map(sys.brightness, 0, DEMO_LIGHT_PWM_MAX, lightPwmCalibration[1].offDuty, lightPwmCalibration[1].fullDuty) : lightPwmCalibration[1].offDuty,
    };
    ledcWriteChannel(DEMO_LIGHT_PWM_CHANNEL_1, duties[0]);
    ledcWriteChannel(DEMO_LIGHT_PWM_CHANNEL_2, duties[1]);
    Serial.printf("  Demo lights → %s %d%% (PWM1/PWM2=%u/%u)\n", sys.ledOn ? "ON" : "OFF", sys.brightness, duties[0], duties[1]);
    return;
  }
  if (!FULL_HARDWARE_GPIO_ENABLED) {
    Serial.println("  SAFE MODE: LED hardware command ignored");
    return;
  }
  if (!sys.warmWhiteInstalled) return;
  // zoneIdx = -1 means all zones
  uint8_t pwmVal = sys.ledOn ? sys.brightness : 0;

  int start = (zoneIdx == -1) ? 0 : zoneIdx;
  int end   = (zoneIdx == -1) ? MAX_ZONES : zoneIdx + 1;

  for (int i = start; i < end; i++) {
    if (zones[i].enabled || zoneIdx == -1) {
      ledcWrite(PWM_CHANNEL_BASE + i, pwmVal);
    }
  }
  Serial.printf("  LED → %s %d%% (PWM %d)\n", sys.ledOn?"ON":"OFF", sys.brightness, pwmVal);
}

// ══════════════════════════════════════════════════════════════
//  HEATER — Bromac 230V via relay
// ══════════════════════════════════════════════════════════════

void applyHeater() {
  if (!HEATER_HARDWARE_GPIO_ENABLED) {
    Serial.println("  SAFE MODE: heater hardware command ignored");
    return;
  }
  if (!sys.heaterInstalled) return;
  // Active LOW relay
  digitalWrite(PIN_HEATER_RELAY, sys.heaterOn ? LOW : HIGH);
  Serial.printf("  Heater → %s (target %d°C)\n", sys.heaterOn ? "ON" : "OFF", sys.heaterTarget);
}

// ══════════════════════════════════════════════════════════════
//  SCENE PRESETS
// ══════════════════════════════════════════════════════════════

void applyScene(const char* sceneId, JsonDocument* overrides) {
  Serial.printf("  Scene → %s\n", sceneId);
  snprintf(sys.activeScene, sizeof(sys.activeScene), "%s", sceneId);

  float sceneAngle = 0;
  if      (strcmp(sceneId, "entertain") == 0) { sceneAngle=75; sys.brightness=165; sys.ledOn=true;  sys.heaterOn=false; }
  else if (strcmp(sceneId, "shade")     == 0) { sceneAngle=15; sys.brightness=76;  sys.ledOn=true;  sys.heaterOn=false; }
  else if (strcmp(sceneId, "evening")   == 0) { sceneAngle=50; sys.brightness=115; sys.ledOn=true;  sys.heaterOn=true;  sys.heaterTarget=23; }
  else if (strcmp(sceneId, "storm")     == 0) { sceneAngle=0;  sys.brightness=0;   sys.ledOn=false; sys.heaterOn=false; }
  else if (strcmp(sceneId, "sunrise")   == 0) { sceneAngle=85; sys.brightness=230; sys.ledOn=true;  sys.heaterOn=false; }
  else if (strcmp(sceneId, "open")      == 0) { sceneAngle=85; sys.brightness=0;   sys.ledOn=false; sys.heaterOn=false; }
  else /* off */                              { sceneAngle=0;  sys.brightness=0;   sys.ledOn=false; sys.heaterOn=false; }

  if (overrides) {
    if (overrides->containsKey("angle")) sceneAngle = constrain((*overrides)["angle"].as<float>(), 0.0f, 85.0f);
    if (overrides->containsKey("lightsOn")) sys.ledOn = (*overrides)["lightsOn"].as<bool>();
    if (overrides->containsKey("brightness")) sys.brightness = constrain((*overrides)["brightness"].as<int>(), 0, 255);
    if (overrides->containsKey("heaterOn")) sys.heaterOn = (*overrides)["heaterOn"].as<bool>();
    if (overrides->containsKey("heaterTarget")) sys.heaterTarget = constrain((*overrides)["heaterTarget"].as<int>(), 5, 35);
    if (overrides->containsKey("weather")) sys.autoCloseRain = (*overrides)["weather"].as<bool>();
  }

  if (PROTOTYPE_HBRIDGE) {
    const float ratio = constrain(sceneAngle / 85.0f, 0.0f, 1.0f);
    for (int i = 0; i < MAX_ZONES; i++) {
      if (!zoneControlEnabled(i)) continue;
      const float target = zones[i].closeLimit + ratio * (zones[i].openLimit - zones[i].closeLimit);
      moveZoneTo(i, target);
    }
  } else {
    moveAllZones(sceneAngle);
  }

  applyLED(-1);
  applyHeater();
}

void moveAllZones(float deg) {
  for (int i = 0; i < MAX_ZONES; i++) {
    if (zoneControlEnabled(i)) moveZoneTo(i, deg);
  }
}

// ══════════════════════════════════════════════════════════════
//  SENSORS
// ══════════════════════════════════════════════════════════════

void readSensors() {
  if (!FULL_HARDWARE_GPIO_ENABLED) return;
  if (!sys.rainSensorEnabled) {
    sensors.rainRaw = 0;
    sensors.raining = false;
    return;
  }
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
  if (!FULL_HARDWARE_GPIO_ENABLED) return;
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
  if (!mqtt.connected()) return;
  // Only called on loopTask. Reuse storage instead of nesting 6 KB on
  // the task stack inside MQTT/TLS writes.
  static StaticJsonDocument<3072> doc;
  static char buf[3072];
  doc.clear();
  doc["deviceId"]       = DEVICE_ID;
  doc["firmware"]       = FIRMWARE_VERSION;
  doc["status"]         = "online";
  doc["hardwareMode"]   = hardwareModeName();
  doc["ts"]             = millis();
  doc["ledOn"]          = sys.ledOn;
  doc["brightness"]     = sys.brightness;
  doc["ledR"]           = sys.ledR;
  doc["ledG"]           = sys.ledG;
  doc["ledB"]           = sys.ledB;
  doc["heaterOn"]       = sys.heaterOn;
  doc["heaterTarget"]   = sys.heaterTarget;
  doc["heaterPower"]    = sys.heaterPower;
  doc["heaterInstalled"] = sys.heaterInstalled;
  doc["lightingInstalled"] = sys.lightingInstalled;
  doc["warmWhiteInstalled"] = sys.warmWhiteInstalled;
  doc["rgbLightingInstalled"] = sys.rgbLightingInstalled;
  doc["rainSensorEnabled"] = sys.rainSensorEnabled;
  doc["windSensorEnabled"] = sys.windSensorEnabled;
  doc["commissioned"]   = deviceCommissioned;
  doc["autoCloseRain"]  = sys.autoCloseRain;
  doc["zonesLocked"]    = sys.zonesLocked;
  doc["activeScene"]    = sys.activeScene;
  doc["rssi"]           = WiFi.RSSI();
  doc["uptime"]         = millis() / 1000;
  JsonArray pwmCalibration = doc.createNestedArray("lightPwmCalibration");
  for (const auto& output : lightPwmCalibration) {
    JsonObject calibration = pwmCalibration.createNestedObject();
    calibration["offDuty"] = output.offDuty;
    calibration["fullDuty"] = output.fullDuty;
  }

  // Zone states
  JsonArray zArr = doc.createNestedArray("zones");
  for (int i = 0; i < MAX_ZONES; i++) {
    JsonObject z = zArr.createNestedObject();
    z["index"]    = i + 1;
    z["enabled"]  = zoneControlEnabled(i);
    z["open"]     = zones[i].isOpen;
    z["angle"]    = zones[i].angleDeg;
    z["moving"]   = zones[i].moving;
    z["direction"] = zones[i].direction;
    z["feedbackAvailable"] = MOTOR_FEEDBACK_ENABLED;
    if (MOTOR_FEEDBACK_ENABLED) z["feedback"] = readFeedbackDeg(i);
    else z["feedback"] = nullptr;
    float position = MOTOR_FEEDBACK_ENABLED ? readFeedbackDeg(i) : zones[i].angleDeg;
    if (PROTOTYPE_HBRIDGE && zones[i].moving) {
      const unsigned long elapsed = min(millis() - zones[i].moveStart, zones[i].prototypeRunMs);
      const float span = max(1.0f, zones[i].openLimit - zones[i].closeLimit);
      position += zones[i].direction * ((float)elapsed / max(1UL, zones[i].timedTravelMs)) * span;
      position = zones[i].direction > 0 ? min(position, zones[i].targetAngle) : max(position, zones[i].targetAngle);
    }
    z["position"] = constrain(position, zones[i].closeLimit, zones[i].openLimit);
    z["positionEstimated"] = !MOTOR_FEEDBACK_ENABLED;
    z["targetAngle"] = zones[i].targetAngle;
    z["travelMs"] = zones[i].timedTravelMs;
  }

  if (doc.overflowed() || measureJson(doc) >= sizeof(buf)) {
    Serial.println("State JSON exceeds buffer");
    return;
  }
  serializeJson(doc, buf, sizeof(buf));
  if (!mqtt.publish(TOPIC_STATE.c_str(), buf, true)) {
    Serial.println("State publish failed");
    return;
  }  // retained=true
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

// ═════════════════════════════════════════════════════════════
//  BLE INSTALLER COMMISSIONING
// ════════════════════════════════════════════════════════════

void loadProvisioningState() {
  prefs.begin("atea", false);
  DEVICE_ID = prefs.getString("device_id", DEFAULT_DEVICE_ID);
  deviceCommissioned = prefs.getBool("commissioned", false);
  prefs.end();
}

void publishBleStatus(const char* type, bool ok, const char* message) {
  if (!provisioningStatus) return;
  StaticJsonDocument<512> doc;
  doc["type"] = type;
  doc["ok"] = ok;
  doc["message"] = message;
  doc["deviceId"] = DEVICE_ID;
  doc["firmware"] = FIRMWARE_VERSION;
  doc["commissioned"] = deviceCommissioned;
  doc["hardwareMode"] = hardwareModeName();
  JsonArray pwmCalibration = doc.createNestedArray("lightPwmCalibration");
  for (const auto& output : lightPwmCalibration) {
    JsonObject calibration = pwmCalibration.createNestedObject();
    calibration["offDuty"] = output.offDuty;
    calibration["fullDuty"] = output.fullDuty;
  }
  char payload[512];
  size_t length = serializeJson(doc, payload, sizeof(payload));
  provisioningStatus->setValue((uint8_t*)payload, length);
  provisioningStatus->notify();
}

void startBleProvisioning(bool allowCommissioned) {
  (void)allowCommissioned;
  if (bleProvisioningActive) return;

  String deviceName = "ATEA-" + DEVICE_ID;
  if (!bleProvisioningInitialized) {
    BLEDevice::init(deviceName.c_str());
    BLEDevice::setMTU(512);
#if defined(ATEA_NODEMCU32S)
    BLEDevice::setSecurityAuth(true, false, true);
    BLEDevice::setSecurityIOCap(BLE_HS_IO_NO_INPUT_OUTPUT);
    BLEDevice::setSecurityPasskey(atoi(INSTALLER_ACCESS_PIN));
#else
    BLESecurity::setAuthenticationMode(true, false, true);
    BLESecurity::setCapability(ESP_IO_CAP_NONE);
    BLESecurity::setPassKey(true, atoi(INSTALLER_ACCESS_PIN));
    BLESecurity::setKeySize(16);
    BLESecurity::setInitEncryptionKey();
    BLESecurity::setRespEncryptionKey();
#endif
    provisioningServer = BLEDevice::createServer();
    provisioningServer->setCallbacks(new ProvisioningServerCallbacks());

    BLEService* service = provisioningServer->createService(BLE_SERVICE_UUID);
    BLECharacteristic* command = service->createCharacteristic(
      BLE_COMMAND_UUID,
#if defined(ATEA_NODEMCU32S)
      NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR | NIMBLE_PROPERTY::WRITE_ENC
#else
      BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
#endif
    );
#if !defined(ATEA_NODEMCU32S)
    command->setAccessPermissions(ESP_GATT_PERM_WRITE_ENCRYPTED);
#endif
    command->setCallbacks(new ProvisioningCommandCallbacks());

    provisioningStatus = service->createCharacteristic(
      BLE_STATUS_UUID,
#if defined(ATEA_NODEMCU32S)
      NIMBLE_PROPERTY::READ | NIMBLE_PROPERTY::NOTIFY | NIMBLE_PROPERTY::READ_ENC
#else
      BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY
#endif
    );
#if !defined(ATEA_NODEMCU32S)
    provisioningStatus->setAccessPermissions(ESP_GATT_PERM_READ_ENCRYPTED);
#endif
    // NimBLE supplies the notification CCCD automatically.
    service->start();

    BLEAdvertising* advertising = BLEDevice::getAdvertising();
#if defined(ATEA_NODEMCU32S)
    BLEAdvertisementData scanResponse;
    scanResponse.setName(deviceName.c_str());
    advertising->setScanResponseData(scanResponse);
#else
    advertising->setName(deviceName);
#endif
    advertising->addServiceUUID(BLE_SERVICE_UUID);
#if defined(ATEA_NODEMCU32S)
    advertising->enableScanResponse(true);
#else
    advertising->setScanResponse(true);
#endif
    bleProvisioningInitialized = true;
  }

  BLEAdvertising* advertising = BLEDevice::getAdvertising();
  advertising->start();
  bleProvisioningActive = true;
  publishBleStatus("ready", true, "ATEA Bluetooth control channel available");
  Serial.printf("✓ BLE available as %s (persistent advertising)\n", deviceName.c_str());
}

void stopBleProvisioning() {
  if (!bleProvisioningActive) return;
  BLEDevice::getAdvertising()->stop();
  bleProvisioningActive = false;
  Serial.println("✓ BLE commissioning locked");
}

bool validTopicSegment(const char* value) {
  const size_t length = strlen(value);
  if (length == 0 || length > 32) return false;
  for (size_t i = 0; i < length; i++) {
    const char c = value[i];
    if (!isalnum((unsigned char)c) && c != '-' && c != '_') return false;
  }
  return true;
}

void handleBleCommand(const String& message) {
  StaticJsonDocument<768> doc;
  if (deserializeJson(doc, message)) {
    publishBleStatus("error", false, "Invalid commissioning message");
    return;
  }

  const char* op = doc["op"] | "";
  if (strcmp(op, "update") == 0) {
    const char* pin = doc["pin"] | "";
    if (strlen(INSTALLER_ACCESS_PIN) != 6 || strlen(pin) != 6 ||
        strcmp(pin, INSTALLER_ACCESS_PIN) != 0) {
      publishBleStatus("update", false, "Installer PIN required");
      return;
    }
    if (!PROTOTYPE_HBRIDGE || otaControlPaused()) {
      publishBleStatus("update", false, "Update mode is unavailable or already active");
      return;
    }
    otaStartRequested.store(true);
    return;
  }
  if (strcmp(op, "updateCancel") == 0) {
    const char* pin = doc["pin"] | "";
    if (strlen(pin) == 6 && strcmp(pin, INSTALLER_ACCESS_PIN) == 0) {
      otaCancelRequested.store(true);
      publishBleStatus("update", true, "Update cancellation requested");
    } else publishBleStatus("update", false, "Installer PIN required");
    return;
  }
  if (otaControlPaused()) {
    publishBleStatus("error", false, "Controls paused during firmware update");
    return;
  }
  if (strcmp(op, "test") == 0 || strcmp(op, "t") == 0) {
    const char* command = doc["cmd"] | "";
    const int zoneNumber = doc["zone"] | 1;
    if (zoneNumber < 1 || zoneNumber > MAX_ZONES || !zoneControlEnabled(zoneNumber - 1)) {
      publishBleStatus("test", false, "Invalid or disabled test zone");
      return;
    }
    const int zoneIdx = zoneNumber - 1;
    if (strcmp(command, "stop") == 0) {
      stopZone(zoneIdx);
      publishBleStatus("test", true, "Actuator stopped");
      return;
    }
    if (strcmp(command, "calibrate") == 0) {
      const char* point = doc["point"] | "";
      stopZone(zoneIdx);
      if (strcmp(point, "open") == 0) {
        zones[zoneIdx].openLimit = 160.0f;
        zones[zoneIdx].angleDeg = zones[zoneIdx].openLimit;
        if (travelCalibrationStart[zoneIdx] != 0) {
          const unsigned long measured = millis() - travelCalibrationStart[zoneIdx];
          if (measured >= PROTOTYPE_JOG_MS && measured <= ACTUATOR_RUNTIME_MS * 2UL) {
            zones[zoneIdx].timedTravelMs = measured;
            Serial.printf("  Zone %d full travel measured: %lu ms\n", zoneIdx + 1, measured);
          }
          travelCalibrationStart[zoneIdx] = 0;
        }
      } else if (strcmp(point, "close") == 0) {
        zones[zoneIdx].closeLimit = 0.0f;
        zones[zoneIdx].angleDeg = zones[zoneIdx].closeLimit;
        travelCalibrationPending[zoneIdx] = true;
        travelCalibrationStart[zoneIdx] = 0;
      } else {
        publishBleStatus("test", false, "Calibration point must be open or close");
        return;
      }
      if (!saveState()) {
        publishBleStatus("test", false, "Calibration storage write failed");
        return;
      }
      if (strcmp(point, "open") == 0 && zones[zoneIdx].timedTravelMs != ACTUATOR_RUNTIME_MS) {
        char message[80];
        snprintf(message, sizeof(message), "100%% endpoint saved; travel %lus", zones[zoneIdx].timedTravelMs / 1000UL);
        publishBleStatus("test", true, message);
      } else {
        publishBleStatus("test", true, strcmp(point, "open") == 0 ? "100% endpoint saved" : "0% endpoint saved");
      }
      return;
    }
    if (strcmp(command, "led") == 0) {
      sys.ledOn = doc["on"] | false;
      sys.brightness = constrain(doc["brightness"] | 153, 0, 255);
      if (doc.containsKey("r")) sys.ledR = constrain(doc["r"].as<int>(), 0, 255);
      if (doc.containsKey("g")) sys.ledG = constrain(doc["g"].as<int>(), 0, 255);
      if (doc.containsKey("b")) sys.ledB = constrain(doc["b"].as<int>(), 0, 255);
      applyLED(-1);
      publishBleStatus("test", true, sys.ledOn ? "Lights on" : "Lights off");
      return;
    }
    if (strcmp(command, "lightCalibration") == 0) {
      const int outputNumber = doc["output"] | 0;
      const int offDuty = doc["offDuty"] | -1;
      const int fullDuty = doc["fullDuty"] | -1;
      if (!PROTOTYPE_HBRIDGE || outputNumber < 1 || outputNumber > 2 ||
          offDuty < 0 || offDuty > DEMO_LIGHT_PWM_MAX ||
          fullDuty < 0 || fullDuty > DEMO_LIGHT_PWM_MAX || abs(offDuty - fullDuty) < 8) {
        publishBleStatus("test", false, "Invalid light PWM calibration");
        return;
      }
      lightPwmCalibration[outputNumber - 1].offDuty = (uint8_t)offDuty;
      lightPwmCalibration[outputNumber - 1].fullDuty = (uint8_t)fullDuty;
      if (!saveState()) {
        publishBleStatus("test", false, "Light calibration storage write failed");
        return;
      }
      applyLED(-1);
      stateChanged = true;
      publishBleStatus("test", true, "Light PWM calibration saved");
      return;
    }
    if (strcmp(command, "louver") == 0) {
      const bool openCommand = doc["open"] | false;
      moveZoneTo(zoneIdx, openCommand ? zones[zoneIdx].openLimit : zones[zoneIdx].closeLimit);
      publishBleStatus("test", true, openCommand ? "Actuator opening" : "Actuator closing");
      return;
    }
    publishBleStatus("test", false, "Unsupported actuator test command");
    return;
  }

  if (strcmp(op, "blocks") == 0 || strcmp(op, "b") == 0) {
    uint8_t zonesMask = doc["z"] | 0;
    sys.windSensorEnabled = doc["w"] | false;
    sys.rainSensorEnabled = doc["r"] | false;
    if (doc.containsKey("wt")) sys.windThreshold = constrain(doc["wt"].as<float>(), 20.0f, 80.0f);
    if (doc.containsKey("wr")) sys.windReliefAngle = constrain(doc["wr"].as<float>(), 50.0f, 85.0f);
    sys.heaterInstalled = doc["h"] | false;
    const bool legacyLighting = doc["l"] | false;
    sys.warmWhiteInstalled = doc.containsKey("ww") ? doc["ww"].as<bool>() : legacyLighting;
    sys.rgbLightingInstalled = doc["rgb"] | false;
    sys.lightingInstalled = sys.warmWhiteInstalled || sys.rgbLightingInstalled;
    for (int i = 0; i < MAX_ZONES; i++) zones[i].enabled = zonesMask & (1U << i);
    if (!saveState()) {
      publishBleStatus("blocks", false, "Hardware configuration storage write failed");
      return;
    }
    stateChanged = true;
    publishBleStatus("blocks", true, HARDWARE_GPIO_ENABLED ? "Hardware blocks saved" : "Blocks saved; GPIO remains in network-only safe mode");
    return;
  }

  if (strcmp(op, "wifi") == 0 || strcmp(op, "w") == 0) {
    const char* ssid = doc["s"] | "";
    const char* password = doc["p"] | "";
    const char* tenantId = doc["t"] | "t1";
    const char* userId = doc["u"] | "u1";
    const char* deviceId = doc["d"] | DEFAULT_DEVICE_ID;

    if (strlen(ssid) == 0 || strlen(ssid) > 32 || strlen(password) > 63) {
      publishBleStatus("wifi", false, "Invalid Wi-Fi name or password length");
      return;
    }
    if (!validTopicSegment(tenantId) || !validTopicSegment(userId) || !validTopicSegment(deviceId)) {
      publishBleStatus("wifi", false, "Invalid installation identity");
      return;
    }

    if (!prefs.begin("atea", false)) {
      publishBleStatus("wifi", false, "Cannot open provisioning storage");
      return;
    }
    bool saved = true;
    auto saveString = [&](const char* key, const char* value) {
      const size_t written = prefs.putString(key, value);
      saved = (written == strlen(value) &&
               prefs.getString(key, "__atea_missing__") == value) && saved;
    };
    saveString("wifi_ssid", ssid);
    saveString("wifi_pass", password);
    saveString("tenant_id", tenantId);
    saveString("user_id", userId);
    saveString("device_id", deviceId);
    saved = (prefs.putBool("commissioned", false) == 1) && saved;
    prefs.end();
    if (!saved) {
      publishBleStatus("wifi", false, "Provisioning storage write failed; not restarting");
      return;
    }
    publishBleStatus("wifi", true, "Wi-Fi saved; device restarting");
    pendingProvisioningRestart = millis() + 1500;
    return;
  }

  if (strcmp(op, "handoff") == 0 || strcmp(op, "h") == 0) {
    if (WiFi.status() != WL_CONNECTED || !mqtt.connected()) {
      publishBleStatus("handoff", false, "Verify Wi-Fi and cloud connection first");
      return;
    }
    if (!prefs.begin("atea", false)) {
      publishBleStatus("handoff", false, "Cannot open provisioning storage");
      return;
    }
    const bool saved = prefs.putBool("commissioned", true) == 1;
    prefs.end();
    if (!saved) {
      publishBleStatus("handoff", false, "Commissioning storage write failed");
      return;
    }
    deviceCommissioned = true;
    stateChanged = true;
    publishBleStatus("handoff", true, "Commissioning complete");
    return;
  }

  if (strcmp(op, "status") == 0 || strcmp(op, "s") == 0) {
    publishBleStatus("status", true, mqtt.connected() ? "Cloud connected" : "Waiting for cloud");
    return;
  }

  publishBleStatus("error", false, "Unknown commissioning operation");
}

// ══════════════════════════════════════════════════════════════
//  WIFI + MQTT
// ══════════════════════════════════════════════════════════════

void connectWiFi() {
  prefs.begin("atea", true);
  wifiConfigured = prefs.isKey("wifi_ssid");
  provisionedWifiSsid = prefs.getString("wifi_ssid", DEFAULT_WIFI_SSID);
  provisionedWifiPass = prefs.getString("wifi_pass",  DEFAULT_WIFI_PASS);
  DEVICE_ID   = prefs.getString("device_id",  DEFAULT_DEVICE_ID);
  String tenId= prefs.getString("tenant_id",  "t1");
  String usrId= prefs.getString("user_id",    "u1");
  prefs.end();

  const String topicBase = "atea/" + tenId + "/" + usrId + "/" + DEVICE_ID;
  TOPIC_CMD    = topicBase + "/cmd";
  TOPIC_STATE  = topicBase + "/state";
  TOPIC_SENSOR = topicBase + "/sensors";

  if (!wifiConfigured) {
    Serial.println("WiFi not provisioned — waiting for installer over BLE");
    return;
  }

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  // Auckland local time, including NZ daylight saving changes.
  configTzTime("NZST-12NZDT,M9.5.0,M4.1.0/3", "pool.ntp.org", "time.nist.gov");
  Serial.printf("WiFi connecting → %s\n", provisionedWifiSsid.c_str());
  WiFi.begin(provisionedWifiSsid.c_str(), provisionedWifiPass.c_str());
  lastWiFiRetry = millis();
  wifiDisconnectedSince = lastWiFiRetry;
}

void maintainWiFi(unsigned long now) {
  if (!wifiConfigured) return;

  if (WiFi.status() == WL_CONNECTED) {
    if (wifiDisconnectedSince != 0) {
      Serial.printf("WiFi connected: %s\n", WiFi.localIP().toString().c_str());
    }
    wifiDisconnectedSince = 0;
    return;
  }

  if (wifiDisconnectedSince == 0) wifiDisconnectedSince = now;
  if (now - lastWiFiRetry >= WIFI_RETRY_MS) {
    lastWiFiRetry = now;
    Serial.println("WiFi offline; retrying configured network");
    WiFi.begin(provisionedWifiSsid.c_str(), provisionedWifiPass.c_str());
  }

  if (deviceCommissioned && !bleProvisioningActive && now - wifiDisconnectedSince >= WIFI_BLE_RECOVERY_MS) {
    Serial.println("WiFi recovery timeout; reopening PIN-protected BLE commissioning");
    startBleProvisioning(true);
  }
}

void connectMQTT() {
  if (WiFi.status() != WL_CONNECTED) return;
  String clientId = "atea-" + DEVICE_ID;
  String willPayload = "{\"status\":\"offline\",\"device\":\"" + DEVICE_ID + "\"}";
  Serial.printf("MQTT → %s:%d\n", MQTT_HOST, MQTT_PORT);

  Serial.printf("MQTT TLS free=%u largest=%u\n", ESP.getFreeHeap(), ESP.getMaxAllocHeap());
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
  prefs.begin("atea_cfg", true);
  sys.ledOn          = prefs.getBool("led_on",     false);
  sys.brightness     = prefs.getUChar("bri",       60);
  sys.ledR           = prefs.getUChar("led_r",     255);
  sys.ledG           = prefs.getUChar("led_g",     224);
  sys.ledB           = prefs.getUChar("led_b",     178);
  lightPwmCalibration[0].offDuty = prefs.getUChar("l1_off", DEMO_LIGHT_PWM_MAX);
  lightPwmCalibration[0].fullDuty = prefs.getUChar("l1_full", 0);
  lightPwmCalibration[1].offDuty = prefs.getUChar("l2_off", DEMO_LIGHT_PWM_MAX);
  lightPwmCalibration[1].fullDuty = prefs.getUChar("l2_full", 0);
  sys.heaterOn       = prefs.getBool("heat_on",    false);
  sys.heaterTarget   = prefs.getUChar("heat_tgt",  22);
  sys.heaterInstalled= prefs.getBool("heat_inst",  false);
  sys.lightingInstalled = prefs.getBool("light_inst", false);
  sys.warmWhiteInstalled = prefs.getBool("warm_inst", sys.lightingInstalled);
  sys.rgbLightingInstalled = prefs.getBool("rgb_inst", false);
  sys.lightingInstalled = sys.warmWhiteInstalled || sys.rgbLightingInstalled;
  sys.rainSensorEnabled = prefs.getBool("rain_en", false);
  sys.autoCloseRain  = prefs.getBool("auto_rain",  true);
  sys.windSensorEnabled = prefs.getBool("wind_en", false);
  sys.windThreshold  = prefs.getFloat("wind_thr",  40.0f);
  sys.windReliefAngle= prefs.getFloat("wind_rel",  70.0f);
  sys.zonesLocked    = prefs.getBool("zones_lock", true);

  for (int i = 0; i < MAX_ZONES; i++) {
    char key[20];
    snprintf(key, 20, "z%d_en", i);  zones[i].enabled   = prefs.getBool(key, i==0);
    snprintf(key, 20, "z%d_ang", i); zones[i].angleDeg  = prefs.getFloat(key, 0);
    snprintf(key, 20, "z%d_opl", i); zones[i].openLimit = prefs.getFloat(key, 160);
    snprintf(key, 20, "z%d_cll", i); zones[i].closeLimit= prefs.getFloat(key, 0);
    snprintf(key, 20, "z%d_tms", i); zones[i].timedTravelMs = max((unsigned long)PROTOTYPE_JOG_MS, prefs.getULong(key, ACTUATOR_RUNTIME_MS));
    snprintf(key, 20, "z%d_fmn", i); zones[i].feedbackMin= prefs.getInt(key, 200);
    snprintf(key, 20, "z%d_fmx", i); zones[i].feedbackMax= prefs.getInt(key, 3700);
  }
  prefs.end();
  Serial.println("✓ Config loaded from NVS");
}

void loadSchedules() {
  prefs.begin("atea_sched", true);
  for (int i = 0; i < MAX_SCHEDULES; i++) {
    char key[8];
    snprintf(key, sizeof(key), "s%d", i);
    schedules[i] = ScheduleEntry{};
    const size_t storedLength = prefs.getBytesLength(key);
    if (storedLength == sizeof(ScheduleEntry)) {
      prefs.getBytes(key, &schedules[i], sizeof(ScheduleEntry));
    } else if (storedLength == sizeof(LegacyScheduleEntry)) {
      LegacyScheduleEntry legacy{};
      prefs.getBytes(key, &legacy, sizeof(legacy));
      schedules[i].on = legacy.on;
      schedules[i].hour = legacy.hour;
      schedules[i].minute = legacy.minute;
      schedules[i].daysMask = legacy.daysMask;
      snprintf(schedules[i].sceneId, sizeof(schedules[i].sceneId), "%s", legacy.sceneId);
    }
    schedules[i].lastRunKey = 0;
  }
  prefs.end();
  Serial.println("✓ Controller schedules loaded");
}

void saveSchedules() {
  prefs.begin("atea_sched", false);
  for (int i = 0; i < MAX_SCHEDULES; i++) {
    char key[8];
    snprintf(key, sizeof(key), "s%d", i);
    ScheduleEntry stored = schedules[i];
    stored.lastRunKey = 0;
    prefs.putBytes(key, &stored, sizeof(ScheduleEntry));
  }
  prefs.end();
}

void handleScheduleCommand(JsonDocument& doc) {
  const int id = doc["id"] | 0;
  if (id < 1 || id > MAX_SCHEDULES) {
    Serial.println("  Schedule rejected: id must be 1-8");
    return;
  }
  ScheduleEntry& entry = schedules[id - 1];
  const char* action = doc["action"] | "";
  if (strcmp(action, "clear") == 0) {
    entry = ScheduleEntry{};
    saveSchedules();
    Serial.printf("  Schedule %d cleared\n", id);
  } else if (strcmp(action, "set") == 0) {
    const int hour = doc["hour"] | -1;
    const int minute = doc["minute"] | -1;
    const int daysMask = doc["daysMask"] | 0;
    const char* sceneId = doc["sceneId"] | "sunrise";
    const bool hasSceneSettings = doc.containsKey("angle") || doc.containsKey("lightsOn") ||
      doc.containsKey("brightness") || doc.containsKey("heaterOn") || doc.containsKey("heaterTarget") ||
      doc.containsKey("weather");
    const bool knownScene = strcmp(sceneId, "entertain") == 0 || strcmp(sceneId, "shade") == 0 ||
      strcmp(sceneId, "evening") == 0 || strcmp(sceneId, "storm") == 0 ||
      strcmp(sceneId, "sunrise") == 0 || strcmp(sceneId, "open") == 0 || strcmp(sceneId, "off") == 0;
    const float sceneAngle = doc["angle"] | 0.0f;
    const int brightness = doc["brightness"] | 0;
    const int heaterTarget = doc["heaterTarget"] | 22;
    const bool completeSceneSettings = doc.containsKey("angle") && doc.containsKey("lightsOn") &&
      doc.containsKey("brightness") && doc.containsKey("heaterOn") && doc.containsKey("heaterTarget") &&
      doc.containsKey("weather");
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || daysMask < 0 || daysMask > 127 ||
        strlen(sceneId) >= sizeof(entry.sceneId) || !knownScene ||
        (hasSceneSettings && (!completeSceneSettings || !isfinite(sceneAngle) || sceneAngle < 0 || sceneAngle > 85 ||
          brightness < 0 || brightness > 255 || heaterTarget < 5 || heaterTarget > 35))) {
      Serial.println("  Schedule rejected: invalid time, days, or scene");
      return;
    }
    entry.on = doc["on"] | false;
    entry.hour = hour;
    entry.minute = minute;
    entry.daysMask = daysMask;
    snprintf(entry.sceneId, sizeof(entry.sceneId), "%s", sceneId);
    entry.lastRunKey = 0;
    entry.hasSceneSettings = hasSceneSettings;
    if (hasSceneSettings) {
      entry.angle = sceneAngle;
      entry.brightness = brightness;
      entry.lightsOn = doc["lightsOn"].as<bool>();
      entry.heaterOn = doc["heaterOn"].as<bool>();
      entry.heaterTarget = heaterTarget;
      entry.weather = doc["weather"].as<bool>();
    }
    saveSchedules();
    Serial.printf("  Schedule %d saved: %s %02d:%02d mask=%u scene=%s\n", id, entry.on ? "ON" : "OFF", entry.hour, entry.minute, entry.daysMask, entry.sceneId);
  } else {
    Serial.println("  Schedule rejected: action must be set or clear");
    return;
  }
  stateChanged = true;
}

void runSchedules() {
  // Once NTP has set the clock, schedules continue through a temporary
  // Wi-Fi/MQTT outage using the ESP32 system clock.
  if (!clockConfigured && WiFi.status() != WL_CONNECTED) return;
  struct tm localNow;
  if (!getLocalTime(&localNow, 10)) return;
  clockConfigured = localNow.tm_year >= 124;
  if (!clockConfigured) return;

  const int minuteKey = localNow.tm_yday * 1440 + localNow.tm_hour * 60 + localNow.tm_min;
  if (minuteKey == lastScheduleMinute) return;
  lastScheduleMinute = minuteKey;

  const uint32_t runKey = (uint32_t)(localNow.tm_year + 1900) * 1000000UL +
    (uint32_t)(localNow.tm_yday + 1) * 10000UL + localNow.tm_hour * 100UL + localNow.tm_min;
  for (int i = 0; i < MAX_SCHEDULES; i++) {
    ScheduleEntry& entry = schedules[i];
    if (!entry.on || entry.daysMask == 0 || !(entry.daysMask & (1U << localNow.tm_wday)) ||
        entry.hour != localNow.tm_hour || entry.minute != localNow.tm_min || entry.lastRunKey == runKey) continue;
    entry.lastRunKey = runKey;
    Serial.printf("  Schedule %d firing: %s\n", i + 1, entry.sceneId);
    if (entry.hasSceneSettings) {
      StaticJsonDocument<192> overrides;
      overrides["angle"] = entry.angle;
      overrides["lightsOn"] = entry.lightsOn;
      overrides["brightness"] = entry.brightness;
      overrides["heaterOn"] = entry.heaterOn;
      overrides["heaterTarget"] = entry.heaterTarget;
      overrides["weather"] = entry.weather;
      applyScene(entry.sceneId, &overrides);
    } else {
      applyScene(entry.sceneId);
    }
    stateChanged = true;
  }
}

bool saveState() {
  if (!prefs.begin("atea_cfg", false)) {
    Serial.println("Cannot open configuration storage");
    return false;
  }
  bool saved = true;
  saved = (prefs.putBool("led_on",   sys.ledOn) == 1) && saved;
  saved = (prefs.putUChar("bri",     sys.brightness) == 1) && saved;
  saved = (prefs.putUChar("led_r",   sys.ledR) == 1) && saved;
  saved = (prefs.putUChar("led_g",   sys.ledG) == 1) && saved;
  saved = (prefs.putUChar("led_b",   sys.ledB) == 1) && saved;
  saved = (prefs.putUChar("l1_off", lightPwmCalibration[0].offDuty) == 1) && saved;
  saved = (prefs.putUChar("l1_full", lightPwmCalibration[0].fullDuty) == 1) && saved;
  saved = (prefs.putUChar("l2_off", lightPwmCalibration[1].offDuty) == 1) && saved;
  saved = (prefs.putUChar("l2_full", lightPwmCalibration[1].fullDuty) == 1) && saved;
  saved = (prefs.putBool("heat_on",  sys.heaterOn) == 1) && saved;
  saved = (prefs.putUChar("heat_tgt",sys.heaterTarget) == 1) && saved;
  saved = (prefs.putBool("heat_inst",sys.heaterInstalled) == 1) && saved;
  saved = (prefs.putBool("light_inst",sys.lightingInstalled) == 1) && saved;
  saved = (prefs.putBool("warm_inst",sys.warmWhiteInstalled) == 1) && saved;
  saved = (prefs.putBool("rgb_inst",sys.rgbLightingInstalled) == 1) && saved;
  saved = (prefs.putBool("rain_en",sys.rainSensorEnabled) == 1) && saved;
  saved = (prefs.putBool("wind_en",sys.windSensorEnabled) == 1) && saved;
  saved = (prefs.putFloat("wind_thr",sys.windThreshold) == 4) && saved;
  saved = (prefs.putFloat("wind_rel",sys.windReliefAngle) == 4) && saved;
  saved = (prefs.putBool("auto_rain",sys.autoCloseRain) == 1) && saved;
  saved = (prefs.putBool("zones_lock",sys.zonesLocked) == 1) && saved;
  for (int i = 0; i < MAX_ZONES; i++) {
    char key[20];
    snprintf(key, 20, "z%d_en", i);  saved = (prefs.putBool(key, zones[i].enabled) == 1) && saved;
    snprintf(key, 20, "z%d_ang", i); saved = (prefs.putFloat(key, zones[i].angleDeg) == 4) && saved;
    snprintf(key, 20, "z%d_tms", i); saved = (prefs.putULong(key, zones[i].timedTravelMs) == 4) && saved;
  }
  prefs.end();
  if (!saved) Serial.println("Configuration storage write failed");
  return saved;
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
  if (line == "ENABLE_BLE") {
    prefs.begin("atea", false);
    prefs.putBool("commissioned", false);
    prefs.end();
    deviceCommissioned = false;
    startBleProvisioning();
    Serial.println("✓ Installer BLE reopened; Wi-Fi settings retained");
    return;
  }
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
  if (!validTopicSegment(fields[0].c_str()) || !validTopicSegment(fields[1].c_str()) ||
      !validTopicSegment(fields[2].c_str()) || fields[3].length() == 0 ||
      fields[3].length() > 32 || fields[4].length() > 63) {
    Serial.println("✗ Provisioning failed — invalid identity or Wi-Fi field length");
    return;
  }

  prefs.begin("atea", false);
  prefs.putString("tenant_id", fields[0]);
  prefs.putString("user_id",   fields[1]);
  prefs.putString("device_id", fields[2]);
  prefs.putString("wifi_ssid", fields[3]);
  prefs.putString("wifi_pass", fields[4]);
  prefs.putBool("commissioned", false);
  prefs.end();

  Serial.println("✓ Provisioned — restarting in 2s");
  delay(2000);
  ESP.restart();
}

// ══════════════════════════════════════════════════════════════
//  OTA UPDATE
// ══════════════════════════════════════════════════════════════

void performOTA(const char* url) {
  (void)url;
  Serial.println("URL updates disabled. Use Installer Mode > Update controller.");
}

// ── Utilities ──────────────────────────────────────────────────
void windISR() {
  const unsigned long pulses = sensors.windPulses;
  sensors.windPulses = pulses + 1;
}

void prototypeMotorTimerCallback(TimerHandle_t) {
  const int idx = prototypeTimerZone;
  if (!PROTOTYPE_HBRIDGE || idx < 0 || idx >= MAX_ZONES) return;
  if (prototypeTimerZone != idx || !zones[idx].moving) return;
  ledcWriteChannel(BTS7960_RPWM_CHANNEL, 0);
  ledcWriteChannel(BTS7960_LPWM_CHANNEL, 0);
  zones[idx].angleDeg = zones[idx].targetAngle;
  zones[idx].isOpen = zones[idx].angleDeg > zones[idx].closeLimit + 1.0f;
  zones[idx].moving = false;
  zones[idx].direction = 0;
  prototypeTimerZone = -1;
  stateChanged = true;
  Serial.printf("  Zone %d STOPPED by independent C6 safety timer\n", idx + 1);
}

void initMotorOutputsSafe() {
  if (!HARDWARE_GPIO_ENABLED) return;
#if defined(ATEA_NODEMCU32S)
  // Active-low heater relay: latch OFF before enabling the output.
  // IDF writes the output latch before Arduino enables the pin. Arduino 3
  // rejects digitalWrite() before pinMode(), so it cannot preload this latch.
  gpio_set_level((gpio_num_t)PIN_HEATER_RELAY, 1);
  pinMode(PIN_HEATER_RELAY, OUTPUT);
  digitalWrite(PIN_HEATER_RELAY, HIGH);
#endif
  for (int i = 0; i < MAX_ZONES; i++) {
    if (!zoneHardwareMapped(i)) continue;
    // Configure direction pins before writing their inactive level.
    pinMode(RELAY_EXTEND[i], OUTPUT);
    pinMode(RELAY_RETRACT[i], OUTPUT);
    digitalWrite(RELAY_EXTEND[i], LOW);
    digitalWrite(RELAY_RETRACT[i], LOW);
  }
  if (PROTOTYPE_HBRIDGE) {
    // Separate motor channels share a timer; lighting uses channels 2/3.
    pinMode(BENCH_LIGHT_PWM_1, OUTPUT);
    pinMode(BENCH_LIGHT_PWM_2, OUTPUT);
    digitalWrite(BENCH_LIGHT_PWM_1, lightPwmCalibration[0].offDuty > 127 ? HIGH : LOW);
    digitalWrite(BENCH_LIGHT_PWM_2, lightPwmCalibration[1].offDuty > 127 ? HIGH : LOW);
    ledcAttachChannel(RELAY_EXTEND[0], HC160_PWM_FREQ, HC160_PWM_RESOLUTION, BTS7960_RPWM_CHANNEL);
    ledcAttachChannel(RELAY_RETRACT[0], HC160_PWM_FREQ, HC160_PWM_RESOLUTION, BTS7960_LPWM_CHANNEL);
    ledcWriteChannel(BTS7960_RPWM_CHANNEL, 0);
    ledcWriteChannel(BTS7960_LPWM_CHANNEL, 0);
    ledcAttachChannel(BENCH_LIGHT_PWM_1, PWM_FREQ, PWM_RESOLUTION, DEMO_LIGHT_PWM_CHANNEL_1);
    ledcAttachChannel(BENCH_LIGHT_PWM_2, PWM_FREQ, PWM_RESOLUTION, DEMO_LIGHT_PWM_CHANNEL_2);
    ledcWriteChannel(DEMO_LIGHT_PWM_CHANNEL_1, lightPwmCalibration[0].offDuty);
    ledcWriteChannel(DEMO_LIGHT_PWM_CHANNEL_2, lightPwmCalibration[1].offDuty);
  }
}

void initGPIO() {
  for (int i = 0; i < MAX_ZONES; i++) {
    if (!zoneControlEnabled(i)) continue;
    if (MOTOR_FEEDBACK_ENABLED) pinMode(ADC_FEEDBACK[i], INPUT);
  }
  if (HEATER_HARDWARE_GPIO_ENABLED && sys.heaterInstalled) {
    pinMode(PIN_HEATER_RELAY, OUTPUT); digitalWrite(PIN_HEATER_RELAY, HIGH);
  }
  if (FULL_HARDWARE_GPIO_ENABLED && sys.rainSensorEnabled) pinMode(PIN_RAIN_SENSOR, INPUT);
  if (PIN_STATUS_LED >= 0) pinMode(PIN_STATUS_LED, OUTPUT);
  if (PROTOTYPE_HBRIDGE) {
    pinMode(WALL_OPEN_PIN, INPUT_PULLUP);
    pinMode(WALL_CLOSE_PIN, INPUT_PULLUP);
    pinMode(WALL_LIGHT_PIN, INPUT_PULLUP);
    wallOpenStable = digitalRead(WALL_OPEN_PIN) == LOW;
    wallCloseStable = digitalRead(WALL_CLOSE_PIN) == LOW;
    wallLightStable = digitalRead(WALL_LIGHT_PIN) == LOW;
    wallOpenCandidate = wallOpenStable;
    wallCloseCandidate = wallCloseStable;
    wallLightCandidate = wallLightStable;
    wallCandidateSince = millis();
#if !defined(ATEA_NODEMCU32S)
    sys.ledOn = wallLightStable;
#endif
    Serial.printf("Wall controls enabled: OPEN=GPIO%d, CLOSE=GPIO%d, LIGHT=GPIO%d, active LOW\n", WALL_OPEN_PIN, WALL_CLOSE_PIN, WALL_LIGHT_PIN);
  }
  Serial.println("✓ GPIO initialised");
}

void statusBlinks(int n) {
  if (!HARDWARE_GPIO_ENABLED || PIN_STATUS_LED < 0) return;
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

