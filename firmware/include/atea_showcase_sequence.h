#pragma once
// Deterministic, hardware-independent home-show timeline.
// There is deliberately no motor, audio or network code in this file.
#include <stdint.h>

struct AteaShowcaseScene {
  const char* id;
  uint8_t track;          // 01/001.mp3 through 01/006.mp3 on XC3748 microSD
  uint8_t brightnessPct;  // 0-100, converted to the existing 0-255 LED scale
  uint8_t roofPct;        // Only used when separately armed at build time
  bool lightsOn;
  bool beatPulse;
};

class AteaShowcaseSequence {
public:
  static constexpr uint32_t kSceneMs = 16000UL;
  static constexpr uint8_t kSceneCount = 6;

  bool start(uint32_t nowMs, bool repeat = true) {
    running_ = true;
    looping_ = repeat;
    epoch_ = nowMs;
    index_ = -1;
    return true;
  }

  void stop() { running_ = false; index_ = -1; }
  bool running() const { return running_; }
  int currentIndex() const { return index_; }

  // -1 means no change. On timeout in one-shot mode, it stops and returns -1.
  // Works when millis() wraps, as long as each tick is less than ~49 days apart.
  int tick(uint32_t nowMs) {
    if (!running_) return -1;
    uint32_t elapsed = nowMs - epoch_;
    const uint32_t cycleMs = kSceneMs * kSceneCount;
    if (elapsed >= cycleMs) {
      if (!looping_) { stop(); return -1; }
      epoch_ += (elapsed / cycleMs) * cycleMs;
      elapsed = nowMs - epoch_;
    }
    const int next = static_cast<int>(elapsed / kSceneMs);
    if (next == index_) return -1;
    index_ = next;
    return next;
  }

  static const AteaShowcaseScene& scene(uint8_t index) {
    // Caller must check index < kSceneCount.
    static const AteaShowcaseScene scenes[kSceneCount] = {
      {"morning", 1, 24, 75, true, false},
      {"day",     2,  0, 15, false, false},
      {"sunset",  3, 62, 45, true, false},
      {"dinner",  4, 38, 50, true, false},
      {"party",   5, 64, 65, true, true },
      {"rain",    6, 80,  0, true, false},
    };
    return scenes[index];
  }

private:
  bool running_ = false;
  bool looping_ = true;
  uint32_t epoch_ = 0;
  int index_ = -1;
};
