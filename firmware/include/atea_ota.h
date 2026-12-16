#pragma once
#include <WebServer.h>
#include <esp_ota_ops.h>
#include <esp_app_desc.h>
#include <esp_system.h>
#include <mbedtls/sha256.h>
#include <mbedtls/pk.h>
#include <mbedtls/version.h>
#include <atomic>
#include <freertos/semphr.h>

// Activated only by an installer-authenticated BLE request. No URL downloads.
static WebServer otaServer(80);
static std::atomic<bool> otaStartRequested{false};
static std::atomic<bool> otaCancelRequested{false};
static std::atomic<bool> otaSession{false};
static std::atomic<bool> otaRearmWall{false};
static bool otaReceiving = false;
static bool otaWritten = false;
static bool otaHashActive = false;
static bool otaReadyToReboot = false;
static unsigned long otaOpenedAt = 0, otaUploadAt = 0, otaRebootAt = 0;
static String otaToken, otaPassword, otaSsid, otaError;
static esp_ota_handle_t otaHandle = 0;
static const esp_partition_t* otaTarget = nullptr;
static size_t otaHeaderUsed = 0, otaBytes = 0, otaExpectedBytes = 0;
static uint8_t otaHeader[512];
static String otaExpectedSha;
static mbedtls_sha256_context otaHash;
static constexpr const char* OTA_HARDWARE = "atea-c6-nano-hbridge-v1";
static SemaphoreHandle_t otaMotorMutex = nullptr;
struct OtaMotorGuard {
  bool locked;
  OtaMotorGuard() : locked(otaMotorMutex && xSemaphoreTakeRecursive(otaMotorMutex, portMAX_DELAY) == pdTRUE) {}
  ~OtaMotorGuard() { if (locked) xSemaphoreGiveRecursive(otaMotorMutex); }
};

bool otaControlPaused() {
  return otaSession || otaStartRequested.load();
}

void otaHashStart() {
  mbedtls_sha256_init(&otaHash);
#if MBEDTLS_VERSION_MAJOR >= 3
  mbedtls_sha256_starts(&otaHash, 0);
#else
  mbedtls_sha256_starts_ret(&otaHash, 0);
#endif
  otaHashActive = true;
}
void otaHashAdd(const uint8_t* bytes, size_t length) {
#if MBEDTLS_VERSION_MAJOR >= 3
  mbedtls_sha256_update(&otaHash, bytes, length);
#else
  mbedtls_sha256_update_ret(&otaHash, bytes, length);
#endif
}
String otaHashFinish() {
  uint8_t digest[32];
#if MBEDTLS_VERSION_MAJOR >= 3
  mbedtls_sha256_finish(&otaHash, digest);
#else
  mbedtls_sha256_finish_ret(&otaHash, digest);
#endif
  mbedtls_sha256_free(&otaHash);
  otaHashActive = false;
  char hex[65];
  for (int i = 0; i < 32; ++i) snprintf(hex + i * 2, 3, "%02x", digest[i]);
  return String(hex);
}
void otaFail(const char* reason) {
  otaError = reason;
  if (otaReceiving) esp_ota_abort(otaHandle);
  otaReceiving = false;
  otaWritten = false;
  if (otaHashActive) { mbedtls_sha256_free(&otaHash); otaHashActive = false; }
}
bool otaAuthorized() {
  return otaSession && otaToken.length() == 32 &&
    otaServer.header("X-Atea-Token") == otaToken;
}
bool otaRollbackEnabled() {
#if defined(CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE) && CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE
  return true;
#else
  return false;
#endif
}
void otaStatus() {
  if (!otaAuthorized()) { otaServer.send(401, "application/json", "{\"error\":\"Update session required\"}"); return; }
  StaticJsonDocument<384> doc;
  doc["deviceId"] = DEVICE_ID;
  doc["firmware"] = FIRMWARE_VERSION;
  doc["hardware"] = OTA_HARDWARE;
  doc["rollbackEnabled"] = otaRollbackEnabled();
  doc["ready"] = !otaReceiving && !otaReadyToReboot;
  const esp_partition_t* next = esp_ota_get_next_update_partition(nullptr);
  doc["maxFirmwareBytes"] = next ? next->size : 0;
  String body; serializeJson(doc, body);
  otaServer.send(200, "application/json", body);
}

