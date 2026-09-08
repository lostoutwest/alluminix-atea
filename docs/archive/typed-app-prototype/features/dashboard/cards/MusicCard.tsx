import {
  IconMusic,
  IconPlayerPause,
  IconPlayerPlay,
} from "@tabler/icons-react";
import Card from "@/shared/components/Card/Card";

export default function MusicCard() {
  const musicTitle = "Spotify";
  const musicSubtitle = "Outdoor Lounge";

  return (
    <Card className="premium-card premium-card--music">
      <div className="premium-card__title">
        <IconMusic size={20} stroke={1.8} />
        <h2>Music</h2>
      </div>
      <div className="music-widget">
        <button aria-label="Play music" type="button">
          <IconPlayerPlay size={22} fill="currentColor" />
        </button>
        <div>
          <strong>{musicTitle}</strong>
          <span>{musicSubtitle}</span>
        </div>
        <IconPlayerPause size={20} stroke={1.8} />
      </div>
    </Card>
  );
}
