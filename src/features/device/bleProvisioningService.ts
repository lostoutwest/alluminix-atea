import { Capacitor } from "@capacitor/core";
import {
  BleClient,
  dataViewToText,
  ScanMode,
  textToDataView,
  type BleDevice,
} from "@capacitor-community/bluetooth-le";

const SERVICE_UUID = "7f8a0001-6c3d-4a9b-8e2f-47c3a8d10001";
const COMMAND_UUID = "7f8a0002-6c3d-4a9b-8e2f-47c3a8d10001";
const STATUS_UUID = "7f8a0003-6c3d-4a9b-8e2f-47c3a8d10001";

export type BleProvisioningStatus =
  | "idle"
  | "scanning"
  | "selected"
  | "connecting"
  | "verifying"
  | "connected"
  | "restarting"
  | "error";

export type BleProvisioningMessage = {
  type: string;
  ok: boolean;
  message: string;
  deviceId?: string;
  firmware?: string;
  commissioned?: boolean;
  ssid?: string;
  password?: string;
  token?: string;
  url?: string;
  rollbackEnabled?: boolean;
  hardwareMode?: "full" | "prototype-hbridge" | "network-only";
  lightPwmCalibration?: { offDuty: number; fullDuty: number }[];
};

export type BleProvisioningState = {
  status: BleProvisioningStatus;
  device?: BleDevice;
  nearbyDevices?: BleDevice[];
  lastMessage?: BleProvisioningMessage;
  error?: string;
  failedStage?: BleConnectionStage;
};

export type BleConnectionStage = "scanning" | "selected" | "connecting" | "verifying";

export type RememberedBleDevice = {
  deviceId: string;
  name?: string;
};

export type InstalledBlocks = {
  zonesMask: number;
  wind: boolean;
  rain: boolean;
  heater: boolean;
  warmWhite: boolean;
  rgb: boolean;
  windThreshold: number;
  windReliefAngle: number;
};

export type WiFiProvisioning = {
  ssid: string;
  password: string;
  tenantId: string;
  userId: string;
  deviceId: string;
};

type StateListener = (state: BleProvisioningState) => void;

class BleProvisioningService {
  private readonly rememberedDeviceKey = "atea.installer.ble-device";
  private initialized = false;
  private discoveredDevices = new Map<string, BleDevice>();
  private state: BleProvisioningState = { status: "idle" };
  private listeners = new Set<StateListener>();
  private waiters = new Map<
    string,
    { resolve: (message: BleProvisioningMessage) => void; reject: (error: Error) => void; timer: number }
  >();

