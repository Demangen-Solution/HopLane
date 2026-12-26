type Day = { day: string; people: number; trips: number; errors: number };
type TopTrip = { origin: string; destination: string; trips: number };
export type Report = { id: string; route: string; from_stop: string; to_stop: string; reason: string; note: string | null; created_at: string };
type AppError = { message: string; screen: string | null; platform: string; version: string | null; times: number; last_at: string };
export type Overview = {
  days: Day[]; week_people: number; returning_people: number; top_trips: TopTrip[];
  open_reports: number; reports: Report[]; errors: AppError[];
};
/** Trusts the admin-only function for the rows; refuses an answer of another shape. */
export function parseOverview(data: unknown): Overview | null {
  const v = data as Overview | null;
  return v && typeof v === "object" &&
    [v.days, v.top_trips, v.reports, v.errors].every(Array.isArray) &&
    [v.week_people, v.returning_people, v.open_reports].every(Number.isInteger)
    ? v
    : null;
}
