"""Exercise the real Node32 wall handler with no networking dependencies."""
from pathlib import Path
import runpy
import subprocess
import tempfile
base=runpy.run_path(str(Path(__file__).with_name("test_wall_controls.py")))
tests=r"""
void settle(unsigned long t) { checkWallControls(t); checkWallControls(t+40); }
int main() {
  // Momentary lighting: bounce is ignored, hold/release does not retrigger.
  pins[1]=true; checkWallControls(100); checkWallControls(139);
  assert(!sys.ledOn && leds==0);
  checkWallControls(140); assert(sys.ledOn && leds==1);
  checkWallControls(200); assert(sys.ledOn && leds==1);
  pins[1]=false; settle(250); assert(sys.ledOn && leds==1);
  pins[1]=true; settle(350); assert(!sys.ledOn && leds==2);
  pins[1]=false; settle(450);
  // OPEN/CLOSE are local hold-to-run inputs; conflicting inputs stop.
  pins[21]=true; settle(550); assert(moves==1 && target==160);
  pins[21]=false; settle(650); assert(stops==1 && wallAction==0);
  pins[22]=true; settle(750); assert(moves==2 && target==0);
  pins[21]=true; settle(850); assert(stops==2 && wallAction==0);
  // OTA inhibits movement and requires both direction buttons released.
  paused=true; pins[22]=false; settle(950); assert(moves==2);
  paused=false; otaRearmWall=true; settle(1050); assert(moves==2);
  pins[21]=false; settle(1150); assert(!otaRearmWall && moves==2);
  pins[21]=true; settle(1250); assert(moves==3);
}
"""
with tempfile.TemporaryDirectory() as tmp:
    cpp=Path(tmp)/"node32_wall.cpp"; exe=Path(tmp)/"node32_wall"
    cpp.write_text(base["prefix"]+base["handler"]+tests,encoding="utf-8")
    subprocess.run(["g++","-DATEA_NODEMCU32S=1","-std=c++17","-Wall","-Wextra","-Werror",str(cpp),"-o",str(exe)],check=True)
    subprocess.run([str(exe)],check=True)
print("PASS: Node32 momentary lights, local motion, release/conflict stop and OTA inhibition")
