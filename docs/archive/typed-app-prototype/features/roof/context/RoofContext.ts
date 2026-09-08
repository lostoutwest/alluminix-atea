import { createContext } from "react";
import type { RoofState } from "../types";

export type RoofContextType = {
  roof: RoofState;
  moveRoof: (position: number) => void;
  setPosition: (position: number) => void;
  stopRoof: () => void;
  simulateEnvironment: (environment: {
    rain?: boolean;
    wind?: number;
    temperature?: number;
  }) => void;
  // New device‑level commands
  setLED?: (params: { zone?: number; on?: boolean; brightness?: number }) => void;
  setHeater?: (params: { on?: boolean; target?: number; power?: number }) => void;
  setLouver?: (params: { zone?: number; open?: boolean; angle?: number }) => void;
  applyScene?: (sceneId: string) => void;
  setAutoClose?: (enabled: boolean) => void;
  setZonesLocked?: (locked: boolean) => void;
  pingDevice?: () => void;
};

export const RoofContext = createContext<RoofContextType | null>(null);
