import type { RoofCommand, RoofState, RoofStatusUpdate } from "../types";

type RoofStatusListener = (status: RoofStatusUpdate) => void;

const clampPosition = (position: number) =>
  Math.max(0, Math.min(100, position));

const initialRoofState: RoofState = {
  position: 62,
  moving: false,
  direction: "stopped",
  rain: false,
  wind: 8,
  temperature: 22,
  connected: true,
  signal: 92,
};

export interface BluetoothService {
  connect: () => Promise<RoofStatusUpdate>;
  disconnect: () => Promise<void>;
  send: (command: RoofCommand) => Promise<void>;
  subscribe: (listener: RoofStatusListener) => () => void;
}

class SimulatedBluetoothService implements BluetoothService {
  private listeners = new Set<RoofStatusListener>();
  private moveTimer: number | null = null;
  private state: RoofState = initialRoofState;

  async connect() {
    this.patchState({
      connected: true,
      signal: 92,
    });

    return this.state;
  }

  async disconnect() {
    this.clearMoveTimer();
    this.patchState({
      connected: false,
      moving: false,
      direction: "stopped",
      signal: 0,
    });
  }

  async send(command: RoofCommand) {
    if (!this.state.connected) {
      return;
    }

    if (command.command === "roof.stop") {
      this.stop();
      return;
    }

    if (command.command === "roof.simulateEnvironment") {
      this.patchState({
        rain: command.rain ?? this.state.rain,
        wind: command.wind ?? this.state.wind,
        temperature: command.temperature ?? this.state.temperature,
      });
      return;
    }

    if (command.command === "roof.setPosition") {
      this.setPosition(command.position);
      return;
    }

    if (command.command === "roof.move") {
      this.moveTo(command.position);
    }
  }

  subscribe(listener: RoofStatusListener) {
    this.listeners.add(listener);
    listener(this.state);

    return () => {
      this.listeners.delete(listener);
    };
  }

  private setPosition(position: number) {
    this.clearMoveTimer();
    this.patchState({
      position: Math.round(clampPosition(position)),
      moving: false,
      direction: "stopped",
    });
  }

  private moveTo(position: number) {
    this.clearMoveTimer();

    const target = Math.round(clampPosition(position));

    if (this.state.rain && target > this.state.position) {
      return;
    }

    if (this.state.position === target) {
      this.stop();
      return;
    }

    this.patchState({
      moving: true,
      direction: target > this.state.position ? "opening" : "closing",
    });

    this.moveTimer = window.setInterval(() => {
      if (this.state.rain && target > this.state.position) {
        this.stop();
        return;
      }

      const step = target > this.state.position ? 1 : -1;
      const nextPosition = clampPosition(this.state.position + step);
      const reachedTarget = nextPosition === target;

      this.patchState({
        position: nextPosition,
        moving: !reachedTarget,
        direction: reachedTarget
          ? "stopped"
          : target > this.state.position
            ? "opening"
            : "closing",
      });

      if (reachedTarget) {
        this.clearMoveTimer();
      }
    }, 36);
  }

  private stop() {
    this.clearMoveTimer();
    this.patchState({
      moving: false,
      direction: "stopped",
    });
  }

  private patchState(update: Partial<RoofState>) {
    this.state = {
      ...this.state,
      ...update,
    };

    this.listeners.forEach((listener) => listener(this.state));
  }

  private clearMoveTimer() {
    if (this.moveTimer !== null) {
      window.clearInterval(this.moveTimer);
      this.moveTimer = null;
    }
  }
}

export const bluetoothService: BluetoothService =
  new SimulatedBluetoothService();