// All update UI is served by the control box, avoiding app WebView mixed-content
// restrictions. Session token stays in the browser fragment, then request headers.
static const char OTA_PAGE[] PROGMEM = R"ATEA(
<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Atea controller update</title><style>body{font:17px system-ui;background:#f7f7f5;color:#252525;max-width:480px;margin:40px auto;padding:20px}button,input{font:inherit;padding:12px;max-width:100%;box-sizing:border-box}button{margin-top:16px;display:block}progress{width:100%;margin-top:20px}label{display:block;margin:20px 0}#message{white-space:pre-wrap;line-height:1.5}</style>
<h1>Update controller</h1><p id="identity">Connecting…</p><p>The roof is stopped. Keep power on until the controller restarts.</p>
<label>Update session code<input id="code" type="password" autocomplete="off"></label><button id="connect">Connect</button>
<label>Atea firmware package<input id="file" type="file" accept=".atea"></label>
<button id="upload" disabled>Install firmware</button><progress id="progress" max="100" value="0"></progress>
<p id="message" role="status"></p><button id="cancel">Finish / cancel update mode</button>
<script>
let token=location.hash.slice(1),uploadRequest=null;history.replaceState(null,'',location.pathname);
const $=id=>document.getElementById(id);$('code').value=token;
async function connect(){token=$('code').value.trim();try{const r=await fetch('/api/status',{headers:{'X-Atea-Token':token}});const s=await r.json();if(!r.ok)throw Error(s.error);$('identity').textContent=s.deviceId+' · '+s.firmware;$('message').textContent=s.maxFirmwareBytes?'Ready. '+(s.rollbackEnabled?'Bootloader rollback configured; bench verification still required.':'Automatic rollback is not enabled in this bootloader. USB recovery may be needed for a faulty build.'):'This controller needs the initial USB installation with OTA partitions.';$('upload').disabled=!s.ready||!s.maxFirmwareBytes;}catch(e){$('message').textContent=e.message;}}
$('connect').onclick=connect;if(token)connect();
$('upload').onclick=()=>{const f=$('file').files[0];if(!f){$('message').textContent='Choose the .atea package first.';return;}if(!confirm('Stop controls and install this firmware? Keep controller power on.'))return;
const xhr=new XMLHttpRequest();uploadRequest=xhr;xhr.open('POST','/api/update');xhr.setRequestHeader('X-Atea-Token',token);xhr.timeout=300000;
xhr.upload.onprogress=e=>{if(e.lengthComputable)$('progress').value=100*e.loaded/e.total;};
xhr.onload=()=>{uploadRequest=null;let r;try{r=JSON.parse(xhr.responseText);}catch{r={error:'Unexpected controller response.'};}$('message').textContent=xhr.status===200?'Firmware verified. Controller is restarting. Reconnect to normal Wi-Fi and confirm the new version in the app.':r.error;$('upload').disabled=xhr.status===200;};
xhr.onerror=()=>{uploadRequest=null;$('message').textContent='Connection lost. Reconnect to the controller and check its firmware version before retrying.';$('upload').disabled=false;};
xhr.ontimeout=xhr.onerror;const form=new FormData();form.append('firmware',f);$('upload').disabled=true;$('message').textContent='Uploading…';xhr.send(form);};
$('cancel').onclick=async()=>{if(uploadRequest){uploadRequest.abort();uploadRequest=null;}try{const r=await fetch('/api/cancel',{method:'POST',headers:{'X-Atea-Token':token}});$('message').textContent=r.ok?'Update mode closed. Release roof buttons before using controls.':'Unable to close update mode.';}catch{$('message').textContent='Connection closed. Check the app before using controls.';}};
</script></html>
)ATEA";

