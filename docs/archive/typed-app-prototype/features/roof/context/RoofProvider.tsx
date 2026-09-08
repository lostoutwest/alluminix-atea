import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { bluetoothService } from "../services/BluetoothService";
import type { RoofState } from "../types";
import { useAppStore } from "@/shared/store/appStore";
import { RoofContext } from "./RoofContext";

const disconnectedRoofState: RoofState = {
  position: 0,
  moving: false,
  direction: "stopped",
  rain: false,
  wind: 0,
  temperature: 0,
  connected: false,
  signal: 0,
};

export function RoofProvider({ children }: { children: ReactNode }) {
  const [roof, setRoof] = useState<RoofState>(disconnectedRoofState);

  useEffect(() => {
    const unsubscribe = bluetoothService.subscribe((nextRoof) => {
      setRoof(nextRoof);
      useAppStore.getState().syncFromService({
        connection: {
          connected: nextRoof.connected,
          signal: nextRoof.signal,
        },
        roof: {
          position: nextRoof.position,
          moving: nextRoof.moving,
          direction: nextRoof.direction,
        },
        weather: {
          rain: nextRoof.rain,
          wind: nextRoof.wind,
          temperature: nextRoof.temperature,
        },
      });
    });

    void bluetoothService.connect();

    return unsubscribe;
  }, []);

  const value = useMemo(
    () => ({
      roof,
      moveRoof: (position: number) => {
        useAppStore.getState().sendRoofCommand({ type: "move", position });
      },
      setPosition: (position: number) => {
        useAppStore.getState().sendRoofCommand({ type: "move", position });
      },
      stopRoof: () => {
        useAppStore.getState().sendRoofCommand({ type: "stop" });
      },
      simulateEnvironment: (environment: {
        rain?: boolean;
        wind?: number;
        temperature?: number;
      }) => {
        useAppStore
          .getState()
          .setWeather(
            environment.temperature ?? 22,
            environment.wind ?? 8,
            environment.rain ?? false,
          );
        void bluetoothService.send({
          command: "roof.simulateEnvironment",
          ...environment,
        });
      },
      // New device‑level actions
      setLED: ({ zone, on, brightness }: { zone?: number; on?: boolean; brightness?: number }) => {
        void bluetoothService.send({
          command: "led",
          ...(zone !== undefined && { zone: zone + 1 }), // firmware expects 1‑based zone index
          ...(on !== undefined && { on }),
          ...(brightness !== undefined && { brightness }),
        });
      },
      setHeater: ({ on, target, power }: { on?: boolean; target?: number; power?: number }) => {
        void bluetoothService.send({
          command: "heater",
          ...(on !== undefined && { on }),
          ...(target !== undefined && { target }),
          ...(power !== undefined && { power }),
        });
      },
      setLouver: ({ zone, open, angle }: { zone?: number; open?: boolean; angle?: number }) => {
        void bluetoothService.send({
          command: "louver",
          ...(zone !== undefined && { zone: zone + 1 }),
          ...(open !== undefined && { open }),
          ...(angle !== undefined && { angle }),
        });
      },
      applyScene: (sceneId: string) => {
        void bluetoothService.send({ command: "scene", sceneId });
      },
      setAutoClose: (enabled: boolean) => {
        void bluetoothService.send({ command: "autoClose", enabled });
      },
      setZonesLocked: (locked: boolean) => {
        void bluetoothService.send({ command: "zonesLocked", locked });
      },
      pingDevice: () => {
        void bluetoothService.send({ command: "ping" });
      },
    }),
    [roof],
  );

  return <RoofContext.Provider value={value}>{children}</RoofContext.Provider>;
}
