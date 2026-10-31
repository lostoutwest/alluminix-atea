// Host-only regression tests: g++ -std=c++17 -Wall -Wextra -Werror
// -Ifirmware/include firmware/test/test_showcase_sequence.cpp -o /tmp/atea_showcase_test
// && /tmp/atea_showcase_test
#include <cassert>
#include <cstdint>
#include "atea_showcase_sequence.h"

int main() {
  AteaShowcaseSequence show;
  assert(!show.running());
  assert(show.tick(100) == -1);
  assert(show.start(1000, true));
  assert(show.tick(1000) == 0);
  assert(show.tick(16999) == -1); // Same scene: no re-trigger.
  assert(show.currentIndex() == 0);
  assert(show.tick(17000) == 1);
  assert(show.tick(33000) == 2);
  assert(show.tick(81000) == 5);
  assert(show.tick(97000) == 0); // Repeats after six 16s scenes.
  assert(show.currentIndex() == 0);
  show.stop();
  assert(!show.running());
  assert(show.tick(113000) == -1);
  assert(show.start(200, false));
  assert(show.tick(200) == 0);
  assert(show.tick(200 + 96000) == -1);
  assert(!show.running());
  show.start(UINT32_MAX - 1000U, true);
  assert(show.tick(UINT32_MAX - 1000U) == 0);
  assert(show.tick(15000U) == 1); // uint32_t wrap-around.
  for (uint8_t i = 0; i < AteaShowcaseSequence::kSceneCount; ++i) {
    const auto& scene = AteaShowcaseSequence::scene(i);
    assert(scene.track == i + 1);
    assert(scene.brightnessPct <= 100);
    assert(scene.roofPct <= 100);
  }
  assert(AteaShowcaseSequence::scene(4).beatPulse);
  return 0;
}
