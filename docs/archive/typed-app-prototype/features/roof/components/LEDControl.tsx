import { useContext } from "react";
import { RoofContext } from "../context/RoofContext";
import Button from "@/shared/components/Button";
import type { RoofContextType } from "../context/RoofContext";

/**
 * Simple LED control UI.
 * Renders on/off buttons for each zone (1‑4) and a brightness slider that
 * applies to the currently selected zone.
 */
export default function LEDControl() {
  const ctx = useContext(RoofContext) as RoofContextType;

  if (!ctx) return null;

  const toggle = (zone: number, on: boolean) => {
    ctx.setLED?.({ zone, on });
  };

  const setBrightness = (zone: number, brightness: number) => {
    ctx.setLED?.({ zone, brightness });
  };

  return (
    <div className="led-control" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
      <h3 style={{ margin: 0 }}>LED Zones</h3>
      <div style={{ display: "flex", gap: "0.5rem" }}>
        {[0, 1, 2, 3].map((z) => (
          <Button key={z} onClick={() => toggle(z, true)} style={{ minWidth: 80 }}>
            Zone {z + 1} ON
          </Button>
        ))}
        {[0, 1, 2, 3].map((z) => (
          <Button key={z} onClick={() => toggle(z, false)} style={{ minWidth: 80 }}>
            Zone {z + 1} OFF
          </Button>
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
        <label>Brightness:</label>
        <input
          type="range"
          min={0}
          max={255}
          defaultValue={60}
          onChange={(e) => setBrightness(0, Number(e.target.value))}
          style={{ flex: 1 }}
        />
      </div>
    </div>
  );
}
