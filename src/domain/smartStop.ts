export type WaitIntent = {
  id: string;
  passengerId: string;
  legId: string;
  routeId: string;
  stopId: string;
  direction: string;
  vehicleId: string | null;
  expiresAt: number;
  state: "waiting" | "boarded" | "cancelled";
};
export type Vehicle = {
  id: string;
  routeId: string;
  direction: string;
  upcomingStopIds: string[];
  verified: boolean;
  fresh: boolean;
};
export function upsertWaiting(
  all: WaitIntent[],
  intent: WaitIntent,
  now: number,
): WaitIntent[] {
  if (
    intent.state !== "waiting" ||
    intent.expiresAt <= now ||
    intent.expiresAt > now + 30 * 60000
  )
    throw new Error("Invalid waiting intent");
  const existing = all.find(
    (x) =>
      x.passengerId === intent.passengerId &&
      x.legId === intent.legId &&
      x.state === "boarded",
  );
  if (existing) return all;
  return [
    ...all.filter(
      (x) =>
        !(
          x.passengerId === intent.passengerId &&
          x.legId === intent.legId &&
          x.state === "waiting"
        ),
    ),
    intent,
  ];
}
export function waitingCount(
  all: WaitIntent[],
  bus: Vehicle,
  stopId: string,
  now: number,
): number {
  if (!bus.verified || !bus.fresh || !bus.upcomingStopIds.includes(stopId))
    return 0;
  return new Set(
    all
      .filter(
        (x) =>
          x.state === "waiting" &&
          x.expiresAt > now &&
          x.routeId === bus.routeId &&
          x.direction === bus.direction &&
          x.stopId === stopId &&
          (x.vehicleId === null || x.vehicleId === bus.id),
      )
      .map((x) => x.passengerId),
  ).size;
}
export function confirmBoarding(
  all: WaitIntent[],
  passengerId: string,
  legId: string,
  bus: Vehicle,
  now: number,
): WaitIntent[] {
  if (!bus.verified || !bus.fresh) throw new Error("Bus unavailable");
  const active = all.find(
    (x) =>
      x.passengerId === passengerId &&
      x.legId === legId &&
      x.state === "waiting" &&
      x.expiresAt > now,
  );
  if (!active) {
    if (
      all.some(
        (x) =>
          x.passengerId === passengerId &&
          x.legId === legId &&
          x.state === "boarded" &&
          x.vehicleId === bus.id,
      )
    )
      return all;
    throw new Error("No active wait");
  }
  if (
    active.routeId !== bus.routeId ||
    active.direction !== bus.direction ||
    !bus.upcomingStopIds.includes(active.stopId) ||
    (active.vehicleId !== null && active.vehicleId !== bus.id)
  )
    throw new Error("Wrong bus");
  return all.map((x) =>
    x.passengerId === passengerId && x.legId === legId && x.state === "waiting"
      ? { ...x, vehicleId: bus.id, state: "boarded" }
      : x,
  );
}
export function cancelWait(
  all: WaitIntent[],
  passengerId: string,
  legId: string,
): WaitIntent[] {
  return all.map((x) =>
    x.passengerId === passengerId && x.legId === legId && x.state === "waiting"
      ? { ...x, state: "cancelled" }
      : x,
  );
}
