export type AutomationRuleType =
  "schedule" | "rain-auto-close" | "wind-protection" | "sunrise" | "sunset";

export type AutomationRule = {
  id: string;
  title: string;
  detail: string;
  enabled: boolean;
  type: AutomationRuleType;
};

export type ScenePreset = {
  id: string;
  name: string;
  roofPosition: number;
  lighting: number;
  music: string;
  favorite: boolean;
};

export type AutomationEvent = {
  id: string;
  message: string;
  tone: "info" | "success" | "warning" | "danger";
};
