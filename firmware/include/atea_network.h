#pragma once
#include <atomic>
#include <esp_system.h>
#include <freertos/queue.h>
#include <freertos/task.h>

// The network task is the sole owner of PubSubClient and its TLS socket.
struct NetworkSnapshot { char payload[3072]; };
struct ControlMessage { char payload[512]; unsigned long received; uint32_t sequence; bool ble; };
static QueueHandle_t networkStateQueue=nullptr, networkSensorQueue=nullptr;
static QueueHandle_t controlQueue=nullptr, stopQueue=nullptr, brightnessQueue=nullptr;
static std::atomic<uint32_t> commandSequence{0};
static unsigned long localMotionBarrierAt=0;
static std::atomic<bool> cloudOnline{false}, networkPaused{true}, networkDisconnect{false};
static std::atomic<bool> networkRefresh{false};
static TaskHandle_t networkTaskHandle=nullptr;
static bool persistenceDirty=false;
static unsigned long persistenceChangedAt=0;

void markPersistenceDirty() { persistenceDirty=true; persistenceChangedAt=millis(); }
void processMqttCommand(char*, byte*, unsigned int);
void connectMQTT();
void publishState();
bool otaControlPaused();

void enqueueControl(const char* raw, size_t length, bool ble) {
  if (!controlQueue || !stopQueue || length==0 || length>=sizeof(ControlMessage::payload)) return;
  StaticJsonDocument<512> doc;
  if(deserializeJson(doc,raw,length)) return;
  ControlMessage item{};
  memcpy(item.payload,raw,length); item.received=millis(); item.sequence=commandSequence.fetch_add(1); item.ble=ble;
  // STOP has its own mailbox, never waits behind lighting or setup traffic.
  if(strcmp(doc["cmd"] | "", "stop")==0) {
    xQueueOverwrite(stopQueue,&item);
  } else if(!ble && strcmp(doc["cmd"] | "", "led")==0 && doc.containsKey("brightness") &&
            !doc.containsKey("on") && !doc.containsKey("r") && !doc.containsKey("g") && !doc.containsKey("b")) {
    xQueueOverwrite(brightnessQueue,&item);
  } else if(xQueueSend(controlQueue,&item,0)!=pdTRUE && ble) {
    publishBleStatus("error",false,"Controller busy; retry command");
  }
}
void onMqttMessage(char*, byte* payload, unsigned int length) {
  enqueueControl(reinterpret_cast<const char*>(payload),length,false);
}
void processControlMessages() {
  ControlMessage item;
  if(xQueueReceive(stopQueue,&item,0)==pdTRUE) {
    // A stop is a barrier: never execute a queued move after it.
    xQueueReset(controlQueue); xQueueReset(brightnessQueue);
    for(int i=0;i<MAX_ZONES;++i) stopZone(i);
    if(item.ble) handleBleCommand(String(item.payload));
    else processMqttCommand(const_cast<char*>(TOPIC_CMD.c_str()),reinterpret_cast<byte*>(item.payload),strlen(item.payload));
    return;
  }
  ControlMessage queued, brightness;
  const bool hasQueued=xQueuePeek(controlQueue,&queued,0)==pdTRUE;
  const bool hasBrightness=xQueuePeek(brightnessQueue,&brightness,0)==pdTRUE;
  QueueHandle_t next=(hasBrightness && (!hasQueued || (int32_t)(brightness.sequence-queued.sequence)<0)) ? brightnessQueue : controlQueue;
  if(xQueueReceive(next,&item,0)==pdTRUE) {
    if(otaControlPaused()) {
      // Authenticated OTA cancellation/status must still be processed over BLE.
      if(item.ble) handleBleCommand(String(item.payload));
      return;
    }
    if(millis()-item.received>1000UL) {
      if(item.ble) publishBleStatus("error",false,"Command expired; retry");
      return;
    }
    StaticJsonDocument<512> motionDoc;
    if(!deserializeJson(motionDoc,static_cast<const char*>(item.payload))) {
      const char* cmd=motionDoc["cmd"] | "";
      const bool motion=strcmp(cmd,"louver")==0 || strcmp(cmd,"scene")==0;
      if(motion && (wallAction!=0 || (localMotionBarrierAt && (int32_t)(item.received-localMotionBarrierAt)<=0))) return;
    }
    if(item.ble) handleBleCommand(String(item.payload));
    else processMqttCommand(const_cast<char*>(TOPIC_CMD.c_str()),reinterpret_cast<byte*>(item.payload),strlen(item.payload));
  }
}
void networkTask(void*) {
  unsigned long nextAttempt=0;
  unsigned long retryMs=1000;
  bool wifiWasUp=false;
  NetworkSnapshot snapshot;
  for(;;) {
    if(otaControlPaused() || networkDisconnect.exchange(false)) {
      mqtt.disconnect(); wifiClient.stop(); cloudOnline=false; networkPaused=true;
      while(otaControlPaused()) vTaskDelay(pdMS_TO_TICKS(20));
      networkPaused=false; nextAttempt=0;
    }
    maintainWiFi(millis());
    const bool wifiUp=WiFi.status()==WL_CONNECTED;
    if(wifiUp && !wifiWasUp) { nextAttempt=0; retryMs=1000; }
    wifiWasUp=wifiUp;
    if(!wifiUp) {
      cloudOnline=false;
      if(mqtt.connected()) { mqtt.disconnect(); wifiClient.stop(); }
    } else {
      if(!mqtt.connected() && (nextAttempt==0 || (int32_t)(millis()-nextAttempt)>=0)) {
        connectMQTT();
        if(mqtt.connected()) { retryMs=1000; networkRefresh=true; }
        else { nextAttempt=millis()+retryMs+(esp_random()%251); retryMs=min(retryMs*2,60000UL); }
      }
      if(mqtt.connected() && !otaControlPaused()) {
        mqtt.loop(); cloudOnline=mqtt.connected();
        if(xQueueReceive(networkStateQueue,&snapshot,0)==pdTRUE)
          mqtt.publish(TOPIC_STATE.c_str(),snapshot.payload,true);
        if(xQueueReceive(networkSensorQueue,&snapshot,0)==pdTRUE)
          mqtt.publish(TOPIC_SENSOR.c_str(),snapshot.payload,false);
      } else cloudOnline=false;
    }
    vTaskDelay(pdMS_TO_TICKS(10));
  }
}
bool initNetworkWorker() {
  networkStateQueue=xQueueCreate(1,sizeof(NetworkSnapshot));
  networkSensorQueue=xQueueCreate(1,sizeof(NetworkSnapshot));
  controlQueue=xQueueCreate(12,sizeof(ControlMessage));
  stopQueue=xQueueCreate(1,sizeof(ControlMessage));
  brightnessQueue=xQueueCreate(1,sizeof(ControlMessage));
  if(!networkStateQueue||!networkSensorQueue||!controlQueue||!stopQueue||!brightnessQueue) return false;
  networkPaused=false;
  const bool started=xTaskCreate(networkTask,"ateaNetwork",12288,nullptr,1,&networkTaskHandle)==pdPASS;
  if(!started) networkPaused=true;
  return started;
}
