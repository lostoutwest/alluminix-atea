import {
  IconArrowLeft,
  IconCalendarClock,
  IconCloudRain,
  IconSparkles,
  IconStar,
  IconSunset2,
  IconWind,
} from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import useRoof from "@/features/roof/hooks/useRoof";
import Button from "@/shared/components/Button";
import GlassCard from "@/shared/components/GlassCard";
import PageTransition from "@/shared/components/PageTransition";
import useAutomation from "../hooks/useAutomation";
import "./AutomationScreen.css";

const getRuleIcon = (type: string) => {
  if (type === "rain-auto-close") {
    return IconCloudRain;
  }

  if (type === "wind-protection") {
    return IconWind;
  }

  if (type === "sunset") {
    return IconSunset2;
  }

  return IconCalendarClock;
};

export default function AutomationScreen() {
  const navigate = useNavigate();
  const { events, rules, scenes, applyScene, toggleRule, toggleSceneFavorite } =
    useAutomation();
  const { roof, simulateEnvironment } = useRoof();

  return (
    <main className="automation-screen">
      <PageTransition>
        <header className="automation-screen__header">
          <button
            aria-label="Back to dashboard"
            className="automation-screen__back"
            onClick={() => navigate("/dashboard")}
            type="button"
          >
            <IconArrowLeft size={20} stroke={1.9} />
          </button>
          <div>
            <p>ATEA Automation</p>
            <h1>Schedules & Scenes</h1>
          </div>
        </header>

        <section className="automation-screen__grid">
          <GlassCard className="automation-panel automation-panel--wide">
            <div className="automation-panel__title">
              <IconCalendarClock size={22} stroke={1.8} />
              <h2>Automation Rules</h2>
            </div>

            <div className="automation-rule-list">
              {rules.map((rule) => {
                const Icon = getRuleIcon(rule.type);

                return (
                  <article key={rule.id} className="automation-rule">
                    <Icon size={22} stroke={1.8} />
                    <div>
                      <h3>{rule.title}</h3>
                      <p>{rule.detail}</p>
                    </div>
                    <button
                      className={rule.enabled ? "is-enabled" : ""}
                      onClick={() => toggleRule(rule.id)}
                      type="button"
                    >
                      <span />
                    </button>
                  </article>
                );
              })}
            </div>
          </GlassCard>

          <GlassCard className="automation-panel">
            <div className="automation-panel__title">
              <IconSparkles size={22} stroke={1.8} />
              <h2>Favorite Scenes</h2>
            </div>

            <div className="automation-scene-grid">
              {scenes.map((scene) => (
                <article key={scene.id} className="automation-scene">
                  <button
                    aria-label={`${scene.favorite ? "Remove" : "Add"} ${scene.name} favorite`}
                    className={scene.favorite ? "is-favorite" : ""}
                    onClick={() => toggleSceneFavorite(scene.id)}
                    type="button"
                  >
                    <IconStar size={18} stroke={1.8} />
                  </button>
                  <h3>{scene.name}</h3>
                  <p>Roof {scene.roofPosition}%</p>
                  <span>{scene.lighting}% lighting</span>
                  <Button onClick={() => applyScene(scene.id)}>Apply</Button>
                </article>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="automation-panel">
            <div className="automation-panel__title">
              <IconWind size={22} stroke={1.8} />
              <h2>Safety Simulator</h2>
            </div>

            <div className="automation-simulator">
              <label>
                Rain sensor
                <button
                  className={roof.rain ? "is-danger" : ""}
                  onClick={() => simulateEnvironment({ rain: !roof.rain })}
                  type="button"
                >
                  {roof.rain ? "Rain detected" : "Dry"}
                </button>
              </label>

              <label>
                Wind speed
                <input
                  max={80}
                  min={0}
                  onChange={(event) =>
                    simulateEnvironment({ wind: Number(event.target.value) })
                  }
                  type="range"
                  value={roof.wind}
                />
                <strong>{roof.wind} km/h</strong>
              </label>

              <label>
                Temperature
                <input
                  max={38}
                  min={5}
                  onChange={(event) =>
                    simulateEnvironment({
                      temperature: Number(event.target.value),
                    })
                  }
                  type="range"
                  value={roof.temperature}
                />
                <strong>{roof.temperature}°</strong>
              </label>
            </div>
          </GlassCard>

          <GlassCard className="automation-panel automation-panel--events">
            <div className="automation-panel__title">
              <IconCloudRain size={22} stroke={1.8} />
              <h2>Activity</h2>
            </div>

            <div className="automation-events">
              {events.map((event) => (
                <div
                  className={`automation-event automation-event--${event.tone}`}
                  key={event.id}
                >
                  {event.message}
                </div>
              ))}
            </div>
          </GlassCard>
        </section>
      </PageTransition>
    </main>
  );
}
