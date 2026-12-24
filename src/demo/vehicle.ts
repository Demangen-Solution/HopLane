import type { Journey } from "../domain/journey";
import type { Plan } from "../domain/routeEngine";
import type { Vehicle } from "../domain/smartStop";

/** No upcoming bus exists after cancellation/completion or during a walk. */
export function demoVehicle(
  journey: Journey | null,
  plan: Plan | null,
  online: boolean,
  suffix = "1",
): Vehicle | null {
  if (!journey || journey.status !== "active" || !plan) return null;
  const leg = plan.legs[journey.index];
  if (!leg || leg.kind !== "bus") return null;
  return {
    id: `${leg.routeId}-${suffix}`,
    routeId: leg.routeId,
    direction: leg.direction,
    upcomingStopIds: [leg.board],
    verified: true,
    fresh: online,
  };
}
