import React, { useCallback, useEffect, useState } from "react";
import { Link } from "expo-router";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useAuth } from "../src/auth/AuthProvider";
import { supabase } from "../src/auth/client";
import { parsePublicConfig } from "../src/auth/validation";
import {
  startDriverTracking,
  stopDriverTracking,
  trackingStatus,
} from "../src/tracking/driverTracking";
import * as Speech from "expo-speech";
type Bus = { id: string; label: string; route_id: string };
type Shift = { id: string; vehicle_id: string };
type Stop = {
  stop_id: string;
  sequence: number;
  stops: { name: string } | { name: string }[] | null;
};
export default function VerifiedDriver() {
  const { profile, session } = useAuth();
  const [buses, setBuses] = useState<Bus[]>([]);
  const [vehicle, setVehicle] = useState<Bus | null>(null);
  const [consent, setConsent] = useState(false);
  const [shift, setShift] = useState<Shift | null>(null);
  const [status, setStatus] = useState<Awaited<
    ReturnType<typeof trackingStatus>
  > | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [stops, setStops] = useState<Stop[]>([]);
  const [next, setNext] = useState(0);
  const [count, setCount] = useState<number | null>(null);
  const previous = React.useRef("");
  useEffect(() => {
    if (!supabase || profile?.role !== "driver") return;
    const c = supabase;
    let alive = true;
    void (async () => {
      const { data, error } = await c
        .from("driver_assignments")
        .select("vehicle_id,vehicles(id,label,route_id)")
        .eq("driver_id", profile.id)
        .eq("active", true);
      if (!alive) return;
      if (error) {
        setMessage("Assignments could not be loaded.");
        return;
      }
      const valid = (data ?? []).flatMap((x) =>
        Array.isArray(x.vehicles) ? x.vehicles : x.vehicles ? [x.vehicles] : [],
      ) as Bus[];
      setBuses(valid);
      setVehicle(valid[0] ?? null);
    })();
    return () => {
      alive = false;
    };
  }, [profile?.id, profile?.role]);
  useEffect(() => {
    if (!vehicle || !supabase) return;
    const c = supabase;
    let alive = true;
    setNext(0);
    setCount(null);
    void c
      .from("route_stops")
      .select("stop_id,sequence,stops(name)")
      .eq("route_id", vehicle.route_id)
      .order("sequence")
      .then(({ data, error }) => {
        if (alive) setStops(error ? [] : (data as unknown as Stop[]));
      });
    return () => {
      alive = false;
    };
  }, [vehicle?.id]);
  useEffect(() => {
    if (profile?.role !== "driver") return;
    let alive = true;
    const check = () =>
      void trackingStatus()
        .then((s) => {
          if (alive) setStatus(s);
        })
        .catch(() => {});
    check();
    const timer = setInterval(check, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [profile?.role]);
  const stop = stops[next];
  const stopName = Array.isArray(stop?.stops)
    ? stop.stops[0]?.name
    : stop?.stops?.name;
  const refresh = useCallback(async () => {
    if (!supabase || !shift || !stop || !status?.active) return;
    const { data, error } = await supabase.rpc("driver_waiting_count", {
      p_shift: shift.id,
      p_stop: stop.stop_id,
    });
    if (error) {
      setCount(null);
      return;
    }
    if (typeof data === "number" || typeof data === "string") {
      const value = Number(data);
      if (!Number.isFinite(value) || value < 0) return;
      setCount(value);
      const key = `${stop.stop_id}:${value}`;
      if (previous.current !== key) {
        previous.current = key;
        if (value > 0) {
          Speech.stop();
          Speech.speak(
            `${stopName ?? "Agla stop"} par ${value} passengers intezar kar rahe hain`,
            { language: "ur-PK" },
          );
        }
      }
    }
  }, [shift?.id, stop?.stop_id, stopName, status?.active]);
  useEffect(() => {
    if (!supabase || !shift || !vehicle || !status?.active) return;
    const c = supabase;
    void refresh();
    const channel = c
      .channel(`stop-events:${vehicle.route_id}:${shift.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "stop_wait_events",
          filter: `route_id=eq.${vehicle.route_id}`,
        },
        () => void refresh(),
      )
      .subscribe();
    const timer = setInterval(() => void refresh(), 10000);
    return () => {
      clearInterval(timer);
      void c.removeChannel(channel);
    };
  }, [shift?.id, vehicle?.route_id, status?.active, refresh]);
  async function start() {
    if (!vehicle || !session || profile?.role !== "driver" || busy || !consent)
      return;
    const cfg = parsePublicConfig(
      process.env.EXPO_PUBLIC_SUPABASE_URL,
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    );
    if (!cfg) return;
    setBusy(true);
    try {
      const s = await startDriverTracking({
        vehicleId: vehicle.id,
        auth: {
          url: cfg.url,
          publicKey: cfg.key,
          accessToken: session.access_token,
        },
        consent: true,
      });
      setShift({ id: s.id, vehicle_id: vehicle.id });
      setStatus(await trackingStatus());
      setMessage(
        "Shift started. Keep the visible tracking notification active.",
      );
    } catch {
      setMessage(
        Platform.OS === "web"
          ? "Background tracking requires the installed native app."
          : "Could not start tracking. Verify permissions, assignment and connection.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function end() {
    if (busy) return;
    setBusy(true);
    try {
      await stopDriverTracking();
      setShift(null);
      setCount(null);
      setStatus(await trackingStatus());
      setMessage("Tracking stopped.");
    } catch {
      setMessage(
        "Local tracking stopped or failed to verify; reconnect and retry Stop before signing out.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!supabase || profile?.role !== "driver")
    return (
      <View style={s.empty}>
        <Text>Verified driver access required.</Text>
        <Link href="/account">Open account</Link>
      </View>
    );
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.wrap}>
      <Link href="/" style={s.link}>
        ‹ Home
      </Link>
      <Text accessibilityRole="header" style={s.title}>
        Verified driver
      </Text>
      <Text>
        You may enable bus tracking only while on your assigned shift. Do not
        interact with this screen while driving.
      </Text>
      {buses.map((b) => (
        <Pressable
          key={b.id}
          disabled={busy || !!status?.active}
          onPress={() => setVehicle(b)}
          style={s.card}
        >
          <Text>
            {vehicle?.id === b.id ? "✓ " : ""}
            {b.label}
          </Text>
        </Pressable>
      ))}
      {!buses.length && <Text>No verified bus assignment.</Text>}
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: consent }}
        disabled={!!status?.active}
        onPress={() => setConsent(!consent)}
        style={s.card}
      >
        <Text>
          {consent ? "✓ " : "□ "}I consent to share assigned bus location during
          this shift.
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={!consent || !vehicle || busy || !!status?.active}
        onPress={start}
        style={s.btn}
      >
        <Text style={s.white}>Start tracking</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={end}
        style={s.btn}
      >
        <Text style={s.white}>Stop tracking</Text>
      </Pressable>
      <Text>
        Tracking: {status?.active ? "active" : "not active"} ·{" "}
        {status?.lastSentAt
          ? new Date(status.lastSentAt).toLocaleTimeString()
          : "no location sent"}
      </Text>
      {status?.error && <Text>{status.error}</Text>}
      {shift && (
        <View style={s.card}>
          <Text>Upcoming stop: {stopName ?? "Unknown"}</Text>
          <Text style={s.title}>{count === null ? "—" : count}</Text>
          <Text>Passengers waiting (aggregate)</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setNext(Math.min(stops.length - 1, next + 1))}
            disabled={next >= stops.length - 1}
          >
            <Text style={s.link}>Advance stop (only while parked)</Text>
          </Pressable>
          <Text>
            Voice alert updates when the aggregate changes; GPS-derived upcoming
            stop requires verified route geometry.
          </Text>
        </View>
      )}
      <Text accessibilityLiveRegion="polite">{message}</Text>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F3F7F2" },
  wrap: {
    padding: 20,
    gap: 14,
    maxWidth: 650,
    width: "100%",
    alignSelf: "center",
  },
  empty: { flex: 1, justifyContent: "center", alignItems: "center", gap: 16 },
  title: { fontSize: 28, fontWeight: "800", color: "#15332D" },
  link: { color: "#006B51", fontWeight: "700" },
  card: { padding: 16, borderRadius: 12, backgroundColor: "#fff", gap: 10 },
  btn: {
    padding: 16,
    backgroundColor: "#006B51",
    borderRadius: 12,
    alignItems: "center",
  },
  white: { color: "#fff", fontWeight: "800" },
});
