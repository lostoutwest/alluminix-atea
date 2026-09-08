import { IconSparkles } from "@tabler/icons-react";
import Card from "@/shared/components/Card/Card";

export default function SceneCard() {
  const sceneName = "Sunset Glow";

  return (
    <Card className="premium-card premium-card--scenes">
      <div className="premium-card__title">
        <IconSparkles size={20} stroke={1.8} />
        <h2>Scenes</h2>
      </div>
      <div className="scene-grid">
        <button type="button">{sceneName}</button>
        <button type="button">Night Mode</button>
      </div>
    </Card>
  );
}
