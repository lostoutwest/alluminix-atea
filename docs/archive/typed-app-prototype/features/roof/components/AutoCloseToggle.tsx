import { useContext } from "react";
import { RoofContext } from "../context/RoofContext";
import type { RoofContextType } from "../context/RoofContext";

export default function AutoCloseToggle() {
  const ctx = useContext(RoofContext) as RoofContextType;

  if (!ctx) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    ctx.setAutoClose?.(e.target.checked);
  };

  return (
    <div className="auto-close-toggle" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
      <input type="checkbox" id="auto-close" onChange={handleChange} />
      <label htmlFor="auto-close">Auto‑close on rain</label>
    </div>
  );
}
