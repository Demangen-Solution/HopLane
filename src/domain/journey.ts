import { distanceMeters } from "./routeEngine.ts";
import type { Coord } from "./routeEngine.ts";
export type JourneyStep = {
  id: string;
  kind: "walk" | "bus";
  target: Coord;
  label: string;
};
export type Journey = {
  id: string;
  steps: JourneyStep[];
  index: number;
  status: "planned" | "active" | "completed" | "cancelled";
  boarded: boolean;
  arrivalSamples: number;
  lastSampleAt: number | null;
  updatedAt: number;
};
export type Fix = Coord & { accuracy: number; at: number };
export function startJourney(
  id: string,
  steps: JourneyStep[],
  now: number,
): Journey {
  if (!steps.length) throw Error("Journey contains no steps");
  return {
    id,
    steps,
    index: 0,
    status: "active",
    boarded: false,
    arrivalSamples: 0,
    lastSampleAt: null,
    updatedAt: now,
  };
}
export function boardJourney(j: Journey, now: number): Journey {
  if (j.status !== "active" || j.steps[j.index]?.kind !== "bus") return j;
  return { ...j, boarded: true, updatedAt: now };
}
function advance(j: Journey, now: number): Journey {
  const index = j.index + 1;
  return {
    ...j,
    index,
    status: index >= j.steps.length ? "completed" : "active",
    boarded: false,
    arrivalSamples: 0,
    lastSampleAt: null,
    updatedAt: now,
  };
}
export function applyFix(j: Journey, fix: Fix, now: number): Journey {
  if (j.status !== "active") return j;
  const step = j.steps[j.index];
  if (
    !step ||
    !Number.isFinite(fix.at) ||
    fix.at > now + 2000 ||
    fix.at < now - 15000 ||
    !Number.isFinite(fix.accuracy) ||
    fix.accuracy < 0 ||
    fix.accuracy > 35 ||
    !Number.isFinite(fix.lat) ||
    !Number.isFinite(fix.lon) ||
    Math.abs(fix.lat) > 90 ||
    Math.abs(fix.lon) > 180
  )
    return j;
  if (step.kind === "bus" && !j.boarded) return j;
  if (j.lastSampleAt !== null && fix.at <= j.lastSampleAt + 1000) return j;
  const near =
    distanceMeters(fix, step.target) <= Math.max(35, fix.accuracy + 15);
  if (!near) return { ...j, arrivalSamples: 0, lastSampleAt: fix.at };
  const count = j.arrivalSamples + 1;
  if (count >= 2) return advance(j, now);
  return { ...j, arrivalSamples: count, lastSampleAt: fix.at };
}
export function cancelJourney(j: Journey, now: number): Journey {
  return j.status === "active"
    ? { ...j, status: "cancelled", updatedAt: now }
    : j;
}
