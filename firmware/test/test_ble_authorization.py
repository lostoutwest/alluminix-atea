"""Run actual BLE command handler with ArduinoJson and fake hardware/NVS.
Requires PlatformIO libraries installed by the firmware build.
"""
from pathlib import Path
import subprocess
import tempfile

root=Path(__file__).parents[1]
source=(root/'src/main.ino').read_text()
a=source.index('bool validTopicSegment(const char* value) {')
b=source.index('// ═',source.index('void handleBleCommand(const String& message) {',a))
handler=source[a:b]
include=root/'.pio/libdeps/esp32c6_nano_hbridge/ArduinoJson/src'
if not (include/'ArduinoJson.h').exists():
    raise SystemExit('Build esp32c6_nano_hbridge first to install ArduinoJson')
prefix=r'''
#include <ArduinoJson.h>
#include <algorithm>
#include <atomic>
#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <string>
using String=std::string;using std::abs;
constexpr int MAX_ZONES=4,DEMO_LIGHT_PWM_MAX=255,WL_CONNECTED=1;
constexpr unsigned long ACTUATOR_RUNTIME_MS=30000,PROTOTYPE_JOG_MS=1500;
constexpr bool PROTOTYPE_HBRIDGE=true,HARDWARE_GPIO_ENABLED=true;
const char* INSTALLER_ACCESS_PIN="123456";
bool bleProvisioningActive=true,deviceCommissioned=false,paused=false,online=true,stateChanged=false;
std::atomic<bool>otaStartRequested{false},otaCancelRequested{false};
unsigned long pendingProvisioningRestart=0;
unsigned long travelCalibrationStart[MAX_ZONES]={};bool travelCalibrationPending[MAX_ZONES]={};
int mutations=0,moves=0,stops=0,replies=0;bool lastOk=false;String lastType,lastMessage;
unsigned long millis(){return 100;}
bool otaControlPaused(){return paused;}
struct {int status(){return online?WL_CONNECTED:0;}}WiFi;
struct {bool connected(){return online;}}mqtt;
struct {template<class...T>void printf(const char*,T...){}}Serial;
template<class T>T constrain(T value,T low,T high){return std::min(high,std::max(low,value));}
struct Zone{bool enabled=true;float angleDeg=0,openLimit=160,closeLimit=0;unsigned long timedTravelMs=30000;}zones[MAX_ZONES];
struct {bool windSensorEnabled=false,rainSensorEnabled=false,heaterInstalled=false,warmWhiteInstalled=false,rgbLightingInstalled=false,lightingInstalled=false,ledOn=false;float windThreshold=40,windReliefAngle=70;int brightness=0,ledR=0,ledG=0,ledB=0;}sys;
struct {uint8_t offDuty=0,fullDuty=255;}lightPwmCalibration[2];
struct {void begin(const char*,bool){}void end(){}template<class T>void putString(const char*,T){++mutations;}void putBool(const char*,bool){++mutations;}}prefs;
bool zoneControlEnabled(int idx){return idx>=0&&idx<MAX_ZONES&&zones[idx].enabled;}
void publishBleStatus(const char* type,bool ok,const char* message){++replies;lastOk=ok;lastType=type;lastMessage=message;}
void moveZoneTo(int,float){++moves;}
void stopZone(int){++stops;}
void applyLED(int){++mutations;}
void saveState(){++mutations;}
void stopBleProvisioning(){bleProvisioningActive=false;}
'''
tests=r'''
int main(){
 for(const char* op:{"blocks","b","wifi","w","test","t","handoff","h","update","updateCancel","unknown"}){
  for(const char* pin:{"","000000","12345","1234567"}){
   const String json=String("{\"op\":\"")+op+"\",\"pin\":\""+pin+"\",\"cmd\":\"louver\",\"zone\":1}";
   handleBleCommand(json);assert(!lastOk&&lastType=="error");
   assert(mutations==0&&moves==0&&stops==0&&!otaStartRequested&&!otaCancelRequested);
  }
 }
 handleBleCommand("{\"op\":\"s\"}");assert(lastOk&&lastType=="status");
 handleBleCommand("{\"op\":\"t\",\"pin\":\"123456\",\"cmd\":\"louver\",\"zone\":2,\"open\":true}");assert(lastOk&&moves==1);
 handleBleCommand("{\"op\":\"b\",\"pin\":\"123456\",\"z\":2}");assert(lastOk&&mutations==1&&stops==4&&!zones[0].enabled&&zones[1].enabled);
 handleBleCommand("{\"op\":\"w\",\"pin\":\"123456\",\"s\":\"wifi\",\"t\":\"+/bad\",\"u\":\"u\",\"d\":\"d\"}");assert(!lastOk&&mutations==1);
 handleBleCommand("{\"op\":\"w\",\"pin\":\"123456\",\"s\":\"wifi\"}");assert(!lastOk&&mutations==1); // no static identity defaults
 handleBleCommand("{\"op\":\"update\",\"pin\":\"123456\"}");assert(otaStartRequested);
 handleBleCommand("{\"op\":\"updateCancel\",\"pin\":\"123456\"}");assert(otaCancelRequested);
 handleBleCommand("{\"op\":\"h\",\"pin\":\"123456\"}");assert(lastOk&&deviceCommissioned&&!bleProvisioningActive);
 const int before=mutations;
 handleBleCommand("{\"op\":\"b\",\"pin\":\"123456\",\"z\":15}");assert(mutations==before); // old connection cannot mutate after handoff
}
'''
with tempfile.TemporaryDirectory() as tmp:
 cpp=Path(tmp)/'ble.cpp';binary=Path(tmp)/'ble';cpp.write_text(prefix+handler+tests)
 subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Werror','-I',str(include),str(cpp),'-o',str(binary)],check=True)
 subprocess.run([str(binary)],check=True)
print('PASS: all mutation aliases require PIN, status stays readable, physical zone routing, topic validation, handoff lock')
