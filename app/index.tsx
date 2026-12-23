import { StatusBar } from "expo-status-bar";
import React, { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { planJourneys } from "../src/domain/routeEngine";
import type { Plan, Preference } from "../src/domain/routeEngine";
import {
  demoStops,
  demoRoutes,
  demoOrigin,
  demoDestination,
} from "../src/demo/fixtures";
import { useRouter } from "expo-router";
import { useDemoSession } from "../src/demo/session";
import VoiceDestination from "../src/components/VoiceDestination";
import TravelQuestionAudio from "../src/components/TravelQuestionAudio";
import { useAuth } from "../src/auth/AuthProvider";
const palette = {
  ink: "#15332D",
  green: "#006B51",
  bg: "#F3F7F2",
  white: "#FFFFFF",
  muted: "#587068",
  border: "#DCE7DD",
  lime: "#C8F56B",
};
export default function Home() {
  const router = useRouter();
  const { profile } = useAuth();
  const { choose } = useDemoSession();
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
  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.wrap}
      keyboardShouldPersistTaps="handled"
    >
      <StatusBar style="dark" />
      <View style={s.nav}>
        <Text accessibilityRole="header" style={s.brand}>
          HopLane<Text style={{ color: palette.green }}>●</Text>
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/account")}
        >
          <Text style={s.tag}>
            {profile ? profile.display_name : "ACCOUNT"}
          </Text>
        </Pressable>
      </View>
      {profile?.role === "driver" && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/verified-driver")}
          style={s.secondary}
        >
          <Text style={s.secondaryText}>Verified driver panel</Text>
        </Pressable>
      )}
      {profile?.role === "admin" && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/admin")}
          style={s.secondary}
        >
          <Text style={s.secondaryText}>Admin operations</Text>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" onPress={() => router.push("/passenger-planner")} style={s.secondary}>
        <Text style={s.secondaryText}>Verified public transport planner</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push("/shared-transport")} style={s.secondary}>
        <Text style={s.secondaryText}>Chingchi &amp; shared rickshaw guidance</Text>
      </Pressable>
      <View style={s.hero}>
        <Text style={s.kicker}>YOUR CITY, ONE JOURNEY AT A TIME</Text>
        <Text style={s.head}>Where are you going?</Text>
        <Text style={s.heroNote}>Manzil bolo, raasta hum batayenge.</Text>
        <Text style={s.smallHero}>
          Synthetic route data • no live transport directions yet
        </Text>
      </View>
      <View style={s.section}>
        <Text style={s.label}>1 · Destination</Text>
        <TravelQuestionAudio stage="destination" />
        <TextInput
          accessibilityLabel="Destination"
          value={destination}
          onChangeText={(v) => {
            edit(() => setDestination(v));
            setConfirmed(false);
          }}
          placeholder="Landhi, landmark or exact address"
          placeholderTextColor={palette.muted}
          style={s.input}
        />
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
            <Text style={s.title}>Confirm demo destination</Text>
            <Text style={s.note}>
              {destination} — mapped to a fictional sample endpoint, not a
              verified address.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => edit(() => setConfirmed(true))}
              style={s.primary}
            >
              <Text style={s.buttonText}>
                {confirmed ? "Destination confirmed ✓" : "Confirm destination"}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
      {confirmed && (
        <View style={s.section}>
          <Text style={s.label}>2 · Your travel preferences</Text>
          <TravelQuestionAudio stage="preferences" />
          <View style={s.row}>
            <View style={s.grow}>
              <Text style={s.small}>Budget (PKR)</Text>
              <TextInput
                accessibilityLabel="Budget"
                style={s.input}
                value={budget}
                onChangeText={(v) => edit(() => setBudget(v))}
                keyboardType="numeric"
              />
            </View>
            <View style={s.grow}>
              <Text style={s.small}>Minutes available</Text>
              <TextInput
                accessibilityLabel="Minutes available"
                style={s.input}
                value={minutes}
                onChangeText={(v) => edit(() => setMinutes(v))}
                keyboardType="numeric"
              />
            </View>
          </View>
          <View style={s.row}>
            {(["cheapest", "fastest", "balanced"] as const).map((p) => (
              <Pressable
                key={p}
                accessibilityRole="button"
                onPress={() => edit(() => setPref(p))}
                style={[s.pill, pref === p && s.selected]}
              >
                <Text style={[s.pillText, pref === p && { color: "white" }]}>
                  {p}
                </Text>
              </Pressable>
            ))}
          </View>
          {!valid && (
            <Text style={s.error}>
              Enter a non-negative budget and a positive travel time.
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            disabled={!valid}
            onPress={() => setSearched(true)}
            style={[s.primary, !valid && { opacity: 0.45 }]}
          >
            <Text style={s.buttonText}>Find my journey</Text>
          </Pressable>
        </View>
      )}
      {searched && (
        <View style={s.section}>
          <Text style={s.label}>3 · Choose your transport</Text>
          <View style={s.row}>
            <View style={[s.mode, s.selected]}>
              <Text style={{ color: "white", fontWeight: "700" }}>🚌 Bus</Text>
            </View>
            <View style={s.mode}>
              <Text style={s.title}>Bike</Text>
              <Text style={s.small}>Coming soon</Text>
            </View>
            <View style={s.mode}>
              <Text style={s.title}>Car</Text>
              <Text style={s.small}>Coming soon</Text>
            </View>
          </View>
          <Pressable accessibilityRole="button" onPress={() => router.push("/shared-transport")} style={s.secondary}>
            <Text style={s.secondaryText}>Chingchi / shared rickshaw · route guidance only</Text>
          </Pressable>
          {choices.length === 0 ? (
            <Text style={s.error}>
              {search.error || "No demo journey fits your budget and time. Adjust preferences."}
            </Text>
          ) : (
            choices.slice(0, 3).map((p, i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                onPress={() => setPlan(p)}
                style={[
                  s.option,
                  plan === p && { borderColor: palette.green, borderWidth: 2 },
                ]}
              >
                <Text style={s.title}>
                  {p.legs
                    .filter((x) => x.kind === "bus")
                    .map((x) => x.routeName)
                    .join(" → ")}
                </Text>
                <Text style={s.price}>
                  Rs {p.farePkr} · {p.minutes} min
                </Text>
                <Text style={s.note}>
                  {p.transfers} transfer(s) · {p.walkingMeters} m estimated
                  walking
                </Text>
              </Pressable>
            ))
          )}
        </View>
      )}
      {plan && (
        <View style={s.section}>
          <Text style={s.label}>4 · Your journey</Text>
          {plan.legs.map((l, i) => (
            <View key={i} style={s.leg}>
              <Text style={s.title}>
                {i + 1}. {l.kind === "walk" ? "Walk" : l.routeName}
              </Text>
              <Text style={s.note}>
                {l.kind === "walk"
                  ? `${l.meters} m · ${l.minutes} min`
                  : `${l.board} → ${l.alight} · Rs ${l.farePkr}`}
              </Text>
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              choose({ destination, plan });
              router.push("/trip");
            }}
            style={s.primary}
          >
            <Text style={s.buttonText}>Start journey</Text>
          </Pressable>
          <Text style={s.note}>
            Journey uses only the selected synthetic plan.
          </Text>
        </View>
      )}
      <Text style={s.footer}>HopLane • Karachi mobility prototype</Text>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.bg },
  wrap: {
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    padding: 20,
    gap: 14,
    paddingBottom: 52,
  },
  nav: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  brand: {
    fontSize: 30,
    fontWeight: "900",
    color: palette.ink,
    letterSpacing: -1,
  },
  tag: {
    color: palette.green,
    fontSize: 11,
    fontWeight: "800",
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 20,
    padding: 8,
  },
  hero: { padding: 24, backgroundColor: palette.ink, borderRadius: 22 },
  kicker: {
    color: palette.lime,
    fontSize: 10,
    letterSpacing: 1.2,
    fontWeight: "800",
  },
  head: {
    fontWeight: "800",
    color: palette.white,
    fontSize: 32,
    lineHeight: 38,
    marginVertical: 8,
  },
  heroNote: { color: palette.white, fontSize: 16 },
  smallHero: { color: "#BBDBD0", fontSize: 11, marginTop: 12 },
  section: {
    backgroundColor: palette.white,
    borderRadius: 18,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: palette.border,
  },
  label: { fontWeight: "800", fontSize: 16, color: palette.ink },
  input: {
    padding: 14,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 12,
    color: palette.ink,
    minHeight: 50,
    fontSize: 15,
    backgroundColor: palette.bg,
  },
  secondary: {
    padding: 13,
    borderColor: palette.green,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
  },
  secondaryText: { color: palette.green, fontWeight: "700" },
  confirm: { gap: 9 },
  title: { fontWeight: "700", color: palette.ink, fontSize: 15 },
  note: { color: palette.muted, fontSize: 13, lineHeight: 19 },
  primary: {
    padding: 15,
    backgroundColor: palette.green,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonText: { color: "white", fontWeight: "800", fontSize: 15 },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  grow: { flex: 1, minWidth: 130, gap: 8 },
  small: { fontSize: 11, color: palette.muted, fontWeight: "600" },
  pill: {
    flexGrow: 1,
    alignItems: "center",
    padding: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: palette.border,
  },
  selected: { backgroundColor: palette.green, borderColor: palette.green },
  pillText: {
    fontWeight: "700",
    fontSize: 13,
    color: palette.ink,
    textTransform: "capitalize",
  },
  mode: {
    flex: 1,
    minWidth: 80,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 12,
    borderRadius: 11,
    gap: 5,
  },
  option: {
    padding: 15,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 14,
    gap: 5,
  },
  price: { fontSize: 19, color: palette.green, fontWeight: "800" },
  error: { color: "#A52828", fontWeight: "700" },
  leg: {
    borderLeftWidth: 3,
    borderLeftColor: palette.green,
    paddingLeft: 12,
    gap: 5,
    paddingVertical: 6,
  },
  footer: {
    textAlign: "center",
    color: palette.muted,
    fontSize: 12,
    padding: 15,
  },
});
