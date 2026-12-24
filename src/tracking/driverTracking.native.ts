import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import * as SecureStore from "expo-secure-store";
import * as Speech from "expo-speech";
import { speakUrdu } from "../voice/speak";
import {
  freshUpcoming,
  nextVoice,
  onDeviceClock,
  parseUpcoming,
  type Upcoming,
  type VoiceState,
} from "./upcoming";
import { AppState, PermissionsAndroid, Platform } from "react-native";
import type { StartTracking } from "./driverTracking";
import {
  latestFresh,
  shiftActive,
  trackingOwnerMatches,
  type Position,
  type Shift,
} from "./position";
import {
  publishPosition,
  readShiftLease,
  trackingRpc,
  RpcError,
  endsShift,
  type TrackingAuth,
} from "./rpc";
import { withRenewedAuth } from "./renewAuth";
import { supabase } from "../auth/client";

const sessionSource = supabase
  ? {
      getSession: () => supabase!.auth.getSession(),
      refreshSession: () => supabase!.auth.refreshSession(),
    }
  : null;
const TASK = "hoplane-driver-tracking-v1";
const STORAGE = "hoplane-driver-shift-v1";
type Stored = {
  shift: Shift;
  ownerId?: string;
  active: boolean;
  auth: TrackingAuth;
  queued: Position | null;
  lastSentAt: number | null;
  error: string | null;
  vehicleId?: string;
  upcoming?: Upcoming | null;
  voice?: VoiceState;
  voiceLastAttemptAt?: number | null;
  manualStop?: string | null;
};
async function load(): Promise<Stored | null> {
  const raw = await SecureStore.getItemAsync(STORAGE);
  return raw ? (JSON.parse(raw) as Stored) : null;
}
const save = (v: Stored) =>
  SecureStore.setItemAsync(STORAGE, JSON.stringify(v));
const clear = () => SecureStore.deleteItemAsync(STORAGE);

