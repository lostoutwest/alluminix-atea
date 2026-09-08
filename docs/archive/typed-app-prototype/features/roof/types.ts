export type RoofDirection = "opening" | "closing" | "stopped";

export interface RoofState {
  position: number;
  moving: boolean;
  direction: RoofDirection;
  rain: boolean;
  wind: number;
  temperature: number;
  connected: boolean;
  signal: number;
}

export type RoofCommand =
  | {
      command: "roof.move";
      position: number;
    }
  | {
      command: "roof.setPosition";
      position: number;
    }
  | {
      command: "roof.stop";
    }
  | {
      command: "roof.simulateEnvironment";
      rain?: boolean;
      wind?: number;
      temperature?: number;
    }
  | {
      command: "led";
      zone?: number;
      on?: boolean;
      brightness?: number;
    }
  | {
      command: "heater";
      on?: boolean;
      target?: number;
      power?: number;
    }
  | {
      command: "louver";
      zone?: number;
      open?: boolean;
      angle?: number;
    }
  | {
      command: "scene";
      sceneId: string;
    }
  | {
      command: "autoClose";
      enabled: boolean;
    }
  | {
      command: "zonesLocked";
      locked: boolean;
    }
  | {
      command: "ping";
    };

export type RoofStatusUpdate = RoofState;
