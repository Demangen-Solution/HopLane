import { supabase } from "../auth/client";
import { parseContext, validId, freshFix, type Fix } from "./activeTrip";
async function rpc(name: string, args: Record<string, unknown>) {
  if (!supabase) throw Error("Live service unavailable.");
  const { data, error } = await supabase.rpc(name, args);
  if (error)
    throw Error("Server could not confirm this request. Refresh and retry.");
  return data;
}
export async function readTrip(owner: string, trip: string) {
  if (!validId(owner) || !validId(trip)) throw Error("Invalid trip.");
  const result = parseContext(
    await rpc("get_active_trip_context", { p_trip: trip }),
    owner,
    trip,
  );
  if (!result) throw Error("Live trip data could not be verified.");
  return result;
}
function gps(fix: Fix) {
  if (!freshFix(fix)) throw Error("Fresh accurate GPS required.");
  return { p_lat: fix.lat, p_lon: fix.lon, p_accuracy: fix.accuracy };
}
export async function markWaiting(
  leg: string,
  vehicle: string | null,
  fix: Fix,
) {
  if (!validId(leg) || (vehicle !== null && !validId(vehicle)))
    throw Error("Invalid bus choice.");
  const id = await rpc("mark_waiting", {
    p_leg: leg,
    p_vehicle: vehicle,
    ...gps(fix),
  });
  if (!validId(id)) throw Error("Waiting was not confirmed.");
}
export async function board(leg: string, vehicle: string) {
  if (
    !validId(leg) ||
    !validId(vehicle) ||
    (await rpc("confirm_bus_boarding", { p_leg: leg, p_vehicle: vehicle })) !==
      true
  )
    throw Error("Boarding was not confirmed.");
}
export async function confirmArrival(leg: string, fix: Fix) {
  if (!validId(leg)) throw Error("Invalid leg.");
  const result = await rpc("confirm_leg_arrival", {
    p_leg: leg,
    ...gps(fix),
    p_observed: new Date(fix.observedAt).toISOString(),
  });
  if (
    !result ||
    typeof result.leg_complete !== "boolean" ||
    typeof result.trip_complete !== "boolean"
  )
    throw Error("Arrival was not confirmed.");
  return result as { leg_complete: boolean; trip_complete: boolean };
}
export async function cancelWaiting(leg: string) {
  if (!validId(leg)) throw Error("Invalid leg.");
  await rpc("cancel_waiting", { p_leg: leg });
}
export async function cancelTrip(trip: string) {
  if (!validId(trip)) throw Error("Invalid trip.");
  await rpc("cancel_transit_trip", { p_trip: trip });
}
