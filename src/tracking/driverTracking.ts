// Web/unsupported platforms intentionally do not start driver tracking.
// Expo resolves the corresponding .native.ts module on Android/iOS.
import type { TrackingAuth } from "./rpc";
import type { Shift } from "./position";
export type StartTracking = {
  vehicleId: string;
  auth: TrackingAuth;
  consent: boolean;
};
export async function startDriverTracking(
  _input: StartTracking,
): Promise<Shift> {
  throw new Error("Background bus tracking requires the installed native app.");
}
export async function updateTrackingAuth(_auth: TrackingAuth): Promise<void> {}
export async function stopDriverTracking(): Promise<void> {}
export async function trackingStatus(): Promise<{
  active: boolean;
  expiresAt: number | null;
  lastSentAt: number | null;
  error: string | null;
}> {
  return {
    active: false,
    expiresAt: null,
    lastSentAt: null,
    error: "Native tracking is unavailable on web.",
  };
}
