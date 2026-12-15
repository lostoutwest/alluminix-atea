"""Run the actual output initialiser against Arduino-3 GPIO boot semantics."""
from pathlib import Path
import subprocess
import tempfile
source=(Path(__file__).parents[1]/"src/main.ino").read_text(encoding="utf-8")
start=source.index("void initMotorOutputsSafe() {")
end=source.index("\nvoid initGPIO()",start)
handler=source[start:end]
start=source.index("#if defined(ATEA_NODEMCU32S)\nconst int RELAY_EXTEND")
end=source.index("#elif defined(CONFIG_IDF_TARGET_ESP32C6)",start)
pins=source[start:].split("\n",1)[1][:end-start-len("#if defined(ATEA_NODEMCU32S)\n")]
prefix=r"""
#include <cassert>
constexpr int MAX_ZONES=4,OUTPUT=1,HIGH=1,LOW=0;
constexpr bool HARDWARE_GPIO_ENABLED=true,PROTOTYPE_HBRIDGE=true;
constexpr int PIN_HEATER_RELAY=23;
using gpio_num_t=int;
bool output[40]={},latch[40]={};
int channels[4]={-1,-1,-1,-1},duties[4]={-1,-1,-1,-1};
int gpio_set_level(int pin,int level){latch[pin]=level;return 0;}
void pinMode(int pin,int mode){
  if(pin==23)assert(latch[pin]&&"Heater OFF latch must precede output enable");
  output[pin]=mode==OUTPUT;
}
void digitalWrite(int pin,int level){
  assert(output[pin]&&"Arduino 3 rejects digitalWrite before pinMode");
  latch[pin]=level;
}
bool zoneHardwareMapped(int i){return i==0;}
constexpr int HC160_PWM_FREQ=15000,HC160_PWM_RESOLUTION=8,PWM_FREQ=1000,PWM_RESOLUTION=8;
constexpr int BTS7960_RPWM_CHANNEL=0,BTS7960_LPWM_CHANNEL=1;
constexpr int DEMO_LIGHT_PWM_CHANNEL_1=2,DEMO_LIGHT_PWM_CHANNEL_2=3;
struct Calibration{int offDuty=255;};Calibration lightPwmCalibration[2];
void ledcAttachChannel(int pin,int,int,int ch){channels[ch]=pin;}
void ledcWriteChannel(int ch,int duty){duties[ch]=duty;}
"""
tests=r"""
int main(){
  initMotorOutputsSafe();
  assert(output[23]&&latch[23]);
  assert(channels[0]==25&&channels[1]==26&&channels[2]==27&&channels[3]==14);
  assert(duties[0]==0&&duties[1]==0&&duties[2]==255&&duties[3]==255);
  assert(!latch[25]&&!latch[26]);
  for(int pin=6;pin<=11;pin++)assert(!output[pin]);
}
"""
with tempfile.TemporaryDirectory() as tmp:
    cpp=Path(tmp)/"boot.cpp";exe=Path(tmp)/"boot"
    cpp.write_text(prefix+pins+handler+tests,encoding="utf-8")
    subprocess.run(["g++","-DATEA_NODEMCU32S=1","-std=c++17","-Wall","-Wextra","-Werror",str(cpp),"-o",str(exe)],check=True)
    subprocess.run([str(exe)],check=True)
print("PASS: heater OFF before enable, motor stopped, assigned PWM pins and flash pins untouched")