// Public trust anchor is supplied at USB build time. No key means OTA fails
// closed; never generate a production signing key on the controller or in CI.
#ifndef ATEA_OTA_PUBLIC_KEY_PEM
#define ATEA_OTA_PUBLIC_KEY_PEM ""
#endif
bool otaVerifyManifest(JsonDocument& manifest) {
  const char* version = manifest["version"] | "";
  const char* digest = manifest["sha256"] | "";
  const char* signatureHex = manifest["signature"] | "";
  const size_t versionLength = strlen(version), signatureLength = strlen(signatureHex);
  if (versionLength == 0 || versionLength > 48 || strlen(digest) != 64 ||
      signatureLength < 16 || signatureLength > 144 || signatureLength % 2) return false;
  for (size_t i = 0; i < versionLength; ++i)
    if (!isalnum((unsigned char)version[i]) && version[i] != '.' && version[i] != '_' && version[i] != '-') return false;
  for (size_t i = 0; i < 64; ++i)
    if (!isxdigit((unsigned char)digest[i]) || (digest[i] >= 'A' && digest[i] <= 'F')) return false;
  uint8_t signature[72];
  for (size_t i = 0; i < signatureLength; i += 2) {
    if (!isxdigit((unsigned char)signatureHex[i]) || !isxdigit((unsigned char)signatureHex[i+1])) return false;
    char byte[] = {signatureHex[i], signatureHex[i+1], 0};
    signature[i / 2] = strtoul(byte, nullptr, 16);
  }
  char payload[224];
  const int length = snprintf(payload, sizeof(payload), "ATEAOTA2\n%s\n%s\n%u\n%s",
    OTA_HARDWARE, version, (unsigned int)otaExpectedBytes, digest);
  if (length <= 0 || (size_t)length >= sizeof(payload)) return false;
  uint8_t hash[32];
#if MBEDTLS_VERSION_MAJOR >= 3
  if (mbedtls_sha256((const uint8_t*)payload, length, hash, 0) != 0) return false;
#else
  if (mbedtls_sha256_ret((const uint8_t*)payload, length, hash, 0) != 0) return false;
#endif
  const char* publicKey = ATEA_OTA_PUBLIC_KEY_PEM;
  mbedtls_pk_context key;
  mbedtls_pk_init(&key);
  const bool valid = mbedtls_pk_parse_public_key(&key, (const uint8_t*)publicKey, strlen(publicKey) + 1) == 0 &&
    mbedtls_pk_can_do(&key, MBEDTLS_PK_ECDSA) && mbedtls_pk_get_bitlen(&key) == 256 &&
    mbedtls_pk_verify(&key, MBEDTLS_MD_SHA256, hash, sizeof(hash), signature, signatureLength / 2) == 0;
  mbedtls_pk_free(&key);
  return valid;
}

