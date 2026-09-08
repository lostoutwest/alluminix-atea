import { useContext } from "react";
import { RoofContext } from "../context/RoofContext";
import type { RoofContextType } from "../context/RoofContext";
import Button from "@/shared/components/Button";
import { IconRefresh } from "@tabler/icons-react";

export default function PingButton() {
  const ctx = useContext(RoofContext) as RoofContextType;

  if (!ctx) return null;

  const ping = () => {
    ctx.pingDevice?.();
  };

  return (
    <Button onClick={ping} title="Refresh state from device">
      <IconRefresh size={18} />
    </Button>
  );
}
