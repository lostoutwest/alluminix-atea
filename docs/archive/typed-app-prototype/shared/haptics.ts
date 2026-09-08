import { Haptics, ImpactStyle } from "@capacitor/haptics";

export type HapticTone = "light" | "medium" | "heavy" | "selection";

export async function haptic(tone: HapticTone = "light") {
  try {
    if (tone === "selection") {
      await Haptics.selectionChanged();
    } else {
      const style =
        tone === "heavy"
          ? ImpactStyle.Heavy
          : tone === "medium"
            ? ImpactStyle.Medium
            : ImpactStyle.Light;
      await Haptics.impact({ style });
    }
    return;
  } catch {
    // Browser/PWA fallback for development and unsupported platforms.
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(tone === "heavy" ? 24 : tone === "medium" ? 16 : 8);
    }
  }
}