void otaUpload() {
  HTTPUpload& upload = otaServer.upload();
  if (upload.status == UPLOAD_FILE_START) {
    if (!otaAuthorized() || otaReadyToReboot) { otaError = "Unauthorized or restarting"; return; }
    otaFail("Upload incomplete");
    otaError = ""; otaHeaderUsed = 0; otaBytes = 0; otaExpectedBytes = 0;
    otaUploadAt = millis();
    return;
  }
  if (!otaAuthorized() || otaError.length() || otaReadyToReboot) return;
  if (otaCancelRequested.load()) { otaFail("Upload cancelled; previous firmware retained"); return; }
  if ((unsigned long)(millis() - otaOpenedAt) >= 600000UL) { otaFail("Update session expired; previous firmware retained"); return; }
  if ((unsigned long)(millis() - otaUploadAt) > 300000UL) { otaFail("Upload timed out; previous firmware retained"); return; }
  if (upload.status == UPLOAD_FILE_WRITE) {
    size_t offset = 0;
    if (otaHeaderUsed < sizeof(otaHeader)) {
      const size_t take = min(upload.currentSize, sizeof(otaHeader) - otaHeaderUsed);
      memcpy(otaHeader + otaHeaderUsed, upload.buf, take);
      otaHeaderUsed += take; offset += take;
      if (otaHeaderUsed < sizeof(otaHeader)) return;
      if (memcmp(otaHeader, "ATEAOTA2\n", 9) != 0) { otaFail("Select an Atea .atea package, not a factory binary"); return; }
      StaticJsonDocument<768> manifest;
      if (deserializeJson(manifest, otaHeader + 9, sizeof(otaHeader) - 9) ||
          strcmp(manifest["hardware"] | "", OTA_HARDWARE) != 0) { otaFail("Package is not for this controller hardware"); return; }
      otaExpectedBytes = manifest["size"] | 0U;
      otaExpectedSha = manifest["sha256"] | "";
      otaTarget = esp_ota_get_next_update_partition(nullptr);
      if (!otaTarget || otaExpectedBytes < 288 || otaExpectedBytes > otaTarget->size || otaExpectedSha.length() != 64) {
        otaFail("Invalid image size, checksum, or OTA partition layout"); return;
      }
      if (!otaVerifyManifest(manifest)) { otaFail("Invalid signature or OTA public key not configured"); return; }
      if (esp_ota_begin(otaTarget, otaExpectedBytes, &otaHandle) != ESP_OK) { otaFail("Cannot open inactive firmware slot"); return; }
      otaReceiving = true; otaHashStart();
    }
    const size_t bytes = upload.currentSize - offset;
    if (bytes > otaExpectedBytes - otaBytes) { otaFail("Package contains too much data"); return; }
    if (bytes && esp_ota_write(otaHandle, upload.buf + offset, bytes) != ESP_OK) { otaFail("Firmware write failed"); return; }
    if (bytes) otaHashAdd(upload.buf + offset, bytes);
    otaBytes += bytes;
  } else if (upload.status == UPLOAD_FILE_END) {
    if (!otaReceiving || otaBytes != otaExpectedBytes) { otaFail("Incomplete firmware; previous firmware retained"); return; }
    if (otaHashFinish() != otaExpectedSha) { otaFail("Checksum mismatch; previous firmware retained"); return; }
    // esp_ota_end checks ESP image structure/chip compatibility before selection.
    const esp_err_t result = esp_ota_end(otaHandle);
    otaReceiving = false;
    if (result != ESP_OK) { otaFail("ESP32 image validation failed"); return; }
    otaWritten = true;
  } else if (upload.status == UPLOAD_FILE_ABORTED) {
    otaFail("Upload interrupted; previous firmware retained");
  }
}

void initWirelessUpdate() {
  const char* keys[] = {"X-Atea-Token"};
  otaServer.collectHeaders(keys, 1);
  otaServer.on("/", HTTP_GET, [] {
    otaServer.sendHeader("Cache-Control", "no-store");
    otaServer.sendHeader("Referrer-Policy", "no-referrer");
    otaServer.send_P(200, "text/html", OTA_PAGE);
  });
  otaServer.on("/api/status", HTTP_GET, otaStatus);
  otaServer.on("/api/update", HTTP_POST, [] {
    otaServer.sendHeader("Cache-Control", "no-store");
    if (!otaAuthorized()) { otaServer.send(401, "application/json", "{\"error\":\"Update session required\"}"); return; }
    if (!otaWritten) {
      StaticJsonDocument<192> error;
      error["error"] = otaError.length() ? otaError : "No firmware received";
      String json; serializeJson(error, json); otaServer.send(400, "application/json", json); return;
    }
    if (esp_ota_set_boot_partition(otaTarget) != ESP_OK) {
      otaFail("Cannot select new firmware");
      otaServer.send(500, "application/json", "{\"error\":\"Cannot select new firmware; current firmware retained\"}");
      return;
    }
    otaServer.send(200, "application/json", "{\"ok\":true}");
    otaReadyToReboot = true; otaRebootAt = millis();
  }, otaUpload);
  otaServer.on("/api/cancel", HTTP_POST, [] {
    if (!otaAuthorized() || otaReadyToReboot) { otaServer.send(409, "application/json", "{}"); return; }
    otaServer.send(200, "application/json", "{\"ok\":true}");
    otaCancelRequested.store(true);
  });
}

