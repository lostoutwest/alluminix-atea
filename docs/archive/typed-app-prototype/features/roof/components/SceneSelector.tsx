import { useContext } from "react";
import { RoofContext } from "../context/RoofContext";
import type { RoofContextType } from "../context/RoofContext";

/** Simple dropdown to select a predefined scene */
const SCENES = [
  { id: "off", label: "Off" },
  { id: "evening", label: "Evening" },
  { id: "sunset", label: "Sunset" },
  { id: "party", label: "Party" },
];

export default function SceneSelector() {
  const ctx = useContext(RoofContext) as RoofContextType;

  if (!ctx) return null;

  const apply = (id: string) => {
    ctx.applyScene?.(id);
  };

  return (
    <div className="scene-selector" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
      <h3 style={{ margin: 0 }}>Scenes</h3>
      <select onChange={(e) => apply(e.target.value)} style={{ padding: "0.4rem" }} defaultValue="off">
        {SCENES.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
    </div>
  );
}
