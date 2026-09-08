import {
  IconArrowDown,
  IconArrowUp,
  IconPlayerPause,
} from "@tabler/icons-react";
import { motion } from "framer-motion";
import Button from "@/shared/components/Button";
import AnimatedNumber from "@/shared/components/AnimatedNumber/AnimatedNumber";
import Card from "@/shared/components/Card/Card";
import StatusChip from "@/shared/components/StatusChip/StatusChip";
import { useAppStore } from "@/shared/store/appStore";
import { haptic } from "@/shared/haptics";

type RoofCardProps = {
  onNavigate: () => void;
};

export default function RoofCard({ onNavigate }: RoofCardProps) {
  const position = useAppStore((state) => state.roof.position);
  const moving = useAppStore((state) => state.roof.moving);
  const connected = useAppStore((state) => state.connection.connected);
  const rain = useAppStore((state) => state.weather.rain);
  const sendRoofCommand = useAppStore((state) => state.sendRoofCommand);

  return (
    <Card
      className="dashboard-hero-card"
      onClick={onNavigate}
      role="button"
      tabIndex={0}
    >
      <div className="dashboard-hero-card__copy">
        <p>Roof</p>
        <h2>
          <AnimatedNumber value={position} suffix="%" />
        </h2>
        <span
          style={{ color: "#8aacbf", display: "inline-block", marginTop: 8 }}
        >
          Tap to control
        </span>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <StatusChip
            active={connected}
            label={connected ? "Connected" : "Offline"}
          />
          <StatusChip
            active={!rain}
            label={rain ? "Rain lockout" : "Safe automation"}
          />
        </div>
      </div>
      <motion.div
        animate={{ rotate: moving ? 5 : 0 }}
        className="dashboard-hero-card__meter"
        transition={{ duration: 0.3 }}
      >
        <div
          className="dashboard-hero-card__ring"
          style={{
            background: `conic-gradient(#5bacea ${position * 3.6}deg, rgba(255,255,255,.08) 0deg)`,
          }}
        >
          <strong>
            <AnimatedNumber value={position} suffix="%" />
          </strong>
        </div>
      </motion.div>
      <div className="dashboard-hero-card__actions">
        <Button
          disabled={moving || rain}
          onClick={(event) => {
            event.stopPropagation();
            void haptic("medium");
            sendRoofCommand({ type: "move", position: 100 });
          }}
        >
          <span
            style={{ alignItems: "center", display: "inline-flex", gap: 8 }}
          >
            <IconArrowUp size={18} /> Open
          </span>
        </Button>
        <Button
          disabled={!moving}
          onClick={(event) => {
            event.stopPropagation();
            void haptic("heavy");
            sendRoofCommand({ type: "stop" });
          }}
          style={{
            background: "rgba(255,255,255,.08)",
            border: "1px solid rgba(255,255,255,.12)",
          }}
        >
          <span
            style={{ alignItems: "center", display: "inline-flex", gap: 8 }}
          >
            <IconPlayerPause size={18} /> Stop
          </span>
        </Button>
        <Button
          disabled={moving || rain}
          onClick={(event) => {
            event.stopPropagation();
            void haptic("medium");
            sendRoofCommand({ type: "move", position: 0 });
          }}
          style={{ gridColumn: "span 2", background: "rgba(10,22,38,.5)" }}
        >
          <span
            style={{ alignItems: "center", display: "inline-flex", gap: 8 }}
          >
            <IconArrowDown size={18} /> Close
          </span>
        </Button>
      </div>
    </Card>
  );
}
