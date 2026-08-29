import {
  IconBluetooth,
  IconCloudRain,
  IconTemperature,
  IconWind,
} from "@tabler/icons-react";
import type { RoofState } from "../types";
import "./RoofStatus.css";

const getWindTone = (wind: number) => {
  if (wind > 60) {
    return "danger";
  }

  if (wind > 40) {
    return "warning";
  }

  return "safe";
};

export default function RoofTelemetry({
  connected,
  rain,
  signal,
  temperature,
  wind,
}: {
  connected: RoofState["connected"];
  rain: RoofState["rain"];
  signal: RoofState["signal"];
  temperature: RoofState["temperature"];
  wind: RoofState["wind"];
}) {
  const windTone = getWindTone(wind);

  return (
    <div className="roof-status">
      <div
        className={
          rain
            ? "roof-status__item roof-status__item--danger"
            : "roof-status__item"
        }
      >
        <IconCloudRain size={19} stroke={1.8} />
        <span>Rain</span>
        <strong>{rain ? "LOCKED" : "Safe"}</strong>
      </div>
      <div className={`roof-status__item roof-status__item--${windTone}`}>
        <IconWind size={19} stroke={1.8} />
        <span>Wind</span>
        <strong>{wind} km/h</strong>
      </div>
      <div className="roof-status__item">
        <IconTemperature size={19} stroke={1.8} />
        <span>Temp</span>
        <strong>{temperature}°</strong>
      </div>
      <div
        className={
          connected
            ? "roof-status__item"
            : "roof-status__item roof-status__item--muted"
        }
      >
        <IconBluetooth size={19} stroke={1.8} />
        <span>Signal</span>
        <strong>{connected ? `${signal}%` : "Offline"}</strong>
      </div>
    </div>
  );
}
