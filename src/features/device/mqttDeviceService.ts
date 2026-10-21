import type { MqttClient } from "mqtt";
import type {
  DeviceCommand,
  DeviceState,
  DeviceStateListener,
} from "./device.types";

type MqttEnvironment = {
  url?: string;
  username?: string;
  password?: string;
  tenantId: string;
  userId: string;
  deviceId: string;
};

const readEnvironment = (): MqttEnvironment => ({
  url: import.meta.env.VITE_MQTT_URL?.trim(),
  username: import.meta.env.VITE_MQTT_USERNAME?.trim(),
  password: import.meta.env.VITE_MQTT_PASSWORD,
  tenantId: import.meta.env.VITE_MQTT_TENANT_ID?.trim() || "t1",
  userId: import.meta.env.VITE_MQTT_USER_ID?.trim() || "u1",
  deviceId: import.meta.env.VITE_MQTT_DEVICE_ID?.trim() || "HVN-00001",
});

class MqttDeviceService {
  private client: MqttClient | null = null;
  private listeners = new Set<DeviceStateListener>();
  private state: DeviceState = { connection: "unconfigured" };
  private connectPromise: Promise<void> | null = null;
  private deviceResponseTimeout: number | null = null;

  subscribe(listener: DeviceStateListener) {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  async connect() {
    if (this.client?.connected || this.connectPromise) {
      return this.connectPromise ?? Promise.resolve();
    }

    if (this.client) {
      this.patchState({ connection: "connecting", connectionError: undefined });
      this.client.reconnect();
      return;
    }

    const environment = readEnvironment();
    if (!environment.url) {
      this.patchState({
        connection: "unconfigured",
        connectionError: "Cloud access is not configured in this app. Use Bluetooth for local setup.",
      });
      return;
    }

    if (import.meta.env.PROD && !environment.url.startsWith("wss://")) {
      this.patchState({
        connection: "error",
        connectionError: "Production device connections require a wss:// MQTT URL.",
      });
      return;
    }

    this.patchState({ connection: "connecting", connectionError: undefined });
    const mqtt = (await import("mqtt")).default;

    this.connectPromise = new Promise<void>((resolve, reject) => {
      const topicBase = `atea/${environment.tenantId}/${environment.userId}/${environment.deviceId}`;
      const client = mqtt.connect(environment.url!, {
        queueQoSZero: false,
        username: environment.username || undefined,
        password: environment.password || undefined,
        clientId: `atea-app-${environment.deviceId}-${crypto.randomUUID()}`,
        clean: true,
        connectTimeout: 10_000,
        reconnectPeriod: 3_000,
        keepalive: 30,
      });

      this.client = client;

      const initialTimeout = window.setTimeout(() => {
        if (!client.connected) {
          const error = new Error("MQTT connection timed out.");
          this.patchState({ connection: "error", connectionError: error.message });
          this.connectPromise = null;
          reject(error);
        }
      }, 12_000);

      client.once("connect", () => {
        window.clearTimeout(initialTimeout);
        client.subscribe(
          [`${topicBase}/state`, `${topicBase}/sensors`],
          { qos: 1 },
          (error) => {
            this.connectPromise = null;
            if (error) {
              this.patchState({ connection: "error", connectionError: error.message });
              reject(error);
              return;
            }

            this.patchState({ connection: "connecting", connectionError: undefined });
            client.publish(`${topicBase}/cmd`, JSON.stringify({ cmd: "ping" }), {
              qos: 1,
            });
            this.deviceResponseTimeout = window.setTimeout(() => {
              if (this.state.connection === "connecting") {
                this.patchState({
                  connection: "offline",
                  connectionError: "Broker connected, but the ESP32 did not answer ping.",
                });
              }
            }, 8_000);
            resolve();
          },
        );
      });

      client.on("reconnect", () => this.patchState({ connection: "connecting" }));
      client.on("offline", () => this.patchState({ connection: "offline" }));
      client.on("close", () => {
        if (this.state.connection !== "unconfigured") {
          this.patchState({ connection: "offline" });
        }
      });
      client.on("error", (error) => {
        this.patchState({ connection: "error", connectionError: error.message });
      });
      client.on("message", (_topic, payload) => {
        try {
          const update = JSON.parse(payload.toString()) as Partial<DeviceState> & {
            device?: string;
            status?: string;
          };
          const { device, status, ...stateUpdate } = update;
          const messageDeviceId = stateUpdate.deviceId ?? device;
          if (messageDeviceId && messageDeviceId !== environment.deviceId) return;
          if (this.deviceResponseTimeout !== null) {
            window.clearTimeout(this.deviceResponseTimeout);
            this.deviceResponseTimeout = null;
          }
          this.patchState({
            ...stateUpdate,
            deviceId: stateUpdate.deviceId ?? device ?? this.state.deviceId,
            connection: status === "offline" ? "offline" : "online",
            connectionError:
              status === "offline" ? "The ESP32 disconnected from MQTT." : undefined,
          });
        } catch {
          this.patchState({
            connection: "error",
            connectionError: "Received invalid JSON from the device.",
          });
        }
      });
    });

    return this.connectPromise;
  }

  async disconnect() {
    const client = this.client;
    this.client = null;
    this.connectPromise = null;
    if (this.deviceResponseTimeout !== null) {
      window.clearTimeout(this.deviceResponseTimeout);
      this.deviceResponseTimeout = null;
    }

    if (client) {
      await new Promise<void>((resolve, reject) => {
        client.end(false, {}, (error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    }

    this.patchState({ connection: "offline" });
  }

  async send(command: DeviceCommand, options: { live?: boolean } = {}) {
    const client = this.client;
    if (!client?.connected) {
      throw new Error("The ESP32 is not connected.");
    }

    const environment = readEnvironment();
    const topic = `atea/${environment.tenantId}/${environment.userId}/${environment.deviceId}/cmd`;

    await new Promise<void>((resolve, reject) => {
      // Slider previews can be replaced by newer levels; final values remain QoS 1.
      const preview = options.live && command.cmd === "led" && command.brightness !== undefined;
      client.publish(topic, JSON.stringify(command), { qos: preview ? 0 : 1, retain: false }, (error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  private patchState(update: Partial<DeviceState>) {
    this.state = { ...this.state, ...update };
    this.listeners.forEach((listener) => listener(this.state));
  }
}

export const mqttDeviceService = new MqttDeviceService();
