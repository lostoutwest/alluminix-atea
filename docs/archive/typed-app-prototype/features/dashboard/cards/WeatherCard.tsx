import { IconCloud, IconSun, IconTemperature } from "@tabler/icons-react";
import Card from "@/shared/components/Card/Card";
import { useAppStore } from "@/shared/store/appStore";

export default function WeatherCard() {
  const temperature = useAppStore((state) => state.weather.temperature);
  const wind = useAppStore((state) => state.weather.wind);
  const rain = useAppStore((state) => state.weather.rain);

  return (
    <Card className="premium-card premium-card--weather">
      <div className="premium-card__title">
        <IconCloud size={20} stroke={1.8} />
        <h2>Weather</h2>
      </div>
      <div className="weather-summary">
        <div>
          <IconTemperature size={20} stroke={1.8} />
          <span>Outdoor</span>
          <strong>{temperature}°</strong>
        </div>
        <div>
          <IconSun size={20} stroke={1.8} />
          <span>Wind</span>
          <strong>{wind} km/h</strong>
        </div>
        <div>
          <IconCloud size={20} stroke={1.8} />
          <span>Rain</span>
          <strong>{rain ? "Active" : "Clear"}</strong>
        </div>
      </div>
    </Card>
  );
}
