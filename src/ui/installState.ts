/** Whether to offer the Android app, worked out from plain facts so it can be tested. */
export type InstallFacts = {
  userAgent: string;
  installed: boolean;
  dismissedAt: number;
  now: number;
};
const QUIET_MS = 3 * 24 * 60 * 60 * 1000;
export function offerAndroidApp(f: InstallFacts): boolean {
  if (f.installed || !/Android/i.test(f.userAgent)) return false;
  return !(f.dismissedAt > 0 && f.now - f.dismissedAt < QUIET_MS);
}
