"""Exercise production wind counter critical sections and millis deadline condition."""
from pathlib import Path
import re
import subprocess
import tempfile
source=(Path(__file__).parents[1]/'src/main.ino').read_text()
a=source.index('void IRAM_ATTR windISR() {')
isr=source[a:source.index('\nvoid prototypeMotorTimerCallback(TimerHandle_t) {',a)]
a=source.index('    portENTER_CRITICAL(&windMux);')
drain=source[a:source.index('    sensors.windSpeedKmh',a)]
condition=re.search(r'if \((pendingProvisioningRestart != 0.*?)\) \{',source)[1]
prefix=r'''
#include <cassert>
#include <cstdint>
#include <mutex>
#include <thread>
#define IRAM_ATTR
std::mutex windMux;
#define portENTER_CRITICAL_ISR(m) (m)->lock()
#define portEXIT_CRITICAL_ISR(m) (m)->unlock()
#define portENTER_CRITICAL(m) (m)->lock()
#define portEXIT_CRITICAL(m) (m)->unlock()
struct {volatile unsigned long windPulses=0;}sensors;
'''
code=prefix+isr+'\nunsigned long drain(){'+drain+'return pulses;}\nbool due(uint32_t now,uint32_t pendingProvisioningRestart){return '+condition+';}'+r'''
int main(){
 unsigned long total=0;
 auto pulse=[](){for(int i=0;i<10000;++i)windISR();};
 std::thread first(pulse),second(pulse);
 for(int i=0;i<1000;++i)total+=drain();
 first.join();second.join();total+=drain();assert(total==20000);
 assert(!due(0xfffffff0U,10));assert(!due(9,10));assert(due(10,10));assert(due(11,10));
 assert(!due(0xffffff00U,0xfffffff0U));assert(due(5,0xfffffff0U));assert(!due(20,0));
}
'''
with tempfile.TemporaryDirectory() as tmp:
 cpp=Path(tmp)/'timing.cpp';binary=Path(tmp)/'timing';cpp.write_text(code)
 subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Werror','-pthread',str(cpp),'-o',str(binary)],check=True)
 subprocess.run([str(binary)],check=True)
print('PASS: concurrent wind capture/reset loses no pulses; provisioning restart spans millis rollover')
