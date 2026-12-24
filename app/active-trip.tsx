import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Location from "expo-location";
import { useAuth } from "../src/auth/AuthProvider";
import {
  type Context,
  type Fix,
  canProgress,
  distance,
  freshFix,
  freshSnapshot,
  serverClockOffset,
  freshVehicle,
  validId,
  waitingActive,
} from "../src/passenger/activeTrip";
import * as api from "../src/passenger/api";
import { createRefreshQueue } from "../src/passenger/refreshQueue";
import PositionOverview from "../src/passenger/PositionOverview";
import FamilySharePanel from "../src/family/FamilySharePanel";
import { estimateBusEta, type EtaContext } from "../src/passenger/busEta";

const green = "#006B51",
  dark = "#15332D";
function Button({
  label,
  onPress,
  disabled = false,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        s.button,
        secondary && s.secondary,
        disabled && { opacity: 0.45 },
      ]}
    >
      <Text style={[s.buttonText, secondary && { color: green }]}>{label}</Text>
    </Pressable>
  );
}
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.wrap}>
      <Link href="/" style={s.link}>
        ‹ Journey planner
      </Link>
      <Text accessibilityRole="header" style={s.head}>
        Your live journey
      </Text>
      {children}
    </ScrollView>
  );
}
export default function ActiveTrip() {
  const { configured, session, initializing } = useAuth();
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  if (!configured)
    return (
      <Shell>
        <Text style={s.title}>Live service not configured</Text>
        <Text style={s.note}>
          No live trip or bus data is available without a connected backend. The
          local simulation remains separate.
        </Text>
        <Link href="/">Open planner</Link>
      </Shell>
    );
  if (initializing)
    return (
      <Shell>
        <Text>Checking your account…</Text>
      </Shell>
    );
  if (!session)
    return (
      <Shell>
        <Text>Sign in to view your own trip.</Text>
        <Link href="/account">Open account</Link>
      </Shell>
    );
  if (!validId(tripId))
    return (
      <Shell>
        <Text>Invalid journey. Start from a verified route.</Text>
      </Shell>
    );
  return (
    <PassengerTrip
      key={session.user.id + ":" + tripId}
      owner={session.user.id}
      trip={tripId}
    />
  );
}
function PassengerTrip({ owner, trip }: { owner: string; trip: string }) {
  const [context, setContext] = useState<Context | null>(null);
  const [etaContext, setEtaContext] = useState<EtaContext | null>(null);
  const [connection, setConnection] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(
    AppState.currentState === "active",
  );
  const [gpsEnabled, setGpsEnabled] = useState(false);
  const [fix, setFix] = useState<Fix | null>(null);
  const [now, setNow] = useState(Date.now());
  const [clockOffset, setClockOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const alive = useRef(false),
    generation = useRef(0),
    mutation = useRef(false),
    latest = useRef<number>(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        setGpsEnabled(false);
        setFix(null);
      };
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      setForeground(state === "active");
      if (state !== "active") {
        setGpsEnabled(false);
        setFix(null);
      }
    });
    return () => sub.remove();
  }, []);
  const active = focused && foreground;
  const refresh = useMemo(() => createRefreshQueue(async () => {
    if (!alive.current) return;
    const epoch = generation.current;
    const valid = () => alive.current && generation.current === epoch;
    try {
      const requestedAt = Date.now();
      const c = await api.readTrip(owner, trip);
      if (valid()) {
        setClockOffset(serverClockOffset(c.checkedAt, requestedAt, Date.now()));
        setContext(c);
        setConnection(true);
        const leg = c.legs.find((l) => l.id === c.current?.legId);
        const eta =
          leg?.kind === "bus" && leg.status === "pending"
            ? await api.readBusEta(owner, trip, leg.id)
            : null;
        if (valid()) setEtaContext(eta);
      }
    } catch {
      if (valid()) {
        setConnection(false);
        setEtaContext(null);
        setNotice(
          "Live update unavailable. Last known information only; retry when connected.",
        );
      }
    }
  }), [owner, trip]);
  useEffect(() => {
    generation.current += 1;
    alive.current = active;
    if (!active) return;
    // A pre-blur context must not re-enable actions until a fresh read returns.
    setConnection(false);
    void refresh(true);
    const poll = setInterval(() => void refresh(), 8000),
      clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      alive.current = false;
      generation.current += 1;
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [active, refresh]);
  const current = context?.current;
  const currentLeg = context?.legs.find((l) => l.id === current?.legId);
  // Server timestamps are compared with server time; a phone clock a few
  // seconds off must not disable the whole journey.
  const serverNow = now + clockOffset;
  const connected = active && connection && freshSnapshot(context, serverNow);
  useEffect(() => {
    setSelected(null);
    latest.current = 0;
  }, [current?.legId]);
  const asyncAction = useCallback(
    async (fn: () => Promise<void | string>, success: string) => {
      if (!alive.current || mutation.current) return;
      mutation.current = true;
      setBusy(true);
      try {
        const result = await fn();
        if (alive.current) {
          setNotice(result ?? success);
          await refresh(true);
        }
      } catch (e) {
        if (alive.current) {
          setNotice(e instanceof Error ? e.message : "Request not confirmed.");
          await refresh(true);
        }
      } finally {
        mutation.current = false;
        if (mounted.current) setBusy(false);
      }
    },
    [refresh],
  );
  useEffect(() => {
    if (!gpsEnabled || !active || context?.status !== "active") return;
    let cancelled = false;
    let sub: Location.LocationSubscription | undefined;
    void Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 3000,
        // Zero keeps fixes coming while the passenger stands at a stop.
        distanceInterval: 0,
      },
      (location) => {
        if (cancelled) return;
        const sample = {
          lat: location.coords.latitude,
          lon: location.coords.longitude,
          accuracy: location.coords.accuracy ?? Infinity,
          observedAt: location.timestamp,
        };
        if (freshFix(sample)) setFix(sample);
        else setFix(null);
      },
    )
      .then((x) => {
        if (cancelled) x.remove();
        else sub = x;
      })
      .catch(() => {
        if (!cancelled) {
          setGpsEnabled(false);
          setNotice("Location unavailable. Allow GPS and retry.");
        }
      });
    return () => {
      cancelled = true;
      sub?.remove();
      setFix(null);
    };
  }, [gpsEnabled, active, context?.status]);
  useEffect(() => {
    if (
      !connected ||
      !context ||
      !fix ||
      !current ||
      mutation.current ||
      busy ||
      !canProgress(context, fix, now, serverNow) ||
      fix.observedAt <= latest.current + 2000
    )
      return;
    latest.current = fix.observedAt;
    void asyncAction(async () => {
      const r = await api.confirmArrival(current.legId, fix, clockOffset);
      if (r.leg_complete)
        return r.trip_complete
          ? "Journey completed by server."
          : "Leg complete; next step ready.";
      return "Arrival awaiting another accurate GPS sample.";
    }, "Arrival checked.");
  }, [connected, context, fix, current, now, serverNow, clockOffset, busy, asyncAction]);
  useEffect(() => {
    if (context && context.status !== "active") {
      setGpsEnabled(false);
      setFix(null);
    }
  }, [context?.status]);
  const enableGps = async () => {
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (!alive.current) return;
      if (!p.granted) {
        setNotice(
          "GPS permission denied. You may still read steps, but cannot confirm arrival or waiting.",
        );
        return;
      }
      setGpsEnabled(true);
      setNotice("Foreground location enabled. Stop anytime.");
    } catch {
      if (alive.current) setNotice("Location permission unavailable.");
    }
  };
  const gpsValid = freshFix(fix, now);
  const waiting = !!context && waitingActive(context, serverNow);
  const eligibleSelected = current?.vehicles.some((v) => v.id === selected);
  const waitTarget = current?.waiting?.vehicleId ?? null;
  return (
    <Shell>
      <View style={s.card}>
        <Text style={s.badge}>
          {connected ? "SERVER CHECKED" : "NO FRESH SERVICE UPDATE"}
        </Text>
        {context && (
          <Text style={s.note}>
            Last checked: {new Date(context.checkedAt).toLocaleTimeString()}{" "}
            {connected ? "" : "· actions paused"}
          </Text>
        )}
        <Button
          label="Refresh server"
          onPress={() => void refresh()}
          secondary
          disabled={busy || !active}
        />
        {!!notice && (
          <Text accessibilityLiveRegion="polite" style={s.note}>
            {notice}
          </Text>
        )}
      </View>
      {!context && (
        <Text>Loading owned trip. No demo data will be substituted.</Text>
      )}
      {context && (
        <>
          <View style={s.card}>
            <Text style={s.title}>Journey steps</Text>
            {context.legs.map((l) => (
              <Text key={l.id} style={s.note}>
                {l.status === "complete"
                  ? "✓"
                  : l.id === current?.legId
                    ? "●"
                    : "○"}{" "}
                {l.sequence + 1}. {l.label}
                {l.status === "complete" ? " · complete" : ""}
              </Text>
            ))}
          </View>
          {context.status === "active" && context.ownerId === owner && (
            <FamilySharePanel
              owner={owner}
              trip={trip}
              active={active}
              connected={connected}
              fix={gpsEnabled ? fix : null}
              now={now}
              clockOffset={clockOffset}
            />
          )}
          {context.status === "active" && current && currentLeg && (
            <>
              <View style={s.card}>
                <Text style={s.title}>
                  {currentLeg.kind === "walk"
                    ? "Walk to your next stop"
                    : current.bus?.routeName + " · " + current.bus?.direction}
                </Text>
                <Text style={s.title}>
                  {currentLeg.kind === "bus" && currentLeg.status !== "active"
                    ? "Board at"
                    : "Next target"}
                  : {current.target.name}
                </Text>
                {current.bus && (
                  <Text style={s.note}>
                    {current.bus.board} → {current.bus.alight}
                  </Text>
                )}
                <PositionOverview
                  key={current.legId}
                  target={current.target}
                  vehicles={current.vehicles}
                  fix={gpsEnabled && gpsValid ? fix : null}
                  connected={connected}
                  now={now}
                  serverNow={serverNow}
                />
                <Text style={s.note}>
                  GPS is used only during this foreground journey for stop and
                  arrival confirmation. It is not shared as a public location.
                </Text>
                <Button
                  label={
                    gpsEnabled ? "Stop passenger GPS" : "Enable passenger GPS"
                  }
                  onPress={() =>
                    gpsEnabled
                      ? (setGpsEnabled(false), setFix(null))
                      : void enableGps()
                  }
                  secondary
                />
                <Text style={s.note}>
                  {gpsValid
                    ? Math.round(distance(fix, current.target)) +
                      " m straight-line distance to target · not walking directions"
                    : gpsEnabled
                      ? "Waiting for a fresh accurate fix…"
                      : "GPS off. No automatic arrival."}
                </Text>
              </View>
              {currentLeg.kind === "bus" && (
                <View style={s.card}>
                  <Text style={s.title}>Verified buses on this route</Text>
                  <Text style={s.note}>
                    Active assigned vehicles only. Arrival estimates use
                    verified stop timings and fresh directional GPS. They are
                    approximate, not live traffic predictions.
                  </Text>
                  {current.vehicles.length === 0 && (
                    <Text>No active assigned buses reported.</Text>
                  )}
                  {current.vehicles.map((v) => {
                    const eta =
                      connected &&
                      freshVehicle(v, serverNow) &&
                      currentLeg.status === "pending" &&
                      etaContext?.legId === current.legId
                        ? estimateBusEta(etaContext, v.id, serverNow)
                        : null;
                    return (
                      <Pressable
                        key={v.id}
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: selected === v.id,
                          disabled: busy || !connected,
                        }}
                        disabled={busy || !connected}
                        style={[
                          s.choice,
                          selected === v.id && {
                            borderColor: green,
                            borderWidth: 2,
                          },
                        ]}
                        onPress={() => setSelected(v.id)}
                      >
                        <Text style={s.title}>{v.label}</Text>
                        <Text style={s.note}>
                          {v.position
                            ? (freshVehicle(v, serverNow) && connected
                                ? "Fresh GPS"
                                : "Last known GPS · not live") +
                              " · " +
                              new Date(
                                v.position.observedAt,
                              ).toLocaleTimeString() +
                              " · " +
                              Math.round(distance(v.position, current.target)) +
                              " m straight-line from target"
                            : "No GPS fix received"}
                        </Text>
                        {currentLeg.status === "pending" && (
                          <Text style={s.note}>
                            {eta
                              ? `Approx. ${eta.minutes} min to this stop · GPS ${new Date(eta.lastUpdatedAt).toLocaleTimeString()}`
                              : "Arrival estimate unavailable · insufficient or uncertain data"}
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}
                  {currentLeg.status !== "active" && (
                    <>
                      <Text style={s.title}>
                        {waiting
                          ? waitTarget
                            ? "Waiting for selected bus"
                            : "Waiting for any matching bus"
                          : "Not marked waiting"}
                      </Text>
                      {waiting && (
                        <Text style={s.note}>
                          Waiting expires at{" "}
                          {new Date(
                            current.waiting!.expiresAt,
                          ).toLocaleTimeString()}
                          . Boarding will remove your waiting signal.
                        </Text>
                      )}
                      <Button
                        label="I'm waiting — any matching bus"
                        disabled={
                          !connected ||
                          !gpsValid ||
                          busy ||
                          distance(fix, current.target) > 150
                        }
                        onPress={() =>
                          gpsValid &&
                          void asyncAction(
                            () => api.markWaiting(current.legId, null, fix),
                            "Waiting signal confirmed.",
                          )
                        }
                      />
                      <Button
                        label="I'm waiting — selected bus"
                        secondary
                        disabled={
                          !connected ||
                          !gpsValid ||
                          busy ||
                          !eligibleSelected ||
                          distance(fix, current.target) > 150
                        }
                        onPress={() =>
                          gpsValid &&
                          selected &&
                          void asyncAction(
                            () => api.markWaiting(current.legId, selected, fix),
                            "Selected bus waiting signal confirmed.",
                          )
                        }
                      />
                      <Button
                        label="I'm on board — selected bus"
                        disabled={
                          !connected ||
                          !waiting ||
                          !eligibleSelected ||
                          busy ||
                          (waitTarget !== null && waitTarget !== selected)
                        }
                        onPress={() =>
                          selected &&
                          void asyncAction(
                            () => api.board(current.legId, selected),
                            "Boarding confirmed.",
                          )
                        }
                      />
                      {waiting && (
                        <Button
                          label="Cancel waiting signal"
                          secondary
                          disabled={!connected || busy}
                          onPress={() =>
                            void asyncAction(
                              () => api.cancelWaiting(current.legId),
                              "Waiting signal cancelled.",
                            )
                          }
                        />
                      )}
                    </>
                  )}
                  {currentLeg.status === "active" && (
                    <Text style={s.title}>
                      Boarding confirmed. GPS arrival needs two distinct
                      accurate fixes at the drop-off.
                    </Text>
                  )}
                </View>
              )}
              <View style={s.card}>
                <Text style={s.note}>
                  The server confirms each arrival from two fresh accurate GPS
                  samples. Never auto-completed using simulated data.
                </Text>
                <Button
                  label={
                    confirmCancel ? "Confirm cancel journey" : "Cancel journey"
                  }
                  secondary
                  disabled={!connected || busy}
                  onPress={() =>
                    confirmCancel
                      ? void asyncAction(
                          () => api.cancelTrip(trip),
                          "Journey cancelled.",
                        )
                      : setConfirmCancel(true)
                  }
                />
                {confirmCancel && (
                  <Button
                    label="Keep journey"
                    secondary
                    onPress={() => setConfirmCancel(false)}
                  />
                )}
              </View>
            </>
          )}
          {context.status === "completed" && (
            <View style={s.card}>
              <Text style={s.head}>You've arrived ✓</Text>
              <Text style={s.title}>
                {context.reward
                  ? context.reward.points +
                    " reward points awarded once by the server"
                  : "Reward not confirmed. Refresh to check."}
              </Text>
              <Text style={s.note}>
                Redemption coming soon. Points have no cash value. GPS stopped.
              </Text>
            </View>
          )}
          {context.status === "cancelled" && (
            <Text>Journey cancelled. GPS stopped.</Text>
          )}
        </>
      )}
    </Shell>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F3F7F2" },
  wrap: {
    maxWidth: 680,
    width: "100%",
    alignSelf: "center",
    padding: 20,
    gap: 14,
    paddingBottom: 48,
  },
  link: { fontWeight: "800", color: green },
  head: { fontSize: 30, fontWeight: "900", color: dark },
  card: { borderRadius: 18, backgroundColor: "white", padding: 18, gap: 12 },
  title: { fontWeight: "800", fontSize: 17, color: dark },
  note: { fontSize: 13, lineHeight: 20, color: "#587068" },
  badge: { fontSize: 12, color: green, fontWeight: "900" },
  button: {
    backgroundColor: green,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  buttonText: { color: "white", fontWeight: "800" },
  secondary: { backgroundColor: "white", borderWidth: 1, borderColor: green },
  choice: {
    padding: 12,
    borderRadius: 12,
    borderColor: "#DCE7DD",
    borderWidth: 1,
    gap: 5,
  },
});
