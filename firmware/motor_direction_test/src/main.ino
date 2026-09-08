#include <Arduino.h>

// Seeed XIAO ESP32-C6 pins used by the HC-160A S2 bench setup.
#define MOTOR_OPEN D8
#define MOTOR_CLOSE D9
#define MOTOR_PWM D10

constexpr uint32_t PWM_FREQ = 15000;
constexpr uint8_t PWM_RESOLUTION = 8;
constexpr uint8_t PWM_DUTY = 250; // 98% maximum accepted by HC-160A
constexpr uint8_t PWM_CHANNEL = 0;

constexpr unsigned long RUN_TIME_MS = 2000;
constexpr unsigned long STOP_TIME_MS = 2000;

void stopMotor() {
  ledcWriteChannel(PWM_CHANNEL, 0);
  digitalWrite(MOTOR_OPEN, LOW);
  digitalWrite(MOTOR_CLOSE, LOW);
}

void setup() {
  pinMode(MOTOR_OPEN, OUTPUT);
  pinMode(MOTOR_CLOSE, OUTPUT);
  ledcAttachChannel(MOTOR_PWM, PWM_FREQ, PWM_RESOLUTION, PWM_CHANNEL);
  stopMotor();
}

void loop() {
  // Open for two seconds.
  digitalWrite(MOTOR_OPEN, HIGH);
  digitalWrite(MOTOR_CLOSE, LOW);
  ledcWriteChannel(PWM_CHANNEL, PWM_DUTY);
  delay(RUN_TIME_MS);

  stopMotor();
  delay(STOP_TIME_MS);

  // Close for two seconds.
  digitalWrite(MOTOR_OPEN, LOW);
  digitalWrite(MOTOR_CLOSE, HIGH);
  ledcWriteChannel(PWM_CHANNEL, PWM_DUTY);
  delay(RUN_TIME_MS);

  stopMotor();
  delay(STOP_TIME_MS);
}
