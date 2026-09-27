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
  feedback?: number | null;
  feedbackAvailable?: boolean;
  direction?: -1 | 0 | 1;
  position?: number;
  positionEstimated?: boolean;
  targetAngle?: number;
  travelMs?: number;
}

export interface LightPwmCalibration {
  offDuty: number;
  fullDuty: number;
}

export interface DeviceState {
  connection: DeviceConnectionStatus;
  connectionError?: string;
  deviceId?: string;
  firmware?: string;
  hardwareMode?: "full" | "prototype-hbridge" | "network-only";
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
  lightPwmCalibration?: LightPwmCalibration[];
}

export type DeviceCommand =
  | { cmd: "louver"; zone?: number; open?: boolean; angle?: number }
  | { cmd: "led"; zone?: number; on?: boolean; brightness?: number; r?: number; g?: number; b?: number }
  | { cmd: "heater"; on?: boolean; target?: number; power?: number }
  | { cmd: "scene"; sceneId: string; angle?: number; lightsOn?: boolean; brightness?: number; heaterOn?: boolean; heaterTarget?: number; weather?: boolean }
  | { cmd: "autoClose"; enabled: boolean }
  | { cmd: "zonesLocked"; locked: boolean }
  | { cmd: "stop"; zone?: number }
  | { cmd: "schedule"; action: "set" | "clear"; id: number; on?: boolean; hour?: number; minute?: number; daysMask?: number; sceneId?: string; angle?: number; lightsOn?: boolean; brightness?: number; heaterOn?: boolean; heaterTarget?: number; weather?: boolean }
  | { cmd: "ping" };

export type DeviceStateListener = (state: DeviceState) => void;
