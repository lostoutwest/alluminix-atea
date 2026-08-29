import { useContext, useState } from "react";
import { RoofContext } from "../context/RoofContext";
import type { RoofContextType } from "../context/RoofContext";
import Button from "@/shared/components/Button";

/** Louver UI – open/close preset and angle slider */
export default function LouverControl() {
  const ctx = useContext(RoofContext) as RoofContextType;
  const [angle, setAngle] = useState(60);

  if (!ctx) return null;

  const open = () => ctx.setLouver?.({ open: true, angle });
  const close = () => ctx.setLouver?.({ open: false, angle });
  const setCustomAngle = (a: number) => {
    setAngle(a);
    ctx.setLouver?.({ angle: a });
  };

  return (
    <div className="louver-control" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
      <h3 style={{ margin: 0 }}>Louver</h3>
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <Button onClick={open}>Open</Button>
        <Button onClick={close}>Close</Button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
        <label>Angle (%):</label>
        <input
          type="range"
          min={0}
          max={100}
          value={angle}
          onChange={(e) => setCustomAngle(Number(e.target.value))}
          style={{ flex: 1 }}
        />
        <span>{angle}</span>
      </div>
    </div>
  );
}
