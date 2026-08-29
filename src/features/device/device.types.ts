export type DeviceConnectionStatus =
  | "unconfigured"
  | "connecting"
  | "online"
  | "offline"
  | "error";

export interface DeviceZoneState {
  index: number;
  enabled: boolean;
  open: boolean;
  angle: number;
  moving: boolean;
  feedback: number;
}

export interface DeviceState {
  connection: DeviceConnectionStatus;
  connectionError?: string;
  deviceId?: string;
  firmware?: string;
  ledOn?: boolean;
  brightness?: number;
  ledR?: number;
  ledG?: number;
  ledB?: number;
  heaterOn?: boolean;
  heaterTarget?: number;
  heaterPower?: number;
  autoCloseRain?: boolean;
  zonesLocked?: boolean;
  activeScene?: string;
  rssi?: number;
  uptime?: number;
  zones?: DeviceZoneState[];
  rain?: boolean;
  wind?: number;
}

export type DeviceCommand =
  | { cmd: "louver"; zone?: number; open?: boolean; angle?: number }
  | { cmd: "led"; zone?: number; on?: boolean; brightness?: number; r?: number; g?: number; b?: number }
  | { cmd: "heater"; on?: boolean; target?: number; power?: number }
  | { cmd: "scene"; sceneId: string }
  | { cmd: "autoClose"; enabled: boolean }
  | { cmd: "zonesLocked"; locked: boolean }
  | { cmd: "stop"; zone?: number }
  | { cmd: "ping" };

export type DeviceStateListener = (state: DeviceState) => void;
