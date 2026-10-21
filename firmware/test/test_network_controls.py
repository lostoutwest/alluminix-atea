"""Exercise actual queue dispatch code without radios; ESP build/bench tests remain required."""
from pathlib import Path
import subprocess, tempfile, os, argparse
root=Path(__file__).parents[1]
source=(root/'include/atea_network.h').read_text()
body=source[source.index('// The network task'):source.index('void networkTask(')]
parser=argparse.ArgumentParser()
parser.add_argument('--arduinojson-include')
args=parser.parse_args()
includes=list(root.glob('.pio/libdeps/*/ArduinoJson/src'))
include=args.arduinojson_include or os.environ.get('ARDUINOJSON_INCLUDE') or (str(includes[0]) if includes else None)
if not include: raise SystemExit('Provide --arduinojson-include pointing to ArduinoJson/src')
if os.environ.get('ATEA_REPRODUCE_MUTABLE_JSON'):
    body=body.replace('static_cast<const char*>(item.payload)','item.payload')
prefix=r'''
#include <ArduinoJson.h>
#include <atomic>
#include <cassert>
#include <cstring>
#include <cstdint>
#include <deque>
#include <string>
#include <vector>
using byte=unsigned char;
using String=std::string;
constexpr int pdTRUE=1,MAX_ZONES=4;
struct Queue { size_t capacity,size; std::deque<std::vector<char>> data; };
using QueueHandle_t=Queue*; using TaskHandle_t=void*;
QueueHandle_t xQueueCreate(size_t n,size_t s){return new Queue{n,s,{}};}
int xQueueSend(Queue* q,const void* p,int){if(q->data.size()==q->capacity)return 0;q->data.emplace_back((char*)p,(char*)p+q->size);return 1;}
void xQueueOverwrite(Queue* q,const void* p){q->data.clear();xQueueSend(q,p,0);}
int xQueuePeek(Queue*q,void*p,int){if(q->data.empty())return 0;memcpy(p,q->data.front().data(),q->size);return 1;}
int xQueueReceive(Queue*q,void*p,int t){if(!xQueuePeek(q,p,t))return 0;q->data.pop_front();return 1;}
void xQueueReset(Queue*q){q->data.clear();}
unsigned long clockMs=100;unsigned long millis(){return clockMs;}
int wallAction=0;bool paused=false;bool otaControlPaused(){return paused;}
String TOPIC_CMD="test/cmd";std::vector<String> executed,errors;int stops=0;
void handleBleCommand(String s){StaticJsonDocument<384> doc;assert(!deserializeJson(doc,s));executed.push_back(s);}
void processMqttCommand(char*,byte*p,unsigned int n){executed.emplace_back((char*)p,n);}
void publishBleStatus(const char*,bool,const char*s){errors.push_back(s);}
void stopZone(int){++stops;}
'''
tests=r'''
void add(const char*s,bool ble=false){enqueueControl(s,strlen(s),ble);}
void drain(){for(int i=0;i<20;++i)processControlMessages();}
int main(){
 controlQueue=xQueueCreate(12,sizeof(ControlMessage));stopQueue=xQueueCreate(1,sizeof(ControlMessage));brightnessQueue=xQueueCreate(1,sizeof(ControlMessage));
 add("{\"op\":\"s\"}",true);drain();assert(executed.size()==1&&executed[0]=="{\"op\":\"s\"}");executed.clear();
 // No networking facilities are linked: dispatch works while the network task is stalled.
 add("{\"cmd\":\"louver\"}");add("{\"cmd\":\"stop\"}");drain();
 assert(stops==4&&executed.size()==1&&executed[0].find("stop")!=String::npos);
 executed.clear();
 for(int i=0;i<100;i++){auto s="{\"cmd\":\"led\",\"brightness\":"+std::to_string(i)+"}";add(s.c_str());}
 drain();assert(executed.size()==1&&executed[0].find(":99")!=String::npos);
 // Retained latest brightness preserves ordering around a scene.
 executed.clear();add("{\"cmd\":\"led\",\"brightness\":1}");add("{\"cmd\":\"scene\"}");add("{\"cmd\":\"led\",\"brightness\":2}");drain();
 assert(executed.size()==2&&executed[0].find("scene")!=String::npos&&executed[1].find(":2")!=String::npos);
 executed.clear();add("{\"cmd\":\"louver\"}");clockMs+=1001;drain();assert(executed.empty());
 wallAction=1;add("{\"cmd\":\"louver\"}");drain();assert(executed.empty());
 wallAction=0;add("{\"cmd\":\"louver\"}");localMotionBarrierAt=clockMs;drain();assert(executed.empty());
 localMotionBarrierAt=0;paused=true;add("{\"cmd\":\"scene\"}");drain();assert(executed.empty());
 add("{\"op\":\"updateCancel\"}",true);drain();assert(executed.size()==1);
 paused=false;executed.clear();add("{\"cmd\":\"led\",\"brightness\":12}");add("{\"cmd\":\"led\",\"on\":false}");drain();
 assert(executed.size()==2&&executed.back().find("false")!=String::npos);
}
'''
with tempfile.TemporaryDirectory() as tmp:
    cpp=Path(tmp)/'test.cpp';cpp.write_text(prefix+body+tests)
    binary=Path(tmp)/'test'
    subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-I',include,str(cpp),'-o',str(binary)],check=True)
    subprocess.run([str(binary)],check=True)
print('PASS: STOP priority, no stale move after stop, latest brightness, scene order, expiry, wall priority, OTA command isolation')
