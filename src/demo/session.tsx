import React, { createContext, useContext, useEffect, useState } from "react";
import type { Plan } from "../domain/routeEngine";
import {
  startJourney,
  applyFix,
  boardJourney,
  cancelJourney,
} from "../domain/journey";
import type { Journey, JourneyStep } from "../domain/journey";
import {
  upsertWaiting,
  waitingCount,
  confirmBoarding,
  cancelWait,
} from "../domain/smartStop";
import type { WaitIntent, Vehicle } from "../domain/smartStop";
import { estimateEta } from "../domain/eta";
import { awardTrip, walletBalance } from "../domain/rewards";
import type { Credit } from "../domain/rewards";
import { demoStops, demoDestination } from "./fixtures";
import { offlineCache } from "../offline";
export type Chosen = { destination: string; plan: Plan };
export type DemoModel = {
  chosen: Chosen | null;
  journey: Journey | null;
  online: boolean;
  waits: WaitIntent[];
  ledger: Credit[];
  selectedVehicle: string | null;
  lastUpdate: number;
  distanceAlong: number;
  notice: string;
};
const initial: DemoModel = {
  chosen: null,
  journey: null,
  online: true,
  waits: [],
  ledger: [],
  selectedVehicle: null,
  lastUpdate: 0,
  distanceAlong: 0,
  notice: "",
};
function stopsForPlan(p: Plan): JourneyStep[] {
  return p.legs.map((l, i) => {
    const id = l.kind === "walk" ? l.to : l.alight;
    const targetStop = demoStops.find((s) => s.id === id);
    const target = targetStop ?? demoDestination;
    return {
      id: String(i),
      kind: l.kind,
      target,
      label:
        l.kind === "walk"
          ? `Walk to ${targetStop?.name ?? "destination"}`
          : `Ride ${l.routeName} to ${demoStops.find((s) => s.id === l.alight)?.name ?? l.alight}`,
    };
  });
}
function currentBus(m: DemoModel, suffix = "1"): Vehicle | null {
  if (!m.journey || !m.chosen) return null;
  const l = m.chosen.plan.legs[m.journey.index];
  if (!l || l.kind !== "bus") return null;
  return {
    id: `${l.routeId}-${suffix}`,
    routeId: l.routeId,
    direction: l.direction,
    upcomingStopIds: [l.board],
    verified: true,
    fresh: m.online,
  };
}
function countFor(m: DemoModel, suffix = "1") {
  const bus = currentBus(m, suffix);
  return bus
    ? waitingCount(m.waits, bus, bus.upcomingStopIds[0], Date.now())
    : 0;
}
const Session = createContext<ReturnType<typeof useSession> | null>(null);
function useSession() {
  const [model, setModel] = useState<DemoModel>(initial);
  const [savedBalance, setSavedBalance] = useState<number | null>(null);
  const [saveNotice, setSaveNotice] = useState("");
  useEffect(() => {
    void offlineCache
      .credits()
      .then((rows) =>
        setSavedBalance(rows.reduce((sum, x) => sum + x.coins, 0)),
      )
      .catch(() => setSaveNotice("Demo wallet storage unavailable."));
  }, []);
  const completedId =
    model.journey?.status === "completed" ? model.journey.id : null;
  useEffect(() => {
    if (!completedId) return;
    void offlineCache
      .creditDemoTrip(completedId, 10)
      .then(() => offlineCache.credits())
      .then((rows) =>
        setSavedBalance(rows.reduce((sum, x) => sum + x.coins, 0)),
      )
      .catch(() =>
        setSaveNotice("Demo coin save failed; no persistent credit claimed."),
      );
  }, [completedId]);
  return {
    model,
    choose: (chosen: Chosen | null) =>
      setModel((old) => ({
        ...initial,
        ledger: old.ledger,
        chosen,
        journey: chosen
          ? startJourney(
              `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`,
              stopsForPlan(chosen.plan),
              Date.now(),
            )
          : null,
        lastUpdate: Date.now(),
      })),
    currentVehicle: currentBus(model),
    secondVehicle: currentBus(model, "2"),
    waitingCount: countFor(model),
    waitingCountOther: countFor(model, "2"),
    balance: savedBalance ?? 0,
    walletSaveNotice: saveNotice,
    eta: estimateEta(
      [
        {
          at: model.lastUpdate,
          accuracyMeters: 8,
          distanceAlongMeters: model.distanceAlong,
        },
      ],
      2500,
      model.online ? Date.now() : model.lastUpdate + 65000,
      0,
      5,
    ),
    setOnline: (online: boolean) =>
      setModel((m) => ({
        ...m,
        online,
        lastUpdate: online ? Date.now() : m.lastUpdate,
        notice: online
          ? "Connected in simulation."
          : "Offline simulation: no new live updates.",
      })),
    advanceGps: () =>
      setModel((m) => {
        const j = m.journey;
        if (!j || j.status !== "active") return m;
        const step = j.steps[j.index];
        const t = Date.now();
        let next = applyFix(
          j,
          { ...step.target, accuracy: 8, at: t - 2500 },
          t - 2000,
        );
        next = applyFix(next, { ...step.target, accuracy: 8, at: t }, t);
        if (next.index === j.index)
          return {
            ...m,
            notice:
              step.kind === "bus"
                ? "Confirm boarding before the ride can advance."
                : "GPS confirmation pending.",
          };
        const ledger =
          next.status === "completed"
            ? awardTrip(m.ledger, {
                tripId: next.id,
                passengerId: "demo-rider",
                status: "completed",
                allLegsComplete: true,
                verifiedArrival: true,
                isDemo: true,
              })
            : m.ledger;
        return {
          ...m,
          journey: next,
          ledger,
          selectedVehicle: null,
          distanceAlong: 0,
          lastUpdate: m.online ? t : m.lastUpdate,
          notice:
            next.status === "completed"
              ? "Demo trip completed. 10 demo coins credited once."
              : "Next leg ready.",
        };
      }),
    tickBus: () =>
      setModel((m) =>
        m.online
          ? {
              ...m,
              distanceAlong: Math.min(2500, m.distanceAlong + 500),
              lastUpdate: Date.now(),
              notice: "Simulated bus GPS updated.",
            }
          : { ...m, notice: "No live updates while offline." },
      ),
    wait: (specific: boolean) =>
      setModel((m) => {
        const bus = currentBus(m),
          j = m.journey;
        if (!bus || !j || !m.online)
          return { ...m, notice: "Connect and reach a bus stop first." };
        if (j.boarded) return m;
        const now = Date.now();
        const intent: WaitIntent = {
          id: `${j.id}-${j.index}`,
          passengerId: "demo-rider",
          legId: `${j.id}-${j.index}`,
          routeId: bus.routeId,
          stopId: bus.upcomingStopIds[0],
          direction: bus.direction,
          vehicleId: specific ? bus.id : null,
          expiresAt: now + 15 * 60000,
          state: "waiting",
        };
        return {
          ...m,
          waits: upsertWaiting(m.waits, intent, now),
          selectedVehicle: specific ? bus.id : null,
          notice: "Waiting signal sent in local demo.",
        };
      }),
    board: (suffix = "1") =>
      setModel((m) => {
        const j = m.journey,
          bus = currentBus(m, suffix);
        if (!j || !bus || !m.online)
          return { ...m, notice: "Connect before confirming boarding." };
        try {
          return {
            ...m,
            waits: confirmBoarding(
              m.waits,
              "demo-rider",
              `${j.id}-${j.index}`,
              bus,
              Date.now(),
            ),
            journey: boardJourney(j, Date.now()),
            selectedVehicle: bus.id,
            notice: "Boarding confirmed. Both driver counts cleared.",
          };
        } catch (e) {
          return {
            ...m,
            notice: e instanceof Error ? e.message : "Boarding failed",
          };
        }
      }),
    cancel: () =>
      setModel((m) =>
        m.journey
          ? {
              ...m,
              journey: cancelJourney(m.journey, Date.now()),
              waits: cancelWait(
                m.waits,
                "demo-rider",
                `${m.journey.id}-${m.journey.index}`,
              ),
              notice: "Demo journey cancelled.",
            }
          : m,
      ),
  };
}
export function DemoSessionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = useSession();
  return <Session.Provider value={session}>{children}</Session.Provider>;
}
export function useDemoSession() {
  const c = useContext(Session);
  if (!c) throw Error("Missing journey session");
  return { ...c, chosen: c.model.chosen };
}
