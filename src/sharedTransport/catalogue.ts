export type SharedMode = "chingchi" | "shared-rickshaw";
export type SharedLeg =
  | { kind: "walk"; from: string; to: string; metres: number; minutes: number }
  | { kind: "ride"; mode: SharedMode; from: string; to: string; stops: string[]; farePkr: number; minutes: number; sourceUrl?: string };
export type SharedJourney = {
  id: string;
  origin: string;
  destination: string;
  source: "synthetic-demo" | "verified-static";
  sourceUrl?: string;
  verifiedAt?: string;
  expiresAt?: string;
  legs: SharedLeg[];
};
export type SharedPreference = "all" | SharedMode;

export const sharedModeName = (mode: SharedMode) =>
  mode === "chingchi" ? "Chingchi" : "Shared auto-rickshaw";

// The user supplied these neighbourhood names as an example. All stops,
// services, timings and fares below are intentionally invented demo values;
// they must not be represented as an actual Karachi journey.
const origin = "Lyari Machi Market";
const destination = "Lasbela";
const start: SharedLeg = { kind: "walk", from: origin, to: "Demo boarding point A", metres: 120, minutes: 3 };
const transfer: SharedLeg = { kind: "walk", from: "Ranchore Line demo drop-off", to: "Ranchore Line demo pickup", metres: 100, minutes: 2 };
const finish: SharedLeg = { kind: "walk", from: "Lasbela demo stop", to: destination, metres: 180, minutes: 4 };
function ride(mode: SharedMode, first: boolean): SharedLeg {
  return {
    kind: "ride", mode,
    from: first ? "Demo boarding point A" : "Ranchore Line demo pickup",
    to: first ? "Ranchore Line demo drop-off" : "Lasbela demo stop",
    stops: first ? ["Demo intermediate stop 1"] : ["Demo intermediate stop 2"],
    farePkr: mode === "chingchi" ? (first ? 40 : 50) : (first ? 50 : 60),
    minutes: mode === "chingchi" ? (first ? 16 : 18) : (first ? 14 : 16),
  };
}
export const sharedJourneys: readonly SharedJourney[] = (["chingchi", "shared-rickshaw"] as const).flatMap(first =>
  (["chingchi", "shared-rickshaw"] as const).map(second => ({
    id: first + "-" + second, origin, destination, source: "synthetic-demo" as const,
    legs: [start, ride(first, true), transfer, ride(second, false), finish]
  }))
);

export function sharedTotals(journey: SharedJourney) {
  const rideLegs = journey.legs.filter(leg => leg.kind === "ride");
  return {
    farePkr: rideLegs.reduce((sum, leg) => sum + leg.farePkr, 0),
    minutes: journey.legs.reduce((sum, leg) => sum + leg.minutes, 0),
    walkMetres: journey.legs.reduce((sum, leg) => sum + (leg.kind === "walk" ? leg.metres : 0), 0),
    transfers: Math.max(0, rideLegs.length - 1),
  };
}
function normalize(text: string) { return text.trim().toLowerCase().replace(/\s+/g, " "); }
export function findSharedJourneys(from: string, to: string, mode: SharedPreference): SharedJourney[] {
  if (!from.trim() || !to.trim()) return [];
  return sharedJourneys.filter(journey =>
    normalize(from) === normalize(journey.origin) &&
    normalize(to) === normalize(journey.destination) &&
    (mode === "all" || journey.legs.every(leg => leg.kind === "walk" || leg.mode === mode))
  ).sort((a,b) => sharedTotals(a).farePkr - sharedTotals(b).farePkr);
}
export function nextSharedStep(index: number, journey: SharedJourney): number {
  if (!Number.isInteger(index) || index < 0 || index > journey.legs.length) throw new Error("Invalid progress.");
  return Math.min(index + 1, journey.legs.length);
}
