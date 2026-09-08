import {
  IconBolt,
  IconCloud,
  IconHome,
  IconHomeBolt,
  IconMusic,
  IconPlayerPause,
  IconPlayerPlay,
  IconSettings,
  IconSparkles,
  IconSun,
  IconTemperature,
} from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import useAutomation from "@/features/automation/hooks/useAutomation";
import { useAuth } from "@/features/auth/context/useAuth";
import useRoof from "@/features/roof/hooks/useRoof";
import Button from "@/shared/components/Button";
import PageTransition from "@/shared/components/PageTransition";
import "./DashboardScreen.css";

export default function DashboardScreen() {
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const { applyScene, scenes } = useAutomation();
  const { roof, moveRoof, stopRoof } = useRoof();

  const weatherStats = [
    {
      icon: IconTemperature,
      label: "Outdoor",
      value: `${roof.temperature}°`,
    },
    {
      icon: IconCloud,
      label: "Wind",
      value: `${roof.wind} km/h`,
    },
    {
      icon: IconSun,
      label: "UV",
      value: "Low",
    },
  ];

  return (
    <main className="premium-dashboard">
      <PageTransition>
        <header className="premium-dashboard__header">
          <div>
            <p>Good Evening</p>
            <h1>ATEA Control Center</h1>
            <span>{user?.email ?? "demo@atea.app"}</span>
          </div>
          <div className="premium-dashboard__connection">
            <span className={roof.connected ? "is-connected" : ""} />
            {roof.connected ? "Connected" : "Disconnected"}
          </div>
        </header>

        <section className="premium-dashboard__grid">
          <article
            className="dashboard-hero-card"
            onClick={() => navigate("/roof")}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                navigate("/roof");
              }
            }}
            role="button"
            tabIndex={0}
          >
            <div className="dashboard-hero-card__copy">
              <p>Motorized roof</p>
              <h2>{roof.position}% Open</h2>
              <span>
                {roof.moving
                  ? roof.direction === "opening"
                    ? "Opening"
                    : "Closing"
                  : "Ready"}
              </span>
            </div>
            <div className="dashboard-hero-card__meter">
              <div
                className="dashboard-hero-card__ring"
                style={{
                  background: `conic-gradient(#42d7ff ${roof.position * 3.6}deg, rgba(255,255,255,.08) 0deg)`,
                }}
              >
                <strong>{roof.position}%</strong>
              </div>
            </div>
            <div className="dashboard-hero-card__actions">
              <Button
                disabled={roof.moving || roof.rain}
                onClick={(event) => {
                  event.stopPropagation();
                  moveRoof(100);
                }}
              >
                Open
              </Button>
              <Button
                disabled={!roof.moving}
                onClick={(event) => {
                  event.stopPropagation();
                  stopRoof();
                }}
                style={{
                  background: "rgba(255,255,255,.08)",
                  border: "1px solid rgba(255,255,255,.12)",
                }}
              >
                Stop
              </Button>
            </div>
          </article>

          <article className="premium-card premium-card--weather">
            <div className="premium-card__title">
              <IconCloud size={20} stroke={1.8} />
              <h2>Weather</h2>
            </div>
            <div className="weather-summary">
              {weatherStats.map((stat) => {
                const Icon = stat.icon;

                return (
                  <div key={stat.label}>
                    <Icon size={20} stroke={1.8} />
                    <span>{stat.label}</span>
                    <strong>{stat.value}</strong>
                  </div>
                );
              })}
            </div>
          </article>

          <article className="premium-card premium-card--lighting">
            <div className="premium-card__title">
              <IconBolt size={20} stroke={1.8} />
              <h2>Lighting</h2>
            </div>
            <div className="lighting-control">
              <span>Deck wash</span>
              <button aria-label="Toggle lighting" type="button">
                <span />
              </button>
            </div>
            <div className="lighting-level">
              <span style={{ width: "74%" }} />
            </div>
            <p>74% brightness</p>
          </article>

          <article className="premium-card premium-card--music">
            <div className="premium-card__title">
              <IconMusic size={20} stroke={1.8} />
              <h2>Music</h2>
            </div>
            <div className="music-widget">
              <button aria-label="Play music" type="button">
                <IconPlayerPlay size={22} fill="currentColor" />
              </button>
              <div>
                <strong>Spotify</strong>
                <span>Outdoor Lounge</span>
              </div>
              <IconPlayerPause size={20} stroke={1.8} />
            </div>
          </article>

          <article className="premium-card premium-card--scenes">
            <div className="premium-card__title">
              <IconSparkles size={20} stroke={1.8} />
              <h2>Scenes</h2>
            </div>
            <div className="scene-grid">
              {scenes
                .filter((scene) => scene.favorite)
                .map((scene) => (
                  <button
                    key={scene.id}
                    onClick={() => applyScene(scene.id)}
                    type="button"
                  >
                    {scene.name}
                  </button>
                ))}
            </div>
          </article>
        </section>

        <nav className="dashboard-bottom-nav" aria-label="Primary navigation">
          <button className="is-active" type="button">
            <IconHome size={21} stroke={1.9} />
            Home
          </button>
          <button onClick={() => navigate("/roof")} type="button">
            <IconHomeBolt size={21} stroke={1.9} />
            Roof
          </button>
          <button onClick={() => navigate("/automation")} type="button">
            <IconSparkles size={21} stroke={1.9} />
            Scenes
          </button>
          <button
            onClick={() => {
              logout();
              navigate("/login");
            }}
            type="button"
          >
            <IconSettings size={21} stroke={1.9} />
            Logout
          </button>
        </nav>
      </PageTransition>
    </main>
  );
}
