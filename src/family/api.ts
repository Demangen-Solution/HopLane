import { supabase } from "../auth/client";
import {
  validToken,
  parseSnapshot,
  type Position,
  type ShareMode,
} from "./share";
import { validId } from "../passenger/activeTrip";

async function rpc(
  name: string,
  args: Record<string, unknown>,
  signal: AbortSignal,
  owner?: string,
) {
  if (!supabase || signal.aborted)
    throw new Error("Family sharing unavailable.");
  if (owner) {
    const { data, error } = await supabase.auth.getSession();
    if (error || data.session?.user.id !== owner || signal.aborted)
      throw new Error("Account changed. Family sharing paused.");
  }
  const { data, error } = await supabase.rpc(name, args).abortSignal(signal);
  if (error || signal.aborted)
    throw new Error("Family sharing request not confirmed.");
  return data as unknown;
}
export async function createShare(
  owner: string,
  trip: string,
  mode: ShareMode,
  minutes: number,
  signal: AbortSignal,
) {
  if (
    !validId(owner) ||
    !validId(trip) ||
    !["progress", "location"].includes(mode) ||
    !Number.isInteger(minutes) ||
    minutes < 5 ||
    minutes > 120
  )
    throw new Error("Invalid sharing settings.");
  const token = await rpc(
    "create_family_share",
    { p_trip: trip, p_share_location: mode === "location", p_minutes: minutes },
    signal,
    owner,
  );
  if (!validToken(token)) throw new Error("Share creation not confirmed.");
  return token;
}
export async function revokeShares(
  owner: string,
  trip: string,
  signal: AbortSignal,
) {
  if (!validId(owner) || !validId(trip)) throw new Error("Invalid trip.");
  await rpc("revoke_family_shares", { p_trip: trip }, signal, owner);
}
export async function publishPosition(
  owner: string,
  trip: string,
  fix: Position,
  signal: AbortSignal,
) {
  if (!validId(owner) || !validId(trip)) throw new Error("Invalid trip.");
  await rpc(
    "publish_family_position",
    {
      p_trip: trip,
      p_lat: fix.lat,
      p_lon: fix.lon,
      p_accuracy: fix.accuracy,
      p_at: new Date(fix.observedAt).toISOString(),
    },
    signal,
    owner,
  );
}
/** Links for trips on the listed routes: steps only, never a place. */
export async function shareListedTrip(id: string, done: number, total: number, minutes: number, signal: AbortSignal) {
  const token = await rpc("share_listed_trip", { p_id: id, p_done: done, p_total: total, p_minutes: minutes }, signal);
  if (!validToken(token)) throw new Error("Share creation not confirmed.");
  return token;
}
export async function moveListedTrip(id: string, done: number, signal: AbortSignal) {
  await rpc("move_listed_trip", { p_id: id, p_done: done }, signal);
}
export async function stopListedShare(id: string, signal: AbortSignal) {
  await rpc("stop_listed_share", { p_id: id }, signal);
}
export async function readFamily(token: string, signal: AbortSignal) {
  if (!validToken(token)) throw new Error("Invalid private link.");
  return parseSnapshot(
    await rpc("family_share_snapshot", { p_token: token }, signal),
  );
}
