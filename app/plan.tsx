import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo, useState } from "react";
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text, TextInput } from "../src/ui/text";
import Page from "../src/ui/Page";
import { ui } from "../src/ui/styles";
import { color } from "../src/ui/theme";
import { planJourneys } from "../src/domain/routeEngine";
import type { Plan, Preference } from "../src/domain/routeEngine";
import {
  demoStops,
  demoRoutes,
  demoOrigin,
  demoDestination,
} from "../src/demo/fixtures";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useDemoSession } from "../src/demo/session";
import VoiceDestination from "../src/components/VoiceDestination";
import TravelQuestionAudio from "../src/components/TravelQuestionAudio";
import { useAuth } from "../src/auth/AuthProvider";
const stopName = (id: string) => demoStops.find((stop) => stop.id === id)?.name ?? id;
const busIcon = require("../assets/brand/tab-bus.png");
export default function Home() {
  const router = useRouter();
  const { profile } = useAuth();
  const { choose } = useDemoSession();
  const { to } = useLocalSearchParams<{ to?: string }>();
  const wide = useWindowDimensions().width >= 1040;
  const [destination, setDestination] = useState("");
  const [budget, setBudget] = useState("150");
  const [minutes, setMinutes] = useState("60");
  const [pref, setPref] = useState<Preference>("balanced");
  const [confirmed, setConfirmed] = useState(false);
  const [searched, setSearched] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const valid =
    budget.trim() !== "" &&
    minutes.trim() !== "" &&
    Number.isFinite(Number(budget)) &&
    Number(budget) >= 0 &&
    Number.isFinite(Number(minutes)) &&
    Number(minutes) > 0;
  const search = useMemo(() => {
    if (!confirmed || !valid) return {choices: [] as Plan[], error: ""};
    try {
      return {choices: planJourneys(demoStops, demoRoutes, {
        origin: demoOrigin, destination: demoDestination, budgetPkr: Number(budget),
        maxMinutes: Number(minutes), preference: pref, maxWalkMeters: 200,
      }), error:""};
    } catch(e) { return {choices:[] as Plan[], error:e instanceof Error ? e.message : "Route search unavailable."}; }
  }, [confirmed,budget,minutes,pref,valid]);
  const choices=search.choices;
  const edit = (f: () => void) => {
    f();
    setSearched(false);
    setPlan(null);
  };
  // The website's first screen hands over what the person typed there.
  useEffect(() => {
    if (typeof to !== "string" || !to.trim()) return;
    setDestination(to.trim().slice(0, 120));
    setConfirmed(false);
    setSearched(false);
    setPlan(null);
  }, [to]);
  const header = (
    <>
      <StatusBar style="dark" />
      <View style={s.nav}>
        <View style={s.brandRow}>
          <Image source={require("../assets/splash-icon.png")} style={s.mark} />
          <Text accessibilityRole="header" style={s.brand}>
            HopLane
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/account")}
          style={s.account}
        >
          <Text style={s.accountText} numberOfLines={1}>
            {profile ? profile.display_name : "Sign in"}
          </Text>
        </Pressable>
      </View>
      <Text style={s.head}>Where are you going?</Text>
      <Text style={s.headNote}>Manzil bolo, raasta hum batayenge.</Text>
    </>
  );
  return (
    <Page header={header} wide>
      <View style={s.sample}>
        <Text style={s.sampleText}>
          These are sample routes, not real directions. For checked routes, open
          Live routes.
        </Text>
      </View>
      {profile?.role === "driver" && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/verified-driver")}
          style={[ui.button, ui.secondary]}
        >
          <Text style={ui.secondaryText}>Verified driver panel</Text>
        </Pressable>
      )}
      {profile?.role === "admin" && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/admin")}
          style={[ui.button, ui.secondary]}
        >
          <Text style={ui.secondaryText}>Admin operations</Text>
        </Pressable>
      )}
      <View style={wide ? s.columns : s.stack}>
        <View style={[s.stack, wide && s.column]}>
          <View style={ui.panel}>
            <Text style={ui.title}>Destination</Text>
            <TextInput
              accessibilityLabel="Destination"
              value={destination}
              onChangeText={(v) => {
                edit(() => setDestination(v));
                setConfirmed(false);
              }}
              placeholder="Landhi, landmark or exact address"
              style={ui.input}
            />
            <TravelQuestionAudio stage="destination" />
            <VoiceDestination
              onIntent={(intent) => {
                edit(() => {
                  if (intent.destinationText)
                    setDestination(intent.destinationText);
                  if (intent.budgetPkr !== null)
                    setBudget(String(intent.budgetPkr));
                  if (intent.maxMinutes !== null)
                    setMinutes(String(intent.maxMinutes));
                  if (intent.preference !== null) setPref(intent.preference);
                });
                setConfirmed(false);
              }}
              onUse={(value) => {
                edit(() => setDestination(value));
                setConfirmed(false);
              }}
            />
            {destination.trim() !== "" && (
              <View style={s.confirm}>
                <Text style={ui.title}>{destination}</Text>
                <Text style={ui.note}>
                  In this sample, every destination leads to the same made-up
                  stop.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => edit(() => setConfirmed(true))}
                  style={[ui.button, confirmed && ui.secondary]}
                >
                  <Text style={confirmed ? ui.secondaryText : ui.buttonText}>
                    {confirmed
                      ? "Destination confirmed ✓"
                      : "Confirm destination"}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
          {confirmed && (
            <View style={ui.panel}>
              <Text style={ui.title}>Budget and time</Text>
              <TravelQuestionAudio stage="preferences" />
              <View style={ui.row}>
                <View style={s.grow}>
                  <Text style={s.fieldLabel}>Budget (Rs)</Text>
                  <TextInput
                    accessibilityLabel="Budget"
                    style={ui.input}
                    value={budget}
                    onChangeText={(v) => edit(() => setBudget(v))}
                    keyboardType="numeric"
                  />
                </View>
                <View style={s.grow}>
                  <Text style={s.fieldLabel}>Minutes available</Text>
                  <TextInput
                    accessibilityLabel="Minutes available"
                    style={ui.input}
                    value={minutes}
                    onChangeText={(v) => edit(() => setMinutes(v))}
                    keyboardType="numeric"
                  />
                </View>
              </View>
              <View style={s.segments}>
                {(["cheapest", "fastest", "balanced"] as const).map((p) => (
                  <Pressable
                    key={p}
                    accessibilityRole="button"
                    accessibilityState={{ selected: pref === p }}
                    onPress={() => edit(() => setPref(p))}
                    style={[s.segment, pref === p && s.segmentOn]}
                  >
                    <Text style={[s.segmentText, pref === p && s.segmentTextOn]}>
                      {p}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {!valid && (
                <Text style={ui.error}>
                  Enter a non-negative budget and a positive travel time.
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={!valid}
                onPress={() => setSearched(true)}
                style={[ui.button, !valid && ui.disabled]}
              >
                <Text style={ui.buttonText}>Find my journey</Text>
              </Pressable>
            </View>
          )}
        </View>
        <View style={[s.stack, wide && s.column]}>
          {wide && !searched && (
            <View style={s.empty}>
              <Image source={busIcon} style={s.emptyIcon} tintColor={color.green} />
              <Text style={ui.title}>Your buses will show here</Text>
              <Text style={[ui.note, s.center]}>
                {confirmed
                  ? "Check your budget and time, then find your journey."
                  : "Type or say a destination, then confirm it."}
              </Text>
            </View>
          )}
          {searched && (
            <View style={ui.panel}>
              <Text style={ui.title}>Choose your transport</Text>
              <View style={ui.row}>
                <View style={[s.mode, s.modeOn]}>
                  <Image source={busIcon} style={s.modeIcon} tintColor={color.ink} />
                  <Text style={s.modeText}>Bus</Text>
                </View>
                <View style={s.mode}>
                  <Text style={s.modeText}>Bike</Text>
                  <Text style={s.soon}>Coming soon</Text>
                </View>
                <View style={s.mode}>
                  <Text style={s.modeText}>Car</Text>
                  <Text style={s.soon}>Coming soon</Text>
                </View>
              </View>
              {choices.length === 0 ? (
                <Text style={ui.error}>
                  {search.error ||
                    "No demo journey fits your budget and time. Adjust preferences."}
                </Text>
              ) : (
                choices.slice(0, 3).map((p, i) => (
                  <Pressable
                    key={i}
                    accessibilityRole="button"
                    accessibilityState={{ selected: plan === p }}
                    onPress={() => setPlan(p)}
                    style={[s.option, plan === p && ui.chosen]}
                  >
                    <View style={s.fare}>
                      <Text style={ui.figure}>Rs {p.farePkr}</Text>
                      <Text style={s.minutes}>{p.minutes} min</Text>
                    </View>
                    <Text style={ui.title}>
                      {p.legs
                        .filter((x) => x.kind === "bus")
                        .map((x) => x.routeName)
                        .join(", then ")}
                    </Text>
                    <Text style={ui.note}>
                      {p.transfers === 0
                        ? "No change"
                        : p.transfers === 1
                          ? "1 change"
                          : `${p.transfers} changes`}
                      , about {p.walkingMeters} m walking
                    </Text>
                  </Pressable>
                ))
              )}
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push("/shared-transport")}
                style={[ui.button, ui.secondary]}
              >
                <Text style={ui.secondaryText}>
                  Chingchi / shared rickshaw · route guidance only
                </Text>
              </Pressable>
            </View>
          )}
          {plan && (
            <View style={ui.panel}>
              <Text style={ui.title}>Your journey</Text>
              <View>
                {plan.legs.map((l, i) => (
                  <View key={i} style={s.leg}>
                    <View style={s.rail}>
                      <View style={[s.dot, l.kind === "walk" && s.dotWalk]} />
                      {i < plan.legs.length - 1 && <View style={s.line} />}
                    </View>
                    <View style={s.legText}>
                      <Text style={ui.title}>
                        {l.kind === "walk" ? "Walk" : l.routeName}
                      </Text>
                      <Text style={ui.note}>
                        {l.kind === "walk"
                          ? `${l.meters} m, about ${l.minutes} min`
                          : `${stopName(l.board)} to ${stopName(l.alight)}, Rs ${l.farePkr}`}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  choose({ destination, plan });
                  router.push("/trip");
                }}
                style={ui.button}
              >
                <Text style={ui.buttonText}>Start journey</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
      <View style={s.more}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/passenger-planner")}
        >
          <Text style={ui.link}>Verified public transport planner</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/shared-transport")}
        >
          <Text style={ui.link}>Chingchi &amp; shared rickshaw guidance</Text>
        </Pressable>
      </View>
    </Page>
  );
}
const s = StyleSheet.create({
  nav: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    marginBottom: 10,
  },
  brandRow: { flexDirection: "row", alignItems: "center" },
  mark: { width: 60, height: 60, marginLeft: -12, marginRight: -4, marginVertical: -8 },
  brand: { fontSize: 25, lineHeight: 32, fontWeight: "800" },
  account: {
    minHeight: 44,
    maxWidth: 180,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: color.ink,
    borderRadius: 10,
  },
  accountText: { fontSize: 15, fontWeight: "700" },
  head: { fontSize: 38, lineHeight: 40, fontWeight: "800" },
  headNote: { fontSize: 17, lineHeight: 24 },
  sample: { backgroundColor: color.yellowTint, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14 },
  sampleText: { fontSize: 14, lineHeight: 21, color: "#5A3F00" },
  columns: { flexDirection: "row", gap: 20, alignItems: "flex-start" },
  column: { flex: 1, minWidth: 0 },
  stack: { gap: 16 },
  confirm: { gap: 10, borderTopWidth: 1, borderColor: color.line, paddingTop: 14 },
  grow: { flex: 1, minWidth: 130, gap: 4 },
  fieldLabel: { fontSize: 14, lineHeight: 20, fontWeight: "700" },
  segments: { flexDirection: "row", borderWidth: 1.5, borderColor: color.green, borderRadius: 10, overflow: "hidden" },
  segment: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: color.green },
  segmentText: { fontSize: 15, fontWeight: "700", color: color.green, textTransform: "capitalize" },
  segmentTextOn: { color: color.white },
  empty: {
    minHeight: 300,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: 24,
    borderRadius: 14,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#A9C2B8",
  },
  emptyIcon: { width: 44, height: 44, marginBottom: 6 },
  center: { textAlign: "center" },
  mode: {
    flex: 1,
    minWidth: 84,
    minHeight: 60,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: color.sheet,
    padding: 8,
  },
  modeOn: { backgroundColor: color.yellow },
  modeIcon: { width: 22, height: 22 },
  modeText: { fontSize: 15, fontWeight: "700" },
  soon: { fontSize: 13, lineHeight: 18, color: color.muted },
  option: { padding: 16, borderWidth: 1.5, borderColor: color.line, borderRadius: 10, gap: 2 },
  fare: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  minutes: { fontSize: 20, lineHeight: 28, fontWeight: "800" },
  leg: { flexDirection: "row", gap: 14 },
  rail: { width: 16, alignItems: "center" },
  dot: { width: 16, height: 16, borderRadius: 8, marginTop: 4, backgroundColor: color.green },
  dotWalk: { backgroundColor: color.white, borderWidth: 3, borderColor: color.green },
  line: { flex: 1, width: 4, backgroundColor: color.green },
  legText: { flex: 1, paddingBottom: 14 },
  more: { gap: 2 },
});
