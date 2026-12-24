import { serverClockOffset } from "../passenger/activeTrip.ts";
export type Upcoming = {
  shiftId: string;
  checkedAt: string;
  observedAt: string | null;
  mode: "automatic" | "parked" | "uncertain";
  stopId: string | null;
  stopName: string | null;
  count: number | null;
};
export type VoiceState = {
  candidate: string | null;
  candidateAt: number;
  observedAt: number;
  lastSpoken: string | null;
  lastSpokenAt: number;
};
export const initialVoice: VoiceState = {
  candidate: null,
  candidateAt: 0,
  observedAt: 0,
  lastSpoken: null,
  lastSpokenAt: 0,
};
const id = (x: unknown): x is string =>
  typeof x === "string" &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
const date = (x: unknown): x is string =>
  typeof x === "string" && Number.isFinite(Date.parse(x));
export function parseUpcoming(
  value: unknown,
  shiftId: string,
): Upcoming | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (
    v.shiftId !== shiftId ||
    !id(shiftId) ||
    !date(v.checkedAt) ||
    !(v.observedAt === null || date(v.observedAt)) ||
    !["automatic", "parked", "uncertain"].includes(v.mode as string)
  )
    return null;
  const hasStop =
    id(v.stopId) &&
    typeof v.stopName === "string" &&
    v.stopName.length > 0 &&
    v.stopName.length <= 150 &&
    typeof v.count === "number" &&
    Number.isSafeInteger(v.count) &&
    v.count >= 0 &&
    date(v.observedAt);
  const empty = v.stopId === null && v.stopName === null && v.count === null;
  if (
    (v.mode === "automatic" && !hasStop) ||
    (v.mode === "uncertain" && !empty) ||
    (v.mode === "parked" && !(hasStop || empty))
  )
    return null;
  return v as unknown as Upcoming;
}
/** `checkedAt` is stamped by the server and `observedAt` by this phone. Move the
 * server stamp onto the phone's clock so a wrong clock cannot mute the alerts. */
export function onDeviceClock(
  v: Upcoming | null,
  requestedAt: number,
  receivedAt: number,
): Upcoming | null {
  if (!v) return null;
  const offset = serverClockOffset(v.checkedAt, requestedAt, receivedAt);
  return offset
    ? {
        ...v,
        checkedAt: new Date(Date.parse(v.checkedAt) - offset).toISOString(),
      }
    : v;
}
export function freshUpcoming(v: Upcoming | null | undefined, now: number) {
  return (
    !!v &&
    Date.parse(v.checkedAt) >= now - 20000 &&
    Date.parse(v.checkedAt) <= now + 2000 &&
    !!v.observedAt &&
    Date.parse(v.observedAt) >= now - 30000 &&
    Date.parse(v.observedAt) <= now + 2000
  );
}
export function nextVoice(
  state: VoiceState | undefined,
  value: Upcoming | null,
  now: number,
): { state: VoiceState; phrase: string | null } {
  const s = state ?? initialVoice;
  if (
    !freshUpcoming(value, now) ||
    value?.mode !== "automatic" ||
    !value.stopId ||
    !value.stopName ||
    value.count === null
  )
    return {
      state: { ...s, candidate: null, candidateAt: 0, observedAt: 0 },
      phrase: null,
    };
  const key = `${value.stopId}:${value.count}`;
  const observed = Date.parse(value.observedAt!);
  if (s.lastSpoken === key)
    return {
      state: { ...s, candidate: null, candidateAt: 0, observedAt: observed },
      phrase: null,
    };
  // Ignore "zero waiting" at a newly selected stop, but announce zero after a
  // previously spoken count at that same stop, so the driver isn't misled.
  if (value.count === 0 && !s.lastSpoken?.startsWith(value.stopId + ":"))
    return {
      state: { ...s, candidate: null, candidateAt: 0, observedAt: observed },
      phrase: null,
    };
  if (s.candidate !== key || now - s.candidateAt > 30000)
    return {
      state: { ...s, candidate: key, candidateAt: now, observedAt: observed },
      phrase: null,
    };
  // Coalesce distinct fresh fixes and limit speech to once per 20s. Never queue
  // alerts for obsolete stops or speak repeated identical GPS data.
  if (
    observed <= s.observedAt ||
    now - s.candidateAt < 2000 ||
    now - s.lastSpokenAt < 20000
  )
    return { state: s, phrase: null };
  const phrase =
    value.count === 0
      ? `${value.stopName} par koi passenger intezar nahi kar raha`
      : `${value.stopName} par ${value.count} passengers intezar kar rahe hain`;
  return {
    state: {
      candidate: null,
      candidateAt: 0,
      observedAt: observed,
      lastSpoken: key,
      lastSpokenAt: now,
    },
    phrase,
  };
}
