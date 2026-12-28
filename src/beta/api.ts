import { supabase } from "../auth/client";
export const reasons = [
  ["not_running", "This bus doesn't run"],
  ["wrong_stops", "The stops are wrong"],
  ["wrong_fare", "The fare is wrong"],
  ["other", "Something else"],
] as const;
export type Reason = (typeof reasons)[number][0];
export async function reportRoute(route: string, from: string, to: string, reason: Reason, note: string): Promise<"sent" | "limit" | "failed"> {
  if (!supabase) return "failed";
  const { error } = await supabase.rpc("report_route", { p_route: route, p_from: from, p_to: to, p_reason: reason, p_note: note.trim() });
  return !error ? "sent" : error.message === "daily report limit" ? "limit" : "failed";
}
let marked = "";
/** Counts this person once for today. A miss costs one number, so it stays silent. */
export async function markActive(userId: string) {
  const today = `${userId} ${new Date().toDateString()}`;
  if (!supabase || marked === today) return;
  marked = today;
  const { error } = await supabase.rpc("mark_active");
  if (error && marked === today) marked = "";
}
