// Device position is authoritative. A target is never a position measurement.
export function roofPosition(zone) {
  if (!zone) return null;
  const measured = Number.isFinite(zone.feedback);
  const value = measured ? zone.feedback : Number.isFinite(zone.position) ? zone.position : !zone.moving ? zone.angle : null;
  if (!Number.isFinite(value)) return null;
  return { angle: Math.max(0, Math.min(160, value)), estimated: !measured, moving: Boolean(zone.moving) };
}
