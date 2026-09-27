import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

// Short impacts only: never queue vibrations behind a fast dial gesture.
let lastTick = -Infinity;
export function controlTick() {
  const now = performance.now();
  if (now - lastTick < 35) return;
  lastTick = now;
  try {
    if (Capacitor.isNativePlatform()) {
      void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    } else {
      navigator.vibrate?.(8);
    }
  } catch { /* Feedback is optional on devices without a vibration motor. */ }
}

export function cancelControlTick() {
  try { if (!Capacitor.isNativePlatform()) navigator.vibrate?.(0); } catch {}
}
