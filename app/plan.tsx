import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Image, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text, TextInput } from "../src/ui/text";
import Page from "../src/ui/Page";
import { ui } from "../src/ui/styles";
import { color } from "../src/ui/theme";
import { karachiRoutes, officialRoutes, unofficialRoutes } from "../src/routes/karachi";
import { fareText, planTrips } from "../src/routes/planTrips";
import type { BusTrip, Order } from "../src/routes/planTrips";
import { groupStops, groupTitle, groupTrips, otherBuses } from "../src/routes/groupTrips";
import type { TripGroup } from "../src/routes/groupTrips";
import { exampleTrips } from "../src/routes/exampleTrips";
import StopField from "../src/routes/StopField";
import { beginTrip } from "../src/routes/tripStore";
import { useLocalSearchParams, useRouter } from "expo-router";
import VoiceDestination from "../src/components/VoiceDestination";
import TravelQuestionAudio from "../src/components/TravelQuestionAudio";
import BusTimesNote from "../src/routes/BusTimesNote";
import ReportRoute from "../src/beta/ReportRoute";
import { useAuth } from "../src/auth/AuthProvider";
const orders: [Order, string][] = [["balanced", "Fewest changes"], ["fastest", "Fewest stops"], ["cheapest", "Lowest fare"]];
const changes = (trip: BusTrip) =>
  trip.rides.length === 1
    ? "No change"
    : `${trip.rides.length === 2 ? "1 change" : `${trip.rides.length - 1} changes`} at ${trip.rides.slice(1).map((r) => r.from).join(" and ")}`;
