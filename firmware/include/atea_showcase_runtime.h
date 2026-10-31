#pragma once
// Included at the end of firmware/src/main.ino. Never include in more than one TU.
#include "atea_showcase_sequence.h"

#ifndef ATEA_SHOWCASE_ENABLED
#define ATEA_SHOWCASE_ENABLED 0
#endif
#ifndef ATEA_SHOWCASE_AUTO_START
#define ATEA_SHOWCASE_AUTO_START 0
#endif
#ifndef ATEA_SHOWCASE_ALLOW_MOTOR
#define ATEA_SHOWCASE_ALLOW_MOTOR 0
#endif
#ifndef ATEA_SHOWCASE_UART_TX_GPIO
#define ATEA_SHOWCASE_UART_TX_GPIO -1
#endif
#ifndef ATEA_SHOWCASE_UART_RX_GPIO
#define ATEA_SHOWCASE_UART_RX_GPIO -1
#endif

#if ATEA_SHOWCASE_ENABLED
#if !defined(CONFIG_IDF_TARGET_ESP32C6)
#error "Standalone MP3 showroom currently supports only ESP32-C6."
#endif
static_assert(ATEA_SHOWCASE_UART_TX_GPIO >= 0 && ATEA_SHOWCASE_UART_RX_GPIO >= 0,
              "Set verified GPIOs for MP3 TX/RX.");
static_assert(ATEA_SHOWCASE_UART_TX_GPIO != ATEA_SHOWCASE_UART_RX_GPIO,
              "MP3 TX and RX must differ.");
// GPIO4/5/8/9/15 are strap, GPIO12/13 USB, the others motor/LED/wall.
#define SHOWCASE_PIN_OK(n) ((n)!=1 && (n)!=4 && (n)!=5 && (n)!=6 && (n)!=7 && \
(n)!=8 && (n)!=9 && (n)!=12 && (n)!=13 && (n)!=15 && (n)!=19 && (n)!=20 && \
(n)!=21 && (n)!=22)
static_assert(SHOWCASE_PIN_OK(ATEA_SHOWCASE_UART_TX_GPIO) &&
              SHOWCASE_PIN_OK(ATEA_SHOWCASE_UART_RX_GPIO),
              "MP3 UART pin overlaps existing control, strap or USB.");
#undef SHOWCASE_PIN_OK

static AteaShowcaseSequence standaloneShowcase;
static HardwareSerial showcaseAudioUart(1);
static bool showcaseAudioReady = false;
static bool showcaseAutostartPending = ATEA_SHOWCASE_AUTO_START == 1;
static bool showcaseSavedLedOn = false;
static uint8_t showcaseSavedBrightness = 0;

bool showcaseRunning() { return standaloneShowcase.running(); }
void showcaseCancelAutostart() { showcaseAutostartPending = false; }

// XC3748/YX5300: 9600 baud, 8-byte UART command, feedback disabled.
static void showcaseAudioCommand(uint8_t command, uint16_t data) {
  if (!showcaseAudioReady) return;
  const uint8_t packet[8] = {
    0x7E, 0xFF, 0x06, command, 0x00,
    static_cast<uint8_t>(data >> 8),
    static_cast<uint8_t>(data & 0xFF), 0xEF
  };
  showcaseAudioUart.write(packet, sizeof(packet));
}

void showcaseInit() {
  showcaseAudioUart.begin(9600, SERIAL_8N1,
                          ATEA_SHOWCASE_UART_RX_GPIO,
                          ATEA_SHOWCASE_UART_TX_GPIO);
  showcaseAudioReady = true; // UART opened, NOT a verified SD/audio connection.
  showcaseAudioCommand(0x09, 0x0002); // Select SD device.
  showcaseAudioCommand(0x06, 22);     // Module volume range 0-30.
  Serial.printf("XC3748 UART TX=GPIO%d RX=GPIO%d; SD/audio still need physical verification\n",
                ATEA_SHOWCASE_UART_TX_GPIO, ATEA_SHOWCASE_UART_RX_GPIO);
}

void showcaseStop(bool restoreLights, bool stopMotor) {
  showcaseAutostartPending = false;
  if (!standaloneShowcase.running()) return;
  standaloneShowcase.stop();
  showcaseAudioCommand(0x16, 0); // Stop audio.
#if ATEA_SHOWCASE_ALLOW_MOTOR
  if (stopMotor && PROTOTYPE_HBRIDGE && zones[0].moving) stopZone(0);
#else
  (void)stopMotor;
#endif
  if (restoreLights) {
    sys.ledOn = showcaseSavedLedOn;
    sys.brightness = showcaseSavedBrightness;
    applyLED(-1);
  }
  stateChanged = true;
  Serial.println("Standalone showcase STOP");
}

void showcaseStart() {
  showcaseAutostartPending = false;
  if (otaControlPaused() || !showcaseAudioReady) return;
  if (standaloneShowcase.running()) showcaseStop(true, true);
  showcaseSavedLedOn = sys.ledOn;
  showcaseSavedBrightness = sys.brightness;
  standaloneShowcase.start(millis(), true);
  Serial.println("Standalone showcase START: 6 x 16 seconds, repeat");
}

void showcaseTick(uint32_t now) {
  if (otaControlPaused()) {
    if (showcaseRunning()) showcaseStop(true, true);
    return;
  }
  // Dedicated showroom build auto-starts without Wi-Fi, computer or tablet.
  // Any earlier manual input cancels this one-time start.
  if (showcaseAutostartPending && now >= 7000UL) showcaseStart();
  if (!showcaseRunning()) return;
  const int changed = standaloneShowcase.tick(now);
  if (changed < 0) return;
  const AteaShowcaseScene& scene = AteaShowcaseSequence::scene(static_cast<uint8_t>(changed));
  snprintf(sys.activeScene, sizeof(sys.activeScene), "%s", scene.id);
  sys.ledOn = scene.lightsOn;
  sys.brightness = static_cast<uint8_t>(scene.brightnessPct * 255U / 100U);
  applyLED(-1);
  // Folder 01: track 001 through 006, on FAT32 microSD.
  showcaseAudioCommand(0x0F, static_cast<uint16_t>(0x0100U | scene.track));
#if ATEA_SHOWCASE_ALLOW_MOTOR
  // UNSAFE until installation-specific endpoints, manual override and
  // independently reachable emergency stop are commissioned and observed.
  if (PROTOTYPE_HBRIDGE && zoneControlEnabled(0)) {
    const float target = zones[0].closeLimit +
      (zones[0].openLimit - zones[0].closeLimit) * (scene.roofPct / 100.0f);
    moveZoneTo(0, target);
  }
#endif
  stateChanged = true;
  Serial.printf("Showcase %d/%d: %s, SD track %d, light %d%%\n",
                changed+1, AteaShowcaseSequence::kSceneCount,
                scene.id, scene.track, scene.brightnessPct);
}
#endif
