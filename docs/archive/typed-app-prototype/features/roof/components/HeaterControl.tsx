import { useContext, useState } from "react";
import { RoofContext } from "../context/RoofContext";
import type { RoofContextType } from "../context/RoofContext";
import Button from "@/shared/components/Button";

/** Heater UI – toggle on/off, set target temperature and power (0–100) */
export default function HeaterControl() {
  const ctx = useContext(RoofContext) as RoofContextType;
  const [target, setTarget] = useState(22);
  const [power, setPower] = useState(50);

  if (!ctx) return null;

  const toggle = (on: boolean) => {
    ctx.setHeater?.({ on, target, power });
  };

  return (
    <div className="heater-control" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
      <h3 style={{ margin: 0 }}>Heater</h3>
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <Button onClick={() => toggle(true)}>ON</Button>
        <Button onClick={() => toggle(false)}>OFF</Button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
        <label>Target (°C):</label>
        <input
          type="number"
          min={0}
          max={40}
          value={target}
          onChange={(e) => setTarget(Number(e.target.value))}
          style={{ width: 60 }}
        />
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
        <label>Power (%):</label>
        <input
          type="range"
          min={0}
          max={100}
          value={power}
          onChange={(e) => setPower(Number(e.target.value))}
          style={{ flex: 1 }}
        />
        <span>{power}</span>
      </div>
    </div>
  );
}
