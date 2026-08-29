import { IconBolt } from "@tabler/icons-react";
import Card from "@/shared/components/Card/Card";

export default function LightingCard() {
  const lightingLevel = 74;

  return (
    <Card className="premium-card premium-card--lighting">
      <div className="premium-card__title">
        <IconBolt size={20} stroke={1.8} />
        <h2>Lighting</h2>
      </div>
      <div className="lighting-control">
        <span>Deck wash</span>
        <button aria-label="Toggle lighting" type="button">
          <span style={{ marginLeft: lightingLevel > 0 ? "auto" : 0 }} />
        </button>
      </div>
      <div className="lighting-level">
        <span style={{ width: `${lightingLevel}%` }} />
      </div>
      <p>{lightingLevel}% brightness</p>
    </Card>
  );
}