let serial = Promise.resolve();
function serialized<T>(work: () => Promise<T>): Promise<T> {
  const result = serial.then(work);
  serial = result.then(
    () => {},
    () => {},
  );
  return result;
}
async function stopOS() {
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) {
    await Location.stopLocationUpdatesAsync(TASK);
  }
}
async function endSession(session: Stored | null) {
  // Invalidate first so even callbacks queued by the OS cannot publish again.
  if (session)
    await save({
      ...session,
      active: false,
      queued: null,
      error: "Shift stopped locally; server confirmation pending.",
    });
  else await clear();
  await stopOS();
  try {
    await Speech.stop();
  } catch {}
  if (session) {
    await trackingRpc(session.auth, "stop_bus_shift", {
      p_shift: session.shift.id,
    });
    await clear();
  }
}
// Stop and remove old local credentials even when the old server lease cannot
// be ended with its expired token. Server expiry still applies to that lease.
async function discardForeignShift(session: Stored) {
  try {
    await endSession(session);
  } catch {
    await stopOS();
    await clear();
  }
}
async function updateUpcoming(s: Stored): Promise<Stored> {
  // Only after an authenticated fresh GPS publish. A voice-data outage never
  // turns a successful position upload into a GPS failure.
  let upcoming: Upcoming | null = null;
  try {
    const requestedAt = Date.now();
    upcoming = parseUpcoming(
      await trackingRpc(
        s.auth,
        "get_driver_upcoming_stop",
        { p_shift: s.shift.id, p_manual_stop: s.manualStop ?? null },
        4000,
      ),
      s.shift.id,
    );
    upcoming = onDeviceClock(upcoming, requestedAt, Date.now());
  } catch {}
  if (!freshUpcoming(upcoming, Date.now())) upcoming = null;
  const decision = nextVoice(s.voice, upcoming, Date.now());
  const next = {
    ...s,
    upcoming,
    voice: decision.state,
    manualStop: upcoming?.mode === "parked" ? (s.manualStop ?? null) : null,
  };
  // Persist deduplication before audio attempt. No overlapping or queued utterances.
  await save(next);
  if (decision.phrase) {
    try {
      if (
        !(await Promise.race([
          Speech.isSpeakingAsync(),
          new Promise<boolean>((resolve) =>
            setTimeout(() => resolve(true), 1000),
          ),
        ]))
      ) {
        const attempt = Date.now();
        if (await speakUrdu(decision.phrase)) {
          next.voiceLastAttemptAt = attempt;
          await save(next);
        }
      }
    } catch {
      /* Speech availability when locked/backgrounded depends on the native device. */
    }
  }
  return next;
}
function positionOf(location: Location.LocationObject): Position | null {
  const { latitude, longitude, accuracy, speed, heading } = location.coords;
  if (accuracy === null) return null;
  return {
    lat: latitude,
    lon: longitude,
    accuracy,
    speed: speed ?? null,
    heading: heading ?? null,
    observedAt: location.timestamp,
  };
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(
  TASK,
  async ({ data, error }) => {
    await serialized(async () => {
      const s = await load();
      if (s && !trackingOwnerMatches(s.ownerId, s.ownerId)) {
        try { await discardForeignShift(s); } catch {}
        return;
      }
      if (!s || !s.active || !shiftActive(s.shift, Date.now())) {
        try {
          await endSession(s);
        } catch {
          /* OS stop attempted; expiry is enforced server-side */
        }
        return;
      }
      if (error) {
        await save({
          ...s,
          error: "GPS unavailable. Last known position is not live.",
          upcoming: null,
          voice: nextVoice(s.voice, null, Date.now()).state,
        });
        return;
      }
      const queued = latestFresh(
        [s.queued, ...(data?.locations ?? []).map(positionOf)],
        Date.now(),
      );
      if (!queued) {
        await save({
          ...s,
          queued: null,
          upcoming: null,
          voice: nextVoice(s.voice, null, Date.now()).state,
        });
        return;
      }
      // Only one recent observation, never a backlog of stale driver locations.
      await save({ ...s, queued });
      try {
        const { auth, result: published } = await withRenewedAuth(
          s.auth,
          s.ownerId,
          sessionSource,
          (current) => publishPosition(current, s.shift.id, queued),
        );
        const next = {
          ...s,
          auth,
          queued: null,
          lastSentAt: queued.observedAt,
          error: null,
        };
        await save(next);
        if (published)
          try {
            await updateUpcoming(next);
          } catch {
            /* GPS upload already succeeded. */
          }
      } catch (e) {
        if (endsShift(e)) {
          // Authorization or shift can no longer be proven: stop collecting.
          try {
            await endSession(s);
          } catch {
            /* retry stop in foreground with refreshed auth */
          }
        } else {
          const rejected = e instanceof RpcError && e.invalidPosition;
          await save({
            ...s,
            queued: rejected ? null : queued,
            error: rejected
              ? "GPS sample rejected. Check automatic date and time; tracking continues."
              : "Connection interrupted; latest fresh position will retry.",
            upcoming: null,
            voice: nextVoice(s.voice, null, Date.now()).state,
          });
        }
      }
    });
  },
);

export function startDriverTracking(input: StartTracking): Promise<Shift> {
  return serialized(async () => {
    if (!trackingOwnerMatches(input.ownerId, input.ownerId) || !input.consent || AppState.currentState !== "active") {
      throw new Error(
        "Approve location sharing and start tracking while the app is open.",
      );
    }
    if (!(await TaskManager.isAvailableAsync())) {
      throw new Error(
        "Install the native development build to enable background tracking.",
      );
    }
    let existing = await load();
    if (existing && !trackingOwnerMatches(existing.ownerId, input.ownerId)) {
      await discardForeignShift(existing);
      existing = null;
    }
    if (existing?.active && shiftActive(existing.shift, Date.now())) {
      throw new Error("Stop the current shift before starting another.");
    }
    if (existing) await endSession(existing);
    else await stopOS();
    const foreground = await Location.requestForegroundPermissionsAsync();
    if (foreground.status !== "granted")
      throw new Error("Foreground location permission required.");
    const background = await Location.requestBackgroundPermissionsAsync();
    if (background.status !== "granted")
      throw new Error("Background location permission required.");
    if (Platform.OS === "android" && Number(Platform.Version) >= 33) {
      const notification = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      if (notification !== PermissionsAndroid.RESULTS.GRANTED)
        throw new Error(
          "Allow the persistent tracking notification before starting.",
        );
    }
    if (AppState.currentState !== "active")
      throw new Error("Return to the app, then start tracking again.");
    const id = await trackingRpc<string>(input.auth, "start_bus_shift", {
      p_vehicle: input.vehicleId,
    });
    if (typeof id !== "string" || !id)
      throw new Error("Assigned vehicle shift not returned.");
    // Never guess a lease expiry when start RPC returns an existing shift.
    let shift: Shift;
    try {
      shift = await readShiftLease(input.auth, id);
    } catch (e) {
      try {
        await trackingRpc(input.auth, "stop_bus_shift", { p_shift: id });
      } catch {}
      throw e;
    }
    const session: Stored = {
      shift,
      ownerId: input.ownerId,
      vehicleId: input.vehicleId,
      active: true,
      auth: input.auth,
      queued: null,
      lastSentAt: null,
      error: null,
    };
    try {
      await save(session);
      await Location.startLocationUpdatesAsync(TASK, {
        accuracy: Location.Accuracy.High,
        // Zero keeps fixes coming while the bus stands at a stop.
        distanceInterval: 0,
        timeInterval: 10_000,
        deferredUpdatesInterval: 10_000,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: "HopLane bus tracking",
          notificationBody:
            "Your assigned bus location is being shared during this shift.",
          notificationColor: "#006B51",
          killServiceOnDestroy: true,
        },
      });
    } catch (e) {
      try {
        await endSession(session);
      } catch {}
      throw e;
    }
    return shift;
  });
}
export function updateTrackingAuth(auth: TrackingAuth, ownerId: string): Promise<void> {
  return serialized(async () => {
    const s = await load();
    if (!s) return;
    if (!trackingOwnerMatches(s.ownerId, ownerId)) {
      await discardForeignShift(s);
      return;
    }
    if (auth.url !== s.auth.url || auth.publicKey !== s.auth.publicKey)
      throw new Error("Tracking session project mismatch");
    const refreshed = { ...s, auth };
    if (!s.active || !shiftActive(s.shift, Date.now())) {
      await endSession(refreshed);
      return;
    }
    await save(refreshed);
    const queued = latestFresh([s.queued], Date.now());
    if (queued) {
      try {
        await publishPosition(auth, s.shift.id, queued);
        await save({
          ...refreshed,
          queued: null,
          lastSentAt: queued.observedAt,
          error: null,
        });
      } catch {
        await save({
          ...refreshed,
          queued,
          error: "Connection interrupted; tracking will retry.",
        });
      }
    }
  });
}
export function setParkedStop(stopId: string | null): Promise<void> {
  return serialized(async () => {
    const s = await load();
    if (
      !s?.active ||
      !shiftActive(s.shift, Date.now()) ||
      AppState.currentState !== "active" ||
      !freshUpcoming(s.upcoming, Date.now()) ||
      s.upcoming?.mode !== "parked"
    )
      throw Error("Manual selection is available only with fresh parked GPS.");
    const requestedAt = Date.now();
    const received = parseUpcoming(
      await trackingRpc(
        s.auth,
        "get_driver_upcoming_stop",
        { p_shift: s.shift.id, p_manual_stop: stopId },
        4000,
      ),
      s.shift.id,
    );
    const upcoming = onDeviceClock(received, requestedAt, Date.now());
    if (
      !freshUpcoming(upcoming, Date.now()) ||
      upcoming?.mode !== "parked" ||
      (stopId && upcoming.stopId !== stopId)
    )
      throw Error("Parked stop selection was not verified.");
    await save({
      ...s,
      manualStop: stopId,
      upcoming,
      voice: nextVoice(s.voice, upcoming, Date.now()).state,
    });
  });
}
export function stopDriverTracking(): Promise<void> {
  return serialized(async () => endSession(await load()));
}
export function trackingStatus() {
  return serialized(async () => {
    const s = await load();
    if (s?.active && !shiftActive(s.shift, Date.now())) {
      try {
        await endSession(s);
      } catch {}
    }
    return {
      active: Boolean(
        s?.active &&
          shiftActive(s.shift, Date.now()) &&
          (await Location.hasStartedLocationUpdatesAsync(TASK)),
      ),
      expiresAt: s?.shift.expiresAt ?? null,
      vehicleId: s?.vehicleId ?? null,
      lastSentAt: s?.lastSentAt ?? null,
      error: s?.error ?? null,
      upcoming:
        s?.active && freshUpcoming(s.upcoming, Date.now())
          ? (s.upcoming ?? null)
          : null,
      voiceLastAttemptAt: s?.voiceLastAttemptAt ?? null,
    };
  });
}
