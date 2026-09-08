import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import useRoof from "@/features/roof/hooks/useRoof";
import type { AutomationEvent, AutomationRule, ScenePreset } from "../types";
import { AutomationContext } from "./AutomationContext";

const initialRules: AutomationRule[] = [
  {
    id: "morning-open",
    title: "Morning open",
    detail: "Weekdays at 7:30 AM",
    enabled: true,
    type: "schedule",
  },
  {
    id: "rain-close",
    title: "Rain auto-close",
    detail: "Close immediately when rain is detected",
    enabled: true,
    type: "rain-auto-close",
  },
  {
    id: "wind-protect",
    title: "Wind protection",
    detail: "Close above 60 km/h, warn above 40 km/h",
    enabled: true,
    type: "wind-protection",
  },
  {
    id: "sunset-soft-close",
    title: "Sunset comfort",
    detail: "Move roof to 35% at sunset",
    enabled: false,
    type: "sunset",
  },
];

const initialScenes: ScenePreset[] = [
  {
    id: "morning",
    name: "Morning",
    roofPosition: 70,
    lighting: 20,
    music: "Off",
    favorite: true,
  },
  {
    id: "entertain",
    name: "Entertain",
    roofPosition: 55,
    lighting: 78,
    music: "Outdoor Lounge",
    favorite: true,
  },
  {
    id: "storm",
    name: "Storm",
    roofPosition: 0,
    lighting: 45,
    music: "Off",
    favorite: false,
  },
  {
    id: "night",
    name: "Night",
    roofPosition: 20,
    lighting: 12,
    music: "Ambient",
    favorite: true,
  },
];

const createEvent = (
  message: string,
  tone: AutomationEvent["tone"] = "info",
): AutomationEvent => ({
  id: crypto.randomUUID(),
  message,
  tone,
});

export function AutomationProvider({ children }: { children: ReactNode }) {
  const { moveRoof, roof } = useRoof();
  const [rules, setRules] = useState(initialRules);
  const [scenes, setScenes] = useState(initialScenes);
  const [events, setEvents] = useState<AutomationEvent[]>([
    createEvent("Automation engine online", "success"),
  ]);

  const addEvent = (
    message: string,
    tone: AutomationEvent["tone"] = "info",
  ) => {
    setEvents((current) =>
      [createEvent(message, tone), ...current].slice(0, 5),
    );
  };

  useEffect(() => {
    const rainAutoCloseEnabled = rules.some(
      (rule) => rule.type === "rain-auto-close" && rule.enabled,
    );

    if (roof.rain && roof.position > 0 && rainAutoCloseEnabled) {
      moveRoof(0);
      addEvent("Rain detected. Closing roof.", "danger");
    }
  }, [moveRoof, roof.position, roof.rain, rules]);

  useEffect(() => {
    const windProtectionEnabled = rules.some(
      (rule) => rule.type === "wind-protection" && rule.enabled,
    );

    if (roof.wind > 60 && roof.position > 0 && windProtectionEnabled) {
      moveRoof(0);
      addEvent("High wind protection triggered.", "danger");
      return;
    }

    if (roof.wind > 40 && windProtectionEnabled) {
      addEvent("Wind caution active.", "warning");
    }
  }, [moveRoof, roof.position, roof.wind, rules]);

  const value = useMemo(
    () => ({
      events,
      rules,
      scenes,
      applyScene: (sceneId: string) => {
        const scene = scenes.find((item) => item.id === sceneId);

        if (!scene) {
          return;
        }

        moveRoof(scene.roofPosition);
        addEvent(`${scene.name} scene applied.`, "success");
      },
      toggleRule: (ruleId: string) => {
        setRules((current) =>
          current.map((rule) =>
            rule.id === ruleId
              ? {
                  ...rule,
                  enabled: !rule.enabled,
                }
              : rule,
          ),
        );
      },
      toggleSceneFavorite: (sceneId: string) => {
        setScenes((current) =>
          current.map((scene) =>
            scene.id === sceneId
              ? {
                  ...scene,
                  favorite: !scene.favorite,
                }
              : scene,
          ),
        );
      },
    }),
    [events, moveRoof, rules, scenes],
  );

  return (
    <AutomationContext.Provider value={value}>
      {children}
    </AutomationContext.Provider>
  );
}
