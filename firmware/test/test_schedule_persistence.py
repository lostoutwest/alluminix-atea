"""Execute the real schedule handler against ArduinoJson with counted NVS writes."""
from pathlib import Path
import subprocess
import tempfile
root=Path(__file__).parents[1]
source=(root/'src/main.ino').read_text()
struct=source[source.index('struct ScheduleEntry {'):source.index('\nstruct LegacyScheduleEntry')]
a=source.index('void handleScheduleCommand(JsonDocument& doc) {')
handler=source[a:source.index('\nvoid runSchedules() {',a)]
prefix=r'''
#include <ArduinoJson.h>
#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
using std::isfinite;
constexpr int MAX_SCHEDULES=8;
int writes=0;bool stateChanged=false;
void saveSchedules(){++writes;}
struct{template<class...T>void printf(const char*,T...){}void println(const char*){}}Serial;
'''
tests=r'''
void run(const char* payload){StaticJsonDocument<1024>doc;assert(!deserializeJson(doc,payload));handleScheduleCommand(doc);}
int main(){
 run("{\"id\":1,\"action\":\"clear\"}");assert(writes==0);
 const char* set="{\"id\":1,\"action\":\"set\",\"on\":true,\"hour\":7,\"minute\":0,\"daysMask\":127,\"sceneId\":\"sunrise\"}";
 run(set);assert(writes==1);
 schedules[0].lastRunKey=123;
 run(set);assert(writes==1&&schedules[0].lastRunKey==123);
 const char* customized="{\"id\":1,\"action\":\"set\",\"on\":true,\"hour\":7,\"minute\":0,\"daysMask\":127,\"sceneId\":\"sunrise\",\"angle\":70,\"lightsOn\":true,\"brightness\":120,\"heaterOn\":false,\"heaterTarget\":22,\"weather\":true}";
 run(customized);assert(writes==2&&schedules[0].angle==70);
 run(customized);assert(writes==2);
 run("{\"id\":1,\"action\":\"set\",\"hour\":25,\"minute\":0,\"daysMask\":127,\"sceneId\":\"sunrise\"}");assert(writes==2&&schedules[0].angle==70);
 run("{\"id\":1,\"action\":\"clear\"}");assert(writes==3);
 run("{\"id\":1,\"action\":\"clear\"}");assert(writes==3);
}
'''
with tempfile.TemporaryDirectory() as tmp:
 cpp=Path(tmp)/'schedule.cpp';binary=Path(tmp)/'schedule'
 cpp.write_text(prefix+struct+'\nScheduleEntry schedules[MAX_SCHEDULES];\n'+handler+tests)
 subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Werror','-I',str(root/'.pio/libdeps/esp32c6_nano_hbridge/ArduinoJson/src'),str(cpp),'-o',str(binary)],check=True)
 subprocess.run([str(binary)],check=True)
print('PASS: duplicate schedule SET/CLEAR writes skipped, last execution preserved, invalid edit rejected')