  subscribe(listener: StateListener) {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  getRememberedDevice(): RememberedBleDevice | undefined {
    try {
      const value = window.localStorage.getItem(this.rememberedDeviceKey);
      if (!value) return undefined;
      const device = JSON.parse(value) as RememberedBleDevice;
      return device?.deviceId ? device : undefined;
    } catch {
      return undefined;
    }
  }

  forgetRememberedDevice() {
    try {
      window.localStorage.removeItem(this.rememberedDeviceKey);
    } catch {
      // Storage can be unavailable in restricted webviews; the live session still works.
    }
  }

  async scanForDevices() {
    await this.initialize();
    if (!(await BleClient.isEnabled())) await BleClient.requestEnable();

    this.discoveredDevices.clear();
    this.patch({ status: "scanning", nearbyDevices: [], error: undefined, failedStage: undefined });
    const noDeviceTimer = window.setTimeout(() => {
      if (this.state.status === "scanning" && this.discoveredDevices.size === 0) {
        void BleClient.stopLEScan().catch(() => undefined);
        this.patch({
          status: "error",
          error: "No ATEA control box was found. Close nRF Connect, wait 30 seconds, then try again.",
          failedStage: "scanning",
        });
      }
    }, 15_000);
    const requestLEScan = BleClient.requestLEScan.bind(BleClient) as unknown as (
      options: { scanMode: ScanMode; allowDuplicates: boolean; allowExtendedAdvertising: boolean },
      callback: (result: { device: BleDevice; localName?: string }) => void,
    ) => Promise<void>;
    try {
      await requestLEScan({ scanMode: ScanMode.SCAN_MODE_LOW_LATENCY, allowDuplicates: false, allowExtendedAdvertising: true }, (result) => {
        const name = result.localName || result.device.name || "";
        if (!name.startsWith("ATEA-") || !result.device.deviceId) return;
        this.discoveredDevices.set(result.device.deviceId, { ...result.device, name });
        window.clearTimeout(noDeviceTimer);
        this.patch({ nearbyDevices: [...this.discoveredDevices.values()] });
      });
    } catch (error) {
      window.clearTimeout(noDeviceTimer);
      const message = error instanceof Error ? error.message : "Bluetooth scan failed.";
      this.patch({ status: "error", error: message, failedStage: "scanning" });
      throw error;
    }
  }

  async connect(rememberedDeviceId?: string) {
    await this.initialize();
    if (!(await BleClient.isEnabled())) await BleClient.requestEnable();

    if (this.state.status === "connected" && this.state.device) return this.state.lastMessage;

    let device: BleDevice | undefined;
    let activeStage: BleConnectionStage = rememberedDeviceId && this.discoveredDevices.has(rememberedDeviceId)
      ? "selected"
      : rememberedDeviceId ? "connecting" : "scanning";
    this.patch({
      status: activeStage,
      device: undefined,
      error: undefined,
      failedStage: undefined,
    });

    try {
      if (rememberedDeviceId) {
        device = this.discoveredDevices.get(rememberedDeviceId);
        if (!device) {
          const rememberedDevices = await BleClient.getDevices([rememberedDeviceId]);
          device = rememberedDevices[0];
        }
        if (!device) throw new Error("The saved ATEA control box is unavailable. Choose Find another device.");
      } else {
        device = await BleClient.requestDevice({ scanMode: ScanMode.SCAN_MODE_LOW_LATENCY });
        activeStage = "selected";
        this.patch({ status: "selected", device });
      }

      activeStage = "connecting";
      this.patch({ status: "connecting", device });
      try {
        await BleClient.stopLEScan();
      } catch {
        // A remembered device may connect without a preceding scan.
      }
      try {
        await BleClient.disconnect(device.deviceId);
      } catch {
        // A stale Android connection is harmless; connect below establishes a clean session.
      }

      await BleClient.connect(device.deviceId, () => {
        this.rejectAll(new Error("The ESP32 Bluetooth connection closed."));
        this.patch({ status: "idle", device: undefined });
      });
      // Android may retain the pre-update GATT table, including missing CCCDs.
      // The native plugin refreshes its device cache during explicit discovery.
      if (Capacitor.getPlatform() === "android") {
        await BleClient.discoverServices(device.deviceId);
      }
      await BleClient.startNotifications(
        device.deviceId,
        SERVICE_UUID,
        STATUS_UUID,
        (value) => void this.onStatus(value),
      );

      activeStage = "verifying";
      this.patch({ status: "verifying", device });
      const response = await this.sendAndWait("status", { op: "s" });
      this.patch({
        status: "connected",
        device,
        lastMessage: response,
        error: undefined,
        failedStage: undefined,
      });
      try {
        window.localStorage.setItem(
          this.rememberedDeviceKey,
          JSON.stringify({ deviceId: device.deviceId, name: device.name }),
        );
      } catch {
        // Remembering the selector is optional; never persist the installer PIN.
      }
      return response;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Bluetooth connection failed.";
      this.rejectAll(new Error(message));
      if (device) {
        try {
          await BleClient.disconnect(device.deviceId);
        } catch {
          // The failed connection may already be closed.
        }
      }
      this.patch({ status: "error", device: undefined, error: message, failedStage: activeStage });
      throw error;
    }
  }

  async configureBlocks(blocks: InstalledBlocks) {
    return this.sendAndWait("blocks", {
      op: "b",
      z: blocks.zonesMask,
      w: blocks.wind,
      r: blocks.rain,
      h: blocks.heater,
      l: blocks.warmWhite || blocks.rgb,
      ww: blocks.warmWhite,
      rgb: blocks.rgb,
      wt: blocks.windThreshold,
      wr: blocks.windReliefAngle,
    });
  }

  async provisionWiFi(config: WiFiProvisioning) {
    if (!config.ssid.trim()) throw new Error("Enter the homeowner Wi-Fi network name.");
    const response = await this.sendAndWait("wifi", {
      op: "w",
      s: config.ssid,
      p: config.password,
      t: config.tenantId,
      u: config.userId,
      d: config.deviceId,
    }, 12_000);
    if (response.ok) this.patch({ status: "restarting", lastMessage: response });
    return response;
  }

  async requestStatus() {
    return this.sendAndWait("status", { op: "s" });
  }

  async startFirmwareUpdate(pin: string) {
    if (!/^\d{6}$/.test(pin)) throw new Error("Enter the six-digit installer PIN.");
    if (Capacitor.getPlatform() === "android" && this.state.device &&
        await BleClient.getMtu(this.state.device.deviceId) < 512) {
      throw new Error("Reconnect Bluetooth to negotiate the update connection size.");
    }
    return this.sendAndWait("update", { op: "update", pin }, 15_000);
  }

  async cancelFirmwareUpdate(pin: string) {
    return this.sendAndWait("update", { op: "updateCancel", pin });
  }

  async sendInstallerTest(command: Record<string, unknown>) {
    return this.sendAndWait("test", { op: "test", ...command });
  }

  async handoff() {
    return this.sendAndWait("handoff", { op: "h" });
  }

  async disconnect() {
    const device = this.state.device;
    this.rejectAll(new Error("Bluetooth disconnected."));
    if (device) {
      try {
        await BleClient.stopNotifications(device.deviceId, SERVICE_UUID, STATUS_UUID);
      } catch {
        // The ESP32 may already have restarted or locked commissioning.
      }
      try {
        await BleClient.disconnect(device.deviceId);
      } catch {
        // Already disconnected.
      }
    }
    this.patch({ status: "idle", device: undefined });
  }

  private async initialize() {
    if (this.initialized) return;
    await BleClient.initialize({ androidNeverForLocation: true });
    this.initialized = true;
  }

  private async sendAndWait(
    expectedType: string,
    payload: Record<string, unknown>,
    timeoutMs = 8_000,
  ) {
    const device = this.state.device;
    if (!device) throw new Error("Connect to the ATEA control box first.");

    const response = new Promise<BleProvisioningMessage>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.waiters.delete(expectedType);
        reject(new Error(`The ESP32 did not answer the ${expectedType} request.`));
      }, timeoutMs);
      this.waiters.set(expectedType, { resolve, reject, timer });
    });

    try {
      await BleClient.write(
        device.deviceId,
        SERVICE_UUID,
        COMMAND_UUID,
        textToDataView(JSON.stringify(payload)),
      );
    } catch (error) {
      const waiter = this.waiters.get(expectedType);
      if (waiter) window.clearTimeout(waiter.timer);
      this.waiters.delete(expectedType);
      throw error;
    }

    const message = await response;
    if (!message.ok) throw new Error(message.message);
    return message;
  }

  private async onStatus(value: DataView) {
    let raw = dataViewToText(value);
    // A reconnect can deliver only MTU - 3 bytes. Read back the stored
    // value once, without resending a command that may already have run.
    if (value.byteLength && !raw.trimEnd().endsWith("}")) {
      const id = this.state.device?.deviceId;
      const pending = this.waiters.get("status");
      // Never use a cached characteristic as proof of a successful save.
      if (!id || !pending || !raw.startsWith('{"type":"status"')) return;
      try {
        const full = await BleClient.read(id, SERVICE_UUID, STATUS_UUID);
        if (this.state.device?.deviceId !== id || pending !== this.waiters.get("status")
          || full.byteLength <= value.byteLength) return;
        for (let i = 0; i < value.byteLength; i++) {
          if (value.getUint8(i) !== full.getUint8(i)) return;
        }
        raw = dataViewToText(full);
        if (JSON.parse(raw).type !== "status") return;
      } catch {
        // Leave the original request timeout in charge of failed reads.
        return;
      }
    }
    try {
      const message = JSON.parse(raw) as BleProvisioningMessage;
      this.patch({ lastMessage: message, error: message.ok ? undefined : message.message });
      if (!message.ok && message.type === "error") {
        this.rejectAll(new Error(message.message));
        this.patch({ status: "error", error: message.message });
        return;
      }
      const waiter = this.waiters.get(message.type);
      if (waiter) {
        window.clearTimeout(waiter.timer);
        this.waiters.delete(message.type);
        waiter.resolve(message);
      }
    } catch {
      this.patch({ status: "error", error: "The ESP32 returned an invalid Bluetooth message." });
    }
  }

  private rejectAll(error: Error) {
    this.waiters.forEach((waiter) => {
      window.clearTimeout(waiter.timer);
      waiter.reject(error);
    });
    this.waiters.clear();
  }

  private patch(update: Partial<BleProvisioningState>) {
    this.state = { ...this.state, ...update };
    this.listeners.forEach((listener) => listener(this.state));
  }
}

export const bleProvisioningService = new BleProvisioningService();

