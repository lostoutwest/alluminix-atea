import type { RoofState } from "../types";
import "./RoofIndicator.css";

export default function RoofIndicator({
  connected,
}: {
  connected: RoofState["connected"];
}) {
  return (
    <div
      className={
        connected
          ? "roof-indicator roof-indicator--connected"
          : "roof-indicator"
      }
    >
      <span />
      {connected ? "Connected" : "Disconnected"}
    </div>
  );
}
