export type Sample = {
  at: number;
  distanceAlongMeters: number;
  accuracyMeters: number;
};
export type Eta = {
  status: "live" | "stale" | "unavailable";
  estimatedMinutes: number | null;
  lastUpdatedAt: number | null;
  remainingMeters: number | null;
};
export function estimateEta(
  samples: Sample[],
  stopDistance: number,
  now: number,
  intermediateStops: number,
  defaultSpeed = 5,
): Eta {
  const valid = samples
    .filter(
      (s) =>
        Number.isFinite(s.at) &&
        s.at <= now + 5000 &&
        Number.isFinite(s.distanceAlongMeters) &&
        s.distanceAlongMeters >= 0 &&
        Number.isFinite(s.accuracyMeters) &&
        s.accuracyMeters <= 60 &&
        s.accuracyMeters >= 0,
    )
    .sort((a, b) => a.at - b.at);
  const last = valid.at(-1);
  if (!last || !Number.isFinite(stopDistance) || stopDistance < 0)
    return {
      status: "unavailable",
      estimatedMinutes: null,
      lastUpdatedAt: null,
      remainingMeters: null,
    };
  const remaining = stopDistance - last.distanceAlongMeters;
  const age = now - last.at;
  if (remaining < -25)
    return {
      status: "unavailable",
      estimatedMinutes: null,
      lastUpdatedAt: last.at,
      remainingMeters: null,
    };
  if (age > 60000)
    return {
      status: "stale",
      estimatedMinutes: null,
      lastUpdatedAt: last.at,
      remainingMeters: Math.max(0, remaining),
    };
  const recent = valid.filter((s) => last.at - s.at <= 120000);
  const speeds: number[] = [];
  for (let i = 1; i < recent.length; i++) {
    const dt = (recent[i].at - recent[i - 1].at) / 1000;
    const d = recent[i].distanceAlongMeters - recent[i - 1].distanceAlongMeters;
    if (dt >= 3 && d >= 0 && d / dt <= 30) speeds.push(d / dt);
  }
  speeds.sort((a, b) => a - b);
  const measured = speeds.length
    ? speeds[Math.floor(speeds.length / 2)]
    : defaultSpeed;
  const speed = Math.max(
    1,
    Math.min(20, Number.isFinite(measured) ? measured : 5),
  );
  const dwell = Math.max(0, Math.min(30, Math.floor(intermediateStops))) * 20;
  const seconds = Math.max(0, remaining) / speed + dwell;
  return {
    status: "live",
    estimatedMinutes: Math.ceil(seconds / 60),
    lastUpdatedAt: last.at,
    remainingMeters: Math.max(0, remaining),
  };
}