const busIcon = require("../assets/brand/tab-bus.png");
export default function Home() {
  const router = useRouter();
  const { profile, member } = useAuth();
  const { to } = useLocalSearchParams<{ to?: string }>();
  const wide = useWindowDimensions().width >= 1040;
  const [fromText, setFromText] = useState("");
  const [toText, setToText] = useState("");
  const [from, setFrom] = useState<string | null>(null);
  const [destination, setDestination] = useState<string | null>(null);
  const [budget, setBudget] = useState("");
  const [order, setOrder] = useState<Order>("balanced");
  const [chingchi, setChingchi] = useState(true);
  const [plan, setPlan] = useState<TripGroup | null>(null);
  const money = budget.trim() === "" ? Infinity : Number(budget);
  const valid = !Number.isNaN(money) && money >= 0;
  const ready = !!from && !!destination && from !== destination && valid;
  const choices = useMemo(
    () => (ready ? groupTrips(planTrips(karachiRoutes, from, destination, { budget: money, order, chingchi, limit: 60 })).slice(0, 5) : []),
    [ready, from, destination, money, order, chingchi],
  );
  const edit = (f: () => void) => {
    f();
    setPlan(null);
  };
  const askFor = (place: string) =>
    edit(() => {
      setToText(place);
      setDestination(null);
    });
  const page = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const results = useRef<React.ComponentRef<typeof View>>(null);
  // Once per pair of stops, so changing the budget doesn't move the page.
  const pair = from && destination && from !== destination ? `${from}|${destination}` : null;
  useEffect(() => {
    if (!pair) return;
    if (Platform.OS !== "web") Keyboard.dismiss();
    // The suggestions above the results close first; measure after that.
    const timer = setTimeout(() => {
      const content = page.current?.getInnerViewRef() as unknown as React.ComponentRef<typeof View> | null;
      if (content) results.current?.measureLayout(content, (_x, y) => page.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }), () => {});
    }, 100);
    return () => clearTimeout(timer);
  }, [pair]);
  // The website's first screen hands over what the person typed there.
  useEffect(() => {
    if (typeof to === "string" && to.trim()) askFor(to.trim().slice(0, 120));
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
            {profile ? profile.display_name : member ? "Account" : "Sign in"}
          </Text>
        </Pressable>
      </View>
      <Text style={s.head}>Where are you going?</Text>
      <Text style={s.headNote}>Manzil bolo, raasta hum batayenge.</Text>
    </>
  );
  return (
    <Page header={header} wide scrollRef={page}>
      <View style={s.sample}>
        <Text style={s.sampleText}>
          {officialRoutes.length} operator-listed routes and {unofficialRoutes.length} local bus and
          chingchi routes. Those marked unconfirmed come from riders' lists, so ask the
          conductor before you board.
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
            <Text style={s.fieldLabel}>Try an example trip</Text>
            <View style={s.examples}>
              {exampleTrips.map((t) => (
                <Pressable
                  key={`${t.from} ${t.to}`}
                  accessibilityRole="button"
                  onPress={() => edit(() => { setFromText(t.from); setFrom(t.from); setToText(t.to); setDestination(t.to); })}
                  style={s.example}
                >
                  <Text style={s.exampleText}>{t.from} to {t.to}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={ui.title}>From</Text>
            <StopField
              label="From stop"
              query={fromText}
              selected={from}
              onQuery={(v) => edit(() => { setFromText(v); setFrom(null); })}
              onSelect={(v) => edit(() => { setFromText(v); setFrom(v); })}
            />
            <Text style={ui.title}>To</Text>
            <StopField
              label="Destination"
              query={toText}
              selected={destination}
              onQuery={askFor}
              onSelect={(v) => edit(() => { setToText(v); setDestination(v); })}
            />
            <TravelQuestionAudio stage="destination" />
            <VoiceDestination
              onIntent={(intent) => {
                if (intent.destinationText) askFor(intent.destinationText);
                edit(() => {
                  if (intent.budgetPkr !== null) setBudget(String(intent.budgetPkr));
                  if (intent.preference !== null) setOrder(intent.preference);
                });
              }}
              onUse={askFor}
            />
            {!!from && from === destination && (
              <Text style={ui.error}>Choose two different stops.</Text>
            )}
          </View>
          <View style={ui.panel}>
            <Text style={ui.title}>Budget and choices</Text>
            <TravelQuestionAudio stage="budget" />
            <View style={s.grow}>
              <Text style={s.fieldLabel}>Budget in rupees (optional)</Text>
              <TextInput
                accessibilityLabel="Budget"
                style={ui.input}
                value={budget}
                onChangeText={(v) => edit(() => setBudget(v))}
                keyboardType="numeric"
                placeholder="Any fare"
              />
            </View>
            <View style={s.segments}>
              {orders.map(([value, label]) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  aria-selected={order === value}
                  onPress={() => edit(() => setOrder(value))}
                  style={[s.segment, order === value && s.segmentOn]}
                >
                  <Text style={[s.segmentText, order === value && s.segmentTextOn]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <View style={s.segments}>
              {([[true, "Buses and chingchi"], [false, "Buses only"]] as const).map(([value, label]) => (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  aria-selected={chingchi === value}
                  onPress={() => edit(() => setChingchi(value))}
                  style={[s.segment, chingchi === value && s.segmentOn]}
                >
                  <Text style={[s.segmentText, chingchi === value && s.segmentTextOn]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            {!valid && <Text style={ui.error}>Enter the budget as a number, or leave it empty.</Text>}
          </View>
        </View>
        <View ref={results} style={[s.stack, wide && s.column]}>
          {wide && !ready && (
            <View style={s.empty}>
              <Image source={busIcon} style={s.emptyIcon} tintColor={color.green} />
              <Text style={ui.title}>Your buses will show here</Text>
              <Text style={[ui.note, s.center]}>Choose where you start and where you're going.</Text>
            </View>
          )}
          {ready && (
            <View style={ui.panel}>
              <Text style={ui.title}>{from} to {destination}</Text>
              {choices.length === 0 ? (
                <Text style={ui.error}>
                  {Number.isFinite(money) || !chingchi
                    ? `No listed route fits these choices. Try ${[Number.isFinite(money) && "a higher budget", !chingchi && "including chingchi"].filter(Boolean).join(" or ")}.`
                    : "No listed route joins these stops within two changes. Try a bigger stop nearby."}
                </Text>
              ) : (
                choices.map((g) => { const p = g.best; return (
                  <Pressable
                    key={p.rides.map((r) => r.id).join()}
                    accessibilityRole="button"
                    aria-selected={plan === g}
                    onPress={() => setPlan(g)}
                    style={[s.option, plan === g && ui.chosen]}
                  >
                    <Text style={ui.figure}>{groupTitle(g)}</Text>
                    <Text style={ui.title}>{fareText(p.fare)}</Text>
                    <Text style={ui.note}>
                      {changes(p)}, {groupStops(g)}
                      {p.rides.some((r) => r.mode === "chingchi") ? ", includes chingchi" : ""}
                    </Text>
                    {p.rides.some((r) => !r.official) && <Text style={s.unconfirmed}>Unconfirmed route</Text>}
                  </Pressable>
                ); })
              )}
              <Text style={ui.note}>
                Fares are reported ranges that depend on distance. Choose a trip to
                see when its bus may come, as far as other riders' taps can tell.
              </Text>
            </View>
          )}
          {plan && (
            <View style={ui.panel}>
              <Text style={ui.title}>Your journey</Text>
              <View>
                {plan.best.rides.map((r, i) => (
                  <View key={r.id} style={s.leg}>
                    <View style={s.rail}>
                      <View style={s.dot} />
                      {i < plan.best.rides.length - 1 && <View style={s.line} />}
                    </View>
                    <View style={s.legText}>
                      <Text style={ui.title}>{r.code}, {r.kind.toLowerCase()} towards {r.towards}</Text>
                      <Text style={ui.note}>
                        Get on at {r.from}, get off at {r.to}, {r.stops.length - 1} {r.stops.length === 2 ? "stop" : "stops"} later. {fareText(r.fare)}.
                      </Text>
                      {(!r.official || r.note) && (
                        <Text style={s.unconfirmed}>
                          {[!r.official && "Unconfirmed route.", r.note].filter(Boolean).join(" ")}
                        </Text>
                      )}
                      {i === 0 && member && <BusTimesNote ride={r} />}
                      {otherBuses(plan, i).map((o) => (
                        <Text key={o.code} style={ui.note}>
                          Or take {o.code} towards {o.towards}.{o.note ? ` ${o.note}` : ""}
                        </Text>
                      ))}
                      {member && <ReportRoute key={`${r.id} ${r.from} ${r.to}`} code={r.code} from={r.from} to={r.to} />}
                    </View>
                  </View>
                ))}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  beginTrip(plan.best);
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
          <Text style={ui.link}>Live routes with bus tracking</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/shared-transport")}
        >
          <Text style={ui.link}>All chingchi routes</Text>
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
  grow: { gap: 4 },
  fieldLabel: { fontSize: 14, lineHeight: 20, fontWeight: "700" },
  examples: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  example: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderWidth: 1.5, borderColor: color.green, borderRadius: 10, backgroundColor: color.greenTint },
  exampleText: { fontSize: 15, fontWeight: "700", color: color.green },
  segments: { flexDirection: "row", borderWidth: 1.5, borderColor: color.green, borderRadius: 10, overflow: "hidden" },
  segment: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", padding: 6 },
  segmentOn: { backgroundColor: color.green },
  segmentText: { fontSize: 15, fontWeight: "700", color: color.green, textAlign: "center" },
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
  option: { padding: 16, borderWidth: 1.5, borderColor: color.line, borderRadius: 10, gap: 2 },
  unconfirmed: { fontSize: 14, lineHeight: 21, color: "#5A3F00", fontWeight: "700" },
  leg: { flexDirection: "row", gap: 14 },
  rail: { width: 16, alignItems: "center" },
  dot: { width: 16, height: 16, borderRadius: 8, marginTop: 4, backgroundColor: color.green },
  line: { flex: 1, width: 4, backgroundColor: color.green },
  legText: { flex: 1, paddingBottom: 14 },
  more: { gap: 2 },
});
