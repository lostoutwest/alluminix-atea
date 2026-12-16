"""Execute production motor functions with mocked pins/clock, for C6 and S3.
No radio, real PWM, ADC or physical actuator is exercised by this test.
"""
from pathlib import Path
import subprocess
import tempfile

root=Path(__file__).parents[1]
source=(root/'src/main.ino').read_text()
movement=source[source.index('void moveZoneTo(int idx, float targetDeg) {'):source.index('\nfloat readFeedbackDeg(int idx) {')]
timer=source[source.index('void prototypeMotorTimerCallback(TimerHandle_t) {'):source.index('\nvoid initMotorOutputsSafe()',source.index('void prototypeMotorTimerCallback(TimerHandle_t) {'))]
prefix=r'''
#include <algorithm>
#include <atomic>
#include <cassert>
#include <cmath>
#include <cstdint>
using std::min;using std::max;using std::abs;
#define MAX_ZONES 4
constexpr bool PROTOTYPE_HBRIDGE=BENCH, MOTOR_FEEDBACK_ENABLED=!BENCH, HARDWARE_GPIO_ENABLED=true;
constexpr int BTS7960_RPWM_CHANNEL=0,BTS7960_LPWM_CHANNEL=1,HC160_PWM_MAX=255;
constexpr unsigned long PROTOTYPE_JOG_MS=1500,ACTUATOR_RUNTIME_MS=30000;
constexpr int HIGH=1,LOW=0;
int RELAY_EXTEND[]={10,12,14,16},RELAY_RETRACT[]={11,13,15,17};
int outputs[32]={};unsigned long clockNow=100;
unsigned long millis(){return clockNow;}
void delay(unsigned long ms){clockNow+=ms;}
int timerCommands=0;
using TimerHandle_t=void*;
TimerHandle_t prototypeMotorTimer=(void*)1,feedbackMotorTimer=(void*)1;
std::atomic<bool> motorStopRequested[MAX_ZONES]{};
constexpr int pdPASS=1;
int prototypeTimerZone=-1;
unsigned long travelCalibrationStart[MAX_ZONES]={};
bool travelCalibrationPending[MAX_ZONES]={};
bool stateChanged=false,otaRearmWall=false,paused=false;
bool otaControlPaused(){return paused;}
struct OtaMotorGuard{bool locked=true;};
struct {template<class...T>void printf(const char*,T...){}void println(const char*){}}Serial;
template<class T>T constrain(T value,T low,T high){return min(high,max(low,value));}
void ledcWriteChannel(int channel,int duty){outputs[channel]=duty;}
void digitalWrite(int pin,int value){outputs[pin]=value;}
#define pdMS_TO_TICKS(ms) (ms)
int xTimerChangePeriod(TimerHandle_t,unsigned long,int){timerCommands++;return 1;}
int xTimerStart(TimerHandle_t,int){return 1;}
struct Zone{bool enabled=true,moving=false,isOpen=false;float angleDeg=0,targetAngle=0,openLimit=160,closeLimit=0;int direction=0;unsigned long moveStart=0,prototypeRunMs=0,timedTravelMs=30000;}zones[MAX_ZONES];
float feedback=0;
float readFeedbackDeg(int){return feedback;}
bool zoneHardwareMapped(int idx){return idx>=0&&idx<MAX_ZONES&&(!BENCH||idx==0);}
bool zoneControlEnabled(int idx){return zoneHardwareMapped(idx)&&zones[idx].enabled;}
void stopZone(int);
'''
tests=r'''
int main(){
 moveZoneTo(0,160);
 assert(zones[0].moving&&zones[0].angleDeg==0&&zones[0].targetAngle==160);
 const unsigned long started=zones[0].moveStart;
 clockNow+=100;moveZoneTo(0,160);
 assert(zones[0].moveStart==started); // duplicate cannot restart travel timeout
 if(BENCH){
  assert(outputs[0]==255&&outputs[1]==0);
  clockNow=started+15000;stopZone(0);
  assert(abs(zones[0].angleDeg-80)<.01f&&!zones[0].moving&&outputs[0]==0);
  moveZoneTo(0,0);assert(outputs[0]==0&&outputs[1]==255);
  // An old timer event must not stop the newly reversed motion early.
  prototypeMotorTimerCallback(nullptr);assert(outputs[1]==255);
  clockNow=zones[0].moveStart+zones[0].prototypeRunMs;
  prototypeMotorTimerCallback(nullptr);
  assert(outputs[0]==0&&outputs[1]==0&&zones[0].moving);
  monitorZones();assert(!zones[0].moving&&abs(zones[0].angleDeg)<.01f);
 }else{
  feedback=60;stopZone(0);assert(zones[0].angleDeg==60&&!zones[0].moving);
  moveZoneTo(0,160);feedback=161;feedbackMotorTimerCallback(nullptr);
  assert(outputs[10]==0&&outputs[11]==0&&zones[0].moving);
  monitorZones();
  assert(!zones[0].moving&&zones[0].angleDeg==161&&outputs[10]==0&&outputs[11]==0);
 }
 zones[0].enabled=true;feedback=0;moveZoneTo(0,160);zones[0].enabled=false;
 stopZone(0);assert(!zones[0].moving); // disabling must never prevent a safety stop
 zones[0].enabled=true;paused=true;moveZoneTo(0,160);assert(!zones[0].moving);
 stopZone(-1);stopZone(MAX_ZONES);
}
'''
with tempfile.TemporaryDirectory() as tmp:
 cpp=Path(tmp)/'motor.cpp';cpp.write_text(prefix+movement+timer+tests)
 for bench in (0,1):
  binary=Path(tmp)/f'motor{bench}'
  subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Werror',f'-DBENCH={bench}',str(cpp),'-o',str(binary)],check=True)
  subprocess.run([str(binary)],check=True)
print('PASS: C6/S3 duplicate moves, mid-travel stop, reverse, stale cutoff, target overshoot, disabled-zone stop, OTA pause')
