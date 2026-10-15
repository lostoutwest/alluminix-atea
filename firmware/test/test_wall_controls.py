"""Run the real wall-control handler with hardware stubs (requires g++)."""
from pathlib import Path
import subprocess
import tempfile

source = (Path(__file__).parents[1] / "src/main.ino").read_text()
start = source.index("void checkWallControls(unsigned long now) {")
end = source.index("\nvoid enterServiceMode()", start)
handler = source[start:end]
prefix = r"""
#include <cassert>
#include <cstdint>
constexpr bool PROTOTYPE_HBRIDGE=true;
constexpr int WALL_OPEN_PIN=21, WALL_CLOSE_PIN=22, WALL_LIGHT_PIN=1;
constexpr int LOW=0, WALL_DEBOUNCE_MS=40;
bool pins[23]={};
int digitalRead(int pin) { return pins[pin] ? LOW : 1; }
struct { template<class... T> void printf(const char*, T...) {} void println(const char*) {} } Serial;
bool wallOpenStable=false, wallCloseStable=false, wallLightStable=false;
bool wallOpenCandidate=false, wallCloseCandidate=false, wallLightCandidate=false;
unsigned long wallCandidateSince=0;
int8_t wallAction=0;
bool stateChanged=false;
bool otaRearmWall=false, paused=false;
bool otaControlPaused() { return paused; }
struct { bool ledOn=false; } sys;
struct Zone { float openLimit=160, closeLimit=0; } zones[1];
int stops=0, moves=0, leds=0; float target=0;
void applyLED(int) { ++leds; }
void stopZone(int) { ++stops; }
void moveZoneTo(int, float angle) { ++moves; target=angle; }
"""
tests = r"""
void settle(unsigned long t) { checkWallControls(t); checkWallControls(t+40); }
int main() {
  // No Wi-Fi or MQTT facilities exist in this test: wall handler is local.
  pins[1]=true; checkWallControls(100); checkWallControls(139);
  assert(!sys.ledOn && !stateChanged);
  checkWallControls(140);
  assert(sys.ledOn && stateChanged && leds==1 && moves==0);
  stateChanged=false;
  pins[21]=true; settle(200);
  assert(moves==1 && target==160 && wallAction==1);
  checkWallControls(300); assert(moves==1);
  pins[1]=false; settle(400);
  assert(!sys.ledOn && stateChanged && moves==1 && stops==0);
  pins[21]=false; settle(500);
  assert(stops==1 && wallAction==0);
  pins[22]=true; settle(600);
  assert(moves==2 && target==0 && wallAction==-1);
  pins[21]=true; settle(700);
  assert(stops==2 && wallAction==0);
  pins[21]=false; pins[22]=false; settle(800);
  stateChanged=false;
  pins[1]=true; settle(900);
  assert(stateChanged && sys.ledOn && leds==3);
  paused=true; pins[21]=true; settle(1000); assert(moves==2);
  paused=false; otaRearmWall=true; settle(1100); assert(moves==2);
  pins[21]=false; settle(1200); assert(!otaRearmWall && moves==2);
  pins[21]=true; settle(1300); assert(moves==3);
}
"""
with tempfile.TemporaryDirectory() as tmp:
    cpp = Path(tmp) / "wall.cpp"
    binary = Path(tmp) / "wall"
    cpp.write_text(prefix + handler + tests)
    subprocess.run(["g++", "-std=c++17", "-Wall", "-Wextra", "-Werror", str(cpp), "-o", str(binary)], check=True)
    subprocess.run([str(binary)], check=True)
print("PASS: debounce, lights state, hold/release, conflict, direction, lights during motion")