String otaRandomHex(size_t bytes) {
  uint8_t random[16]; esp_fill_random(random, bytes);
  char hex[33];
  for (size_t i = 0; i < bytes; ++i) snprintf(hex + i * 2, 3, "%02x", random[i]);
  return String(hex);
}
void otaBleReply(bool ok, const char* message) {
  if (!provisioningStatus) return;
  StaticJsonDocument<512> doc;
  doc["type"] = "update"; doc["ok"] = ok; doc["message"] = message;
  doc["deviceId"] = DEVICE_ID;
  if (ok) {
    doc["ssid"] = otaSsid; doc["password"] = otaPassword;
    doc["token"] = otaToken; doc["url"] = "http://192.168.4.1/";
    doc["rollbackEnabled"] = otaRollbackEnabled();
  }
  String json; serializeJson(doc, json);
  provisioningStatus->setValue((uint8_t*)json.c_str(), json.length());
  provisioningStatus->notify();
}
void closeWirelessUpdate() {
  otaFail("Session closed");
  otaServer.stop(); WiFi.softAPdisconnect(true);
  otaSession = false; otaToken = ""; otaPassword = "";
  otaRearmWall = true;
  wallAction = 0;
  stateChanged = true;
}
bool serviceWirelessUpdate() {
  if (otaStartRequested.load()) {
    otaSession = true;
    otaStartRequested.store(false);
    {
      // Wait for an already-running BLE move command before stopping outputs.
      // It must never resume from its direction-change delay after this stop.
      OtaMotorGuard motorGuard;
      for (int i = 0; i < MAX_ZONES; ++i) stopZone(i);
    }
    sys.heaterOn = false; applyHeater();
    mqtt.disconnect(); wifiClient.stop();
    otaCancelRequested.store(false);
    otaToken = otaRandomHex(16); otaPassword = otaRandomHex(8);
    otaSsid = "ATEA-Update-" + String((uint32_t)ESP.getEfuseMac(), HEX);
    WiFi.mode(WIFI_AP_STA);
    WiFi.softAPConfig(IPAddress(192,168,4,1), IPAddress(192,168,4,1), IPAddress(255,255,255,0));
    if (!WiFi.softAP(otaSsid.c_str(), otaPassword.c_str(), 1, false, 1)) {
      closeWirelessUpdate(); otaBleReply(false, "Could not start update hotspot"); return false;
    }
    otaOpenedAt = millis(); otaWritten = false; otaReadyToReboot = false;
    otaServer.begin();
    otaBleReply(true, "Connect phone to the update hotspot, then open updater");
  }
  if (!otaSession) return false;
  otaServer.handleClient();
  if (otaReadyToReboot) {
    if ((unsigned long)(millis() - otaRebootAt) >= 1500UL) ESP.restart();
    return true;
  }
  if (otaCancelRequested.exchange(false) || (unsigned long)(millis() - otaOpenedAt) >= 600000UL) closeWirelessUpdate();
  return true; // Controls and cloud work stay paused for this loop iteration.
}

void confirmWirelessBoot() {
#if defined(CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE) && CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE
  static bool confirmed = false;
  if (confirmed || millis() < 10000UL) return;
  if (PROTOTYPE_HBRIDGE && (!prototypeMotorTimer || !otaMotorMutex)) return;
  if (esp_ota_mark_app_valid_cancel_rollback() == ESP_OK) confirmed = true;
#endif
}
