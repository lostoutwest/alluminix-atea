import {
  IconHome,
  IconHomeBolt,
  IconSettings,
  IconSparkles,
} from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import LightingCard from "@/features/dashboard/cards/LightingCard";
import MusicCard from "@/features/dashboard/cards/MusicCard";
import RoofCard from "@/features/dashboard/cards/RoofCard";
import SceneCard from "@/features/dashboard/cards/SceneCard";
import WeatherCard from "@/features/dashboard/cards/WeatherCard";
import PageTransition from "@/shared/components/PageTransition";
import { useAppStore } from "@/shared/store/appStore";
import "./screens/DashboardScreen.css";

export default function DashboardScreen() {
  const navigate = useNavigate();
  const greeting = useAppStore((state) => state.user.name);
  const userName = useAppStore((state) => state.user.name);
  const connected = useAppStore((state) => state.connection.connected);

  return (
    <main className="premium-dashboard">
      <PageTransition>
        <header className="premium-dashboard__header">
          <div>
            <p>{greeting}</p>
            <h1>{userName}</h1>
            <span>Smart roof control</span>
          </div>
          <div className="premium-dashboard__connection">
            <span className={connected ? "is-connected" : ""} />
            {connected ? "Connected" : "Disconnected"}
          </div>
        </header>

        <section className="premium-dashboard__grid">
          <RoofCard onNavigate={() => navigate("/roof")} />
          <WeatherCard />
          <LightingCard />
          <MusicCard />
          <SceneCard />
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
            Schedule
          </button>
          <button onClick={() => navigate("/dashboard")} type="button">
            <IconSettings size={21} stroke={1.9} />
            Settings
          </button>
        </nav>
      </PageTransition>
    </main>
  );
}
