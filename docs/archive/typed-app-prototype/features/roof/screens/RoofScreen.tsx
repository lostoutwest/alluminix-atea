import { IconArrowLeft, IconShieldCheck } from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import Button from "@/shared/components/Button";
import GlassCard from "@/shared/components/GlassCard";
import PageTransition from "@/shared/components/PageTransition";
import { useAppStore } from "@/shared/store/appStore";
import { haptic } from "@/shared/haptics";
import RoofConnection from "../components/RoofConnection";
import RoofControls from "../components/RoofControls";
import RoofDial from "../components/RoofDial";
import RoofTelemetry from "../components/RoofTelemetry";
import "./RoofScreen.css";

export default function RoofScreen() {
  const navigate = useNavigate();
  const position = useAppStore((state) => state.roof.position);
  const moving = useAppStore((state) => state.roof.moving);
  const connected = useAppStore((state) => state.connection.connected);
  const rain = useAppStore((state) => state.weather.rain);
  const wind = useAppStore((state) => state.weather.wind);
  const temperature = useAppStore((state) => state.weather.temperature);
  const signal = useAppStore((state) => state.connection.signal);
  const setRoofPosition = useAppStore((state) => state.setRoofPosition);
  const sendRoofCommand = useAppStore((state) => state.sendRoofCommand);
  const safetyMessage = rain
    ? "Rain lockout active"
    : wind > 60
      ? "High wind alert"
      : wind > 40
        ? "Wind caution"
        : "Automation safe";

  return (
    <main className="roof-screen">
      <PageTransition>
        <header className="roof-screen__header">
          <button
            aria-label="Back to dashboard"
            className="roof-screen__back"
            onClick={() => {
              void haptic("light");
              navigate("/dashboard");
            }}
            type="button"
          >
            <IconArrowLeft size={20} stroke={1.9} />
          </button>
          <div>
            <p>ATEA Roof</p>
            <h1>Precision Controller</h1>
          </div>
          <RoofConnection connected={connected} />
        </header>

        <section className="roof-screen__grid">
          <GlassCard className="roof-screen__controller">
            <div className="roof-screen__controller-header">
              <div>
                <span>Current position</span>
                <strong>{position}%</strong>
              </div>
              <div className="roof-screen__safety">
                <IconShieldCheck size={18} stroke={1.8} />
                {safetyMessage}
              </div>
            </div>

            <RoofDial
              direction={
                moving ? (position > 50 ? "opening" : "closing") : "stopped"
              }
              moving={moving}
              onPositionChange={setRoofPosition}
              position={position}
            />

            <RoofControls
              moving={moving}
              onClose={() => {
                void haptic("medium");
                sendRoofCommand({ type: "move", position: 0 });
              }}
              onOpen={() => {
                void haptic("medium");
                sendRoofCommand({ type: "move", position: 100 });
              }}
              onStop={() => {
                void haptic("heavy");
                sendRoofCommand({ type: "stop" });
              }}
              rain={rain}
            />
          </GlassCard>

          <aside className="roof-screen__rail">
            <GlassCard className="roof-screen__status-card">
              <h2>Live Telemetry</h2>
              <RoofTelemetry
                connected={connected}
                rain={rain}
                signal={signal}
                temperature={temperature}
                wind={wind}
              />
            </GlassCard>

            <GlassCard className="roof-screen__protocol-card">
              <h2>ESP32 Ready</h2>
              <p>
                UI commands now flow through <strong>RoofProvider</strong> into
                <strong> BluetoothService</strong>. Today that service is a
                simulator; later it can send the same payloads to the ESP32.
              </p>
              <code>{'{"command":"roof.move","position":75}'}</code>
              <code>
                {`{"position":${position},"moving":${moving},"rain":${rain},"wind":${wind},"connected":${connected}}`}
              </code>
            </GlassCard>
          </aside>
        </section>

        <div className="roof-screen__footer">
          <Button
            onClick={() => {
              void haptic("light");
              navigate("/dashboard");
            }}
            style={{
              background: "rgba(255,255,255,.08)",
              border: "1px solid rgba(255,255,255,.12)",
            }}
          >
            Back to Dashboard
          </Button>
        </div>
      </PageTransition>
    </main>
  );
}
