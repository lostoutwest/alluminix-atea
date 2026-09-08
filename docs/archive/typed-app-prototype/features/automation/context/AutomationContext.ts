import { createContext } from "react";
import type { AutomationEvent, AutomationRule, ScenePreset } from "../types";

export type AutomationContextType = {
  events: AutomationEvent[];
  rules: AutomationRule[];
  scenes: ScenePreset[];
  applyScene: (sceneId: string) => void;
  toggleRule: (ruleId: string) => void;
  toggleSceneFavorite: (sceneId: string) => void;
};

export const AutomationContext = createContext<AutomationContextType | null>(
  null,
);
