import { supabase } from "../auth/client";
import { readTimes, type BusTimes } from "./busArrival";
import type { Ride } from "./planTrips";
const args = (ride: Ride) => ({ p_route: ride.id, p_towards: ride.towards });
export async function loadTimes(route: string, towards: string): Promise<BusTimes | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("bus_times", { p_route: route, p_towards: towards });
  return error ? null : readTimes(data);
}
export async function startWait(ride: Ride): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("start_bus_wait", { ...args(ride), p_stop: ride.from });
  return !error && typeof data === "string" ? data : null;
}
/** These help the next rider. The trip on this phone never waits for them. */
export function reportBoarding(ride: Ride, waitId?: string) {
  void supabase?.rpc("board_bus", { ...args(ride), p_stop: ride.from, p_wait: waitId ?? null }).then(() => {}, () => {});
}
export function stopWait(waitId: string) {
  void supabase?.rpc("stop_bus_wait", { p_wait: waitId }).then(() => {}, () => {});
}
