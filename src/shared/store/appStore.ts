import { create } from "zustand";
import { bluetoothService } from "@/features/roof/services/BluetoothService";
import type { RoofCommand as TransportRoofCommand } from "@/features/roof/types";

export type RoofDirection = "opening" | "closing" | "stopped";

export type RoofCommand =
  | {
      type: "move";
      position: number;
    }
  | {
      type: "stop";
    };

interface RoofState {
  position: number;
  moving: boolean;
  direction: RoofDirection;
}

interface WeatherState {
  temperature: number;
  wind: number;
  rain: boolean;
}

interface ConnectionState {
  connected: boolean;
  signal: number;
}

interface UserState {
  name: string;
  role: "homeowner" | "installer";
}

interface AppState {
  roof: RoofState;
  weather: WeatherState;
  connection: ConnectionState;
  user: UserState;

  setRoofPosition: (position: number) => void;
  sendRoofCommand: (command: RoofCommand) => void;

  setWeather: (temperature: number, wind: number, rain: boolean) => void;

  setConnection: (connected: boolean, signal: number) => void;

  syncFromService: (data: Partial<AppState>) => void;
}

const mapCommandToTransport = (command: RoofCommand): TransportRoofCommand => {
  if (command.type === "stop") {
    return { command: "roof.stop" };
  }

  return {
    command: "roof.move",
    position: command.position,
  };
};

export const useAppStore = create<AppState>((set) => ({
  roof: {
    position: 62,
    moving: false,
    direction: "stopped",
  },

  weather: {
    temperature: 22,
    wind: 8,
    rain: false,
  },

  connection: {
    connected: true,
    signal: 92,
  },

  user: {
    name: "Matthew",
    role: "homeowner",
  },

  setRoofPosition: (position) =>
    set((state) => ({
      roof: {
        ...state.roof,
        position: Math.max(0, Math.min(100, position)),
        moving: false,
        direction: "stopped",
      },
    })),

  sendRoofCommand: (command) => {
    set((state) => {
      if (command.type === "stop") {
        return {
          roof: {
            ...state.roof,
            moving: false,
            direction: "stopped",
          },
        };
      }

      const nextPosition = Math.max(0, Math.min(100, command.position));
      const moving = nextPosition !== state.roof.position;

      return {
        roof: {
          ...state.roof,
          position: nextPosition,
          moving,
          direction: moving
            ? nextPosition > state.roof.position
              ? "opening"
              : "closing"
            : "stopped",
        },
      };
    });

    void bluetoothService.send(mapCommandToTransport(command));
  },

  setWeather: (temperature, wind, rain) =>
    set({
      weather: {
        temperature,
        wind,
        rain,
      },
    }),

  setConnection: (connected, signal) =>
    set({
      connection: {
        connected,
        signal,
      },
    }),

  syncFromService: (data) =>
    set((state) => ({
      ...state,
      ...data,
      roof: {
        ...state.roof,
        ...data.roof,
      },
      weather: {
        ...state.weather,
        ...data.weather,
      },
      connection: {
        ...state.connection,
        ...data.connection,
      },
      user: {
        ...state.user,
        ...data.user,
      },
    })),
}));
