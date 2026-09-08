import { useContext, useState } from "react";
import { RoofContext } from "../context/RoofContext";
import type { RoofContextType } from "../context/RoofContext";
import { IconLock, IconLockOpen } from "@tabler/icons-react";
import Button from "@/shared/components/Button";

export default function ZonesLockToggle() {
  const ctx = useContext(RoofContext) as RoofContextType;
  const [locked, setLocked] = useState(false);

  if (!ctx) return null;

  const toggle = () => {
    const newVal = !locked;
    setLocked(newVal);
    ctx.setZonesLocked?.(newVal);
  };

  return (
    <Button onClick={toggle} title={locked ? "Zones locked" : "Zones unlocked"}>
      {locked ? <IconLock size={18} /> : <IconLockOpen size={18} />}
    </Button>
  );
}
