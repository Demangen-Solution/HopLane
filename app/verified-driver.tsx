import React, { useEffect, useState } from "react";
import { Link } from "expo-router";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../src/ui/text";
import Page from "../src/ui/Page";
import { ui } from "../src/ui/styles";
import { color, font } from "../src/ui/theme";
import { useAuth } from "../src/auth/AuthProvider";
import { supabase } from "../src/auth/client";
import { parsePublicConfig } from "../src/auth/validation";
import { RpcError } from "../src/tracking/rpc";
import {
  startDriverTracking,
  stopDriverTracking,
  trackingStatus,
  setParkedStop,
} from "../src/tracking/driverTracking";
type Bus = { id: string; label: string; route_id: string };
type Stop = {
  stop_id: string;
  sequence: number;
  stops: { name: string } | { name: string }[] | null;
};
// The Google Play build has no permission for tracking in the background.
const trackingOff = process.env.EXPO_PUBLIC_DRIVER_TRACKING === "off";
export default function VerifiedDriver() {
  const { profile, session } = useAuth();
  if (trackingOff)
    return (
      <View style={s.empty}>
        <Text style={{ textAlign: "center" }}>This version of HopLane is for passengers. Drivers need the app from hoplane.demangen.com. Remove this one first.</Text>
        <Link href="/plan" style={ui.link}>Plan a trip</Link>
      </View>
    );
  if (!supabase || !session || profile?.role !== "driver")
    return (
      <View style={s.empty}>
        <Text>Verified driver access required.</Text>
        <Link href="/account" style={ui.link}>Open account</Link>
      </View>
    );
  return <DriverPanel key={session.user.id} />;
}
function DriverPanel() {
  const { profile, session } = useAuth();
  const [buses, setBuses] = useState<Bus[]>([]);
  const [vehicle, setVehicle] = useState<Bus | null>(null);
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<Awaited<
    ReturnType<typeof trackingStatus>
  > | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [routeStops, setRouteStops] = useState<{ routeId: string; stops: Stop[] } | null>(null);
  const stops = routeStops?.routeId === vehicle?.route_id ? (routeStops?.stops ?? []) : [];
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
    void c
      .from("route_stops")
      .select("stop_id,sequence,stops(name)")
      .eq("route_id", vehicle.route_id)
      .order("sequence")
      .limit(120)
      .then(({ data, error }) => {
        if (alive) setRouteStops({routeId: vehicle.route_id, stops: error ? [] : (data as unknown as Stop[])});
      });
    return () => {
      alive = false;
    };
  }, [vehicle?.route_id]);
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
  useEffect(() => {
    if (status?.active && status.vehicleId) {
      const assigned = buses.find((b) => b.id === status.vehicleId);
      if (assigned && vehicle?.id !== assigned.id) setVehicle(assigned);
    }
  }, [status?.active, status?.vehicleId, buses, vehicle?.id]);
  const upcoming = status?.active ? status.upcoming : null;
  async function chooseParkedStop(stopId: string | null) {
    if (busy || upcoming?.mode !== "parked") return;
    setBusy(true);
    try {
      await setParkedStop(stopId);
      setStatus(await trackingStatus());
      setMessage(
        "Parked stop selection verified. Automatic selection resumes when moving.",
      );
    } catch {
      setMessage(
        "Stop selection unavailable. Verify you are parked near this stop.",
      );
    } finally {
      setBusy(false);
    }
  }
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
      await startDriverTracking({
        vehicleId: vehicle.id,
        ownerId: session.user.id,
        auth: {
          url: cfg.url,
          publicKey: cfg.key,
          accessToken: session.access_token,
        },
        consent: true,
      });
      setStatus(await trackingStatus());
      setMessage(
        "Shift started. Keep the visible tracking notification active.",
      );
    } catch (e) {
      setMessage(
        Platform.OS === "web"
          ? "Background tracking requires the installed native app."
          : e instanceof RpcError && e.alreadyOnShift
            ? "You or this bus already have an open shift. Stop that shift first, or ask an administrator."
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
      setStatus(await trackingStatus());
      setMessage(status?.active ? "Tracking stopped." : "Tracking is not running.");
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
        <Link href="/account" style={ui.link}>Open account</Link>
      </View>
    );
  return (
    <Page
      header={
        <>
          <Link href="/plan" style={s.link}>
            ‹ Home
          </Link>
          <Text accessibilityRole="header" style={ui.heading}>
            Verified driver
          </Text>
          <Text>
            You may enable bus tracking only while on your assigned shift. Do not
            interact with this screen while driving.
          </Text>
        </>
      }
    >
      {buses.map((b) => (
        <Pressable
          key={b.id}
          accessibilityRole="button"
          aria-selected={vehicle?.id === b.id}
          disabled={busy || !!status?.active}
          onPress={() => setVehicle(b)}
          style={[ui.choice, vehicle?.id === b.id && ui.chosen]}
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
        aria-checked={consent}
        onKeyDown={(e) => {
          // A browser presses only buttons with Space; a checkbox needs it too.
          if (Platform.OS !== "web" || e.nativeEvent.key !== " " || status?.active) return;
          e.preventDefault();
          setConsent(!consent);
        }}
        disabled={!!status?.active}
        onPress={() => setConsent(!consent)}
        style={[ui.choice, consent && ui.chosen]}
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
        style={[ui.button, (!consent || !vehicle || busy || !!status?.active) && ui.disabled]}
      >
        <Text style={ui.buttonText}>Start tracking</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={end}
        style={[ui.button, ui.secondary]}
      >
        <Text style={ui.secondaryText}>Stop tracking</Text>
      </Pressable>
      <Text>
        Tracking: {status?.active ? "active" : "not active"} ·{" "}
        {status?.lastSentAt
          ? new Date(status.lastSentAt).toLocaleTimeString()
          : "no location sent"}
      </Text>
      {status?.error && <Text>{status.error}</Text>}
      {status?.active && (
        <View style={ui.panel}>
          <Text>
            Upcoming stop:{" "}
            {upcoming?.stopName ?? "Uncertain — no stop inferred"}
          </Text>
          <Text style={s.count}>{upcoming?.count ?? "—"}</Text>
          <Text>Passengers waiting (aggregate only)</Text>
          <Text>
            {upcoming?.observedAt
              ? `GPS ${new Date(upcoming.observedAt).toLocaleTimeString()}`
              : "No recent verified stop fix"}
          </Text>
          <Text>
            Automatic voice alerts use verified route direction and fresh moving
            GPS. Counts are coalesced and repeated announcements are limited. Do
            not operate this screen while driving.
          </Text>
          {status.voiceLastAttemptAt !== null && (
            <Text>
              Last voice alert attempted:{" "}
              {new Date(status.voiceLastAttemptAt).toLocaleTimeString()}
            </Text>
          )}
          {upcoming?.mode === "parked" && status?.vehicleId === vehicle?.id && (
            <>
              <Text>
                Parked GPS detected. If safely parked, optionally select a
                nearby stop; automatic selection resumes when moving.
              </Text>
              {stops.map((stop) => (
                <Pressable
                  key={stop.stop_id}
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void chooseParkedStop(stop.stop_id)}
                  style={ui.choice}
                >
                  <Text>
                    {upcoming.stopId === stop.stop_id ? "✓ " : ""}
                    {Array.isArray(stop.stops)
                      ? stop.stops[0]?.name
                      : stop.stops?.name}
                  </Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void chooseParkedStop(null)}
              >
                <Text style={ui.link}>Clear parked selection</Text>
              </Pressable>
            </>
          )}
        </View>
      )}
      <Text accessibilityLiveRegion="polite">{message}</Text>
    </Page>
  );
}
const s = StyleSheet.create({
  empty: { flex: 1, justifyContent: "center", alignItems: "center", gap: 10, backgroundColor: color.sheet },
  count: { fontSize: 96, lineHeight: 100, fontWeight: "800", color: color.green },
  link: { color: color.ink, fontFamily: font.bold, fontSize: 15, paddingVertical: 6 },
});
