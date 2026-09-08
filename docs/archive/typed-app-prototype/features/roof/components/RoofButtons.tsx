import {
  IconPlayerPause,
  IconPlayerTrackNext,
  IconPlayerTrackPrev,
} from "@tabler/icons-react";
import Button from "@/shared/components/Button";
import type { RoofState } from "../types";
import "./RoofButtons.css";

export default function RoofButtons({
  moving,
  rain,
  onOpen,
  onStop,
  onClose,
}: {
  moving: RoofState["moving"];
  rain: RoofState["rain"];
  onOpen: () => void;
  onStop: () => void;
  onClose: () => void;
}) {
  return (
    <div className="roof-buttons">
      <Button disabled={moving || rain} onClick={onOpen}>
        <IconPlayerTrackNext size={18} stroke={1.9} />
        Open
      </Button>
      <Button
        disabled={!moving}
        onClick={onStop}
        style={{
          background: "rgba(255,255,255,.08)",
          border: "1px solid rgba(255,255,255,.12)",
        }}
      >
        <IconPlayerPause size={18} stroke={1.9} />
        Stop
      </Button>
      <Button disabled={moving} onClick={onClose}>
        <IconPlayerTrackPrev size={18} stroke={1.9} />
        Close
      </Button>
    </div>
  );
}
