import { supabase } from "../auth/client";
/** The server decides and counts points; these only ask it. Null means it could not be reached. */
export async function startPoints(origin: string, destination: string): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("start_listed_trip", { p_origin: origin, p_destination: destination });
  return !error && typeof data === "string" ? data : null;
}
export async function finishPoints(id: string): Promise<number | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("complete_listed_trip", { p_id: id });
  return !error && typeof data === "number" ? data : null;
}
export async function totalPoints(): Promise<number | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("my_points");
  return !error && typeof data === "number" ? data : null;
}
