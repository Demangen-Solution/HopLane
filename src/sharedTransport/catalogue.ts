export type SharedMode = "chingchi" | "shared-rickshaw";
export type SharedLeg =
  | { kind: "walk"; from: string; to: string; metres: number; minutes: number }
  | { kind: "ride"; mode: SharedMode; from: string; to: string; stops: string[]; farePkr: number; minutes: number; sourceUrl?: string };
export type SharedJourney = {
  id: string;
  origin: string;
  destination: string;
  source: "verified-static";
  sourceUrl?: string;
  verifiedAt?: string;
  expiresAt?: string;
  legs: SharedLeg[];
};
export type SharedPreference = "all" | SharedMode;

export const sharedModeName = (mode: SharedMode) =>
  mode === "chingchi" ? "Chingchi" : "Shared auto-rickshaw";

export function sharedTotals(journey: SharedJourney) {
  const rideLegs = journey.legs.filter(leg => leg.kind === "ride");
  return {
    farePkr: rideLegs.reduce((sum, leg) => sum + leg.farePkr, 0),
    minutes: journey.legs.reduce((sum, leg) => sum + leg.minutes, 0),
    walkMetres: journey.legs.reduce((sum, leg) => sum + (leg.kind === "walk" ? leg.metres : 0), 0),
    transfers: Math.max(0, rideLegs.length - 1),
  };
}
export function nextSharedStep(index: number, journey: SharedJourney): number {
  if (!Number.isInteger(index) || index < 0 || index > journey.legs.length) throw new Error("Invalid progress.");
  return Math.min(index + 1, journey.legs.length);
}
