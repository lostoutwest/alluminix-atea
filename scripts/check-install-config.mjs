// Validate distribution settings without logging their values.
const env = process.env;
if (!/^\d{6}$/.test(env.VITE_INSTALLER_ACCESS_PIN || '')) {
  throw new Error('Configure a six-digit VITE_INSTALLER_ACCESS_PIN before distributing an APK.');
}
if (env.VITE_MQTT_URL?.trim()) {
  const url = new URL(env.VITE_MQTT_URL);
  if (url.protocol !== 'wss:') throw new Error('MQTT requires a secure WebSocket URL.');
  for (const name of ['VITE_MQTT_USERNAME', 'VITE_MQTT_PASSWORD', 'VITE_MQTT_TENANT_ID', 'VITE_MQTT_USER_ID', 'VITE_MQTT_DEVICE_ID']) {
    if (!env[name]?.trim()) throw new Error(`Configure ${name} for cloud-enabled distribution.`);
  }
  for (const name of ['VITE_MQTT_TENANT_ID', 'VITE_MQTT_USER_ID', 'VITE_MQTT_DEVICE_ID']) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(env[name])) throw new Error(`${name} is not a valid topic identity.`);
  }
  console.log('Installer and cloud configuration present. Values were not displayed.');
} else {
  console.log('Installer configuration present. This APK has local setup only; cloud access is unconfigured.');
}
