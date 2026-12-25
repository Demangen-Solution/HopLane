// Web/unsupported platforms intentionally do not start driver tracking.
// Expo resolves the corresponding .native.ts module on Android/iOS.
import type { TrackingAuth } from "./rpc";
import type { Shift } from "./position";
import type { Upcoming } from "./upcoming";
export type StartTracking = {
  vehicleId: string;
  ownerId: string;
  auth: TrackingAuth;
  consent: boolean;
};
export async function startDriverTracking(
  _input: StartTracking,
): Promise<Shift> {
  throw new Error("Background bus tracking requires the installed native app.");
}
export async function updateTrackingAuth(_auth: TrackingAuth, _ownerId: string): Promise<void> {}
export async function stopDriverTracking(): Promise<void> {}
export async function setParkedStop(_stopId: string | null): Promise<void> {
  throw new Error("Native tracking is unavailable on web.");
}
export async function trackingStatus(): Promise<{
  active: boolean;
  expiresAt: number | null;
  vehicleId: string | null;
  lastSentAt: number | null;
  error: string | null;
  upcoming: Upcoming | null;
  voiceLastAttemptAt: number | null;
}> {
  return {
    active: false,
    expiresAt: null,
    vehicleId: null,
    lastSentAt: null,
    error: "Tracking needs the HopLane Android app. This page can't track a bus.",
    upcoming: null,
    voiceLastAttemptAt: null,
  };
}
