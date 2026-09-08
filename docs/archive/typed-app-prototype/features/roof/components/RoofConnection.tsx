import { IconBluetooth } from "@tabler/icons-react";
import type { RoofState } from "../types";

export default function RoofConnection({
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
      <IconBluetooth size={16} stroke={1.9} />
      {connected ? "Connected" : "Disconnected"}
    </div>
  );
}
