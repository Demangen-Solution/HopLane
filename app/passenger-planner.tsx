import React, { useEffect, useRef, useState } from "react";
import VoiceDestination from "../src/components/VoiceDestination";
import TravelQuestionAudio from "../src/components/TravelQuestionAudio";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Location from "expo-location";
import { useAuth } from "../src/auth/AuthProvider";
import { supabase } from "../src/auth/client";
import { useRouter } from "expo-router";
import type { Catalogue, Criteria } from "../src/catalogue/planner";
import { createBusCatalogueCache } from "../src/catalogue/offline";
import { offlineStorage } from "../src/offline/storage";
import {
  criteriaFor,
  currentSelection,
  parseCatalogue,
  parseTripId,
  planCatalogue,
  startArgs,
  tripRejection,
} from "../src/catalogue/planner";
import type { Coord, Plan, Preference, Stop } from "../src/domain/routeEngine";

const busCache=createBusCatalogueCache(offlineStorage);
async function loadCatalogue() {
  if (!supabase) throw new Error("Authenticated service is not configured.");
  const { data, error } = await supabase.rpc("get_route_catalogue");
  if (error)
    throw new Error("Verified routes unavailable. Check connection and retry.");
  const result=parseCatalogue(data);
  await busCache.save(result).catch(()=>{});
  return result;
}
function Button({
  title,
  onPress,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[s.button, disabled && s.disabled]}
    >
      <Text style={s.buttonText}>{title}</Text>
    </Pressable>
  );
}
function StopPicker({
  title,
  stops,
  selected,
  onSelect,
  disabled,
  suggestion,
}: {
  title: string;
  stops: Stop[];
  selected?: string;
  onSelect: (stop: Stop) => void;
  disabled: boolean;
  suggestion?: { text: string } | null;
}) {
  const [query, setQuery] = useState("");
  // A new object each time, so repeating the same words applies them again.
  useEffect(()=>{if(suggestion)setQuery(suggestion.text);},[suggestion]);
  const hits = stops.filter((st) =>
    st.name.toLowerCase().includes(query.toLowerCase().trim()),
  );
  return (
    <View style={s.card}>
      <Text style={s.title}>{title}</Text>
      <TextInput
        accessibilityLabel={title + " filter"}
        style={s.input}
        editable={!disabled}
        value={query}
        onChangeText={setQuery}
        placeholder="Filter verified bus stops"
      />
      <Text>
        {hits.length} matching stops
        {hits.length > 15 ? " — refine search to see more" : ""}
      </Text>
      {hits.slice(0, 15).map((st) => (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: selected === st.id, disabled }}
          disabled={disabled}
          key={st.id}
          onPress={() => onSelect(st)}
          style={[s.option, selected === st.id && s.selected]}
        >
          <Text>{st.name}</Text>
          <Text style={s.note}>
            {st.lat.toFixed(5)}, {st.lon.toFixed(5)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
function Planner({ accountId, offlineOnly=false }: { accountId: string; offlineOnly?: boolean }) {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [origin, setOrigin] = useState<Coord | null>(null),
    [originId, setOriginId] = useState<string>(),
    [destination, setDestination] = useState<Stop | null>(null),
    [budget, setBudget] = useState("150"),
    [minutes, setMinutes] = useState("60"),
    [preference, setPreference] = useState<Preference>("balanced"),
    [plans, setPlans] = useState<Plan[]>([]),
    [criteria, setCriteria] = useState<Criteria | null>(null),
    [selected, setSelected] = useState<number | null>(null),
    [destinationSuggestion,setDestinationSuggestion]=useState<{text:string}|null>(null),
    [tripId, setTripId] = useState<string | null>(null);
  const [cached, setCached] = useState(false);
  const lock = useRef(false);
  const router = useRouter();
  const pendingTrip = useRef(false);
  const edit = () => {
    setPlans([]);
    setCriteria(null);
    setSelected(null);
    setMessage("");
  };
  const run = async (fn: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  };
  async function loadForPlanning() {
    if(offlineOnly){ const result=await busCache.read();if(!result)throw Error("No valid offline route snapshot. Connect to download routes.");setCached(true);return result; }
    try { const result=await loadCatalogue();setCached(false);return result; }
    catch { const result=await busCache.read();if(!result)throw Error("Verified routes unavailable. No valid offline snapshot.");setCached(true);return result; }
  }
  const refresh = () =>
    void run(async () => {
      edit();
      setCatalogue(null);
      setOrigin(null);
      setOriginId(undefined);
      setDestination(null);
      setCatalogue(await loadForPlanning());
    });
  const gps = () =>
    void run(async () => {
      edit();
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted")
        throw new Error(
          "Location permission not granted. Choose an origin stop instead.",
        );
      const result = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (result.coords.accuracy === null || result.coords.accuracy > 100)
        throw new Error(
          "GPS accuracy unavailable or too low. Choose an origin stop instead.",
        );
      setOrigin({ lat: result.coords.latitude, lon: result.coords.longitude });
      setOriginId(undefined);
    });
  return (
    <ScrollView
      contentContainerStyle={s.wrap}
      keyboardShouldPersistTaps="handled"
    >
      <Text accessibilityRole="header" style={s.heading}>
        Plan a verified bus trip
      </Text>
      <Button title="Resume active trip" disabled={busy || offlineOnly} onPress={() => void run(async () => {
        if (!supabase) throw new Error("Service unavailable");
        const { data, error } = await supabase.from("trips").select("id").eq("passenger_id", accountId).eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (error) throw new Error("Could not check your active trip.");
        if (!data) { pendingTrip.current = false; throw new Error("No active trip found."); }
        router.push({pathname:"/active-trip",params:{tripId:parseTripId(data.id)}});
      })} />
      <Text style={s.note}>
        Verified catalogue with optional offline snapshot. Stops are confirmed by an administrator;
        no guessed address or live fare. Walking distances and journey times are
        estimates, not turn-by-turn directions.
      </Text>
      {tripId ? (
        <View style={s.card}>
          <Text style={s.title}>Trip created</Text>
          <Text selectable>{tripId}</Text>
          <Text>Trip preparation is complete.</Text>
          <Button
            title="Open active trip"
            onPress={() =>
              router.push({
                pathname: "/active-trip",
                params: { tripId },
              } as never)
            }
          />
          <Button
            title="Plan another trip"
            onPress={() => {
              // The server still refuses a second trip while one is active.
              pendingTrip.current = false;
              edit();
              setTripId(null);
            }}
          />
        </View>
      ) : (
        <>
          <Button
            title={catalogue ? "Refresh catalogue" : "Load verified routes"}
            disabled={busy}
            onPress={refresh}
          />
          {busy && <Text accessibilityLiveRegion="polite">Working…</Text>}
          {!!message && (
            <Text accessibilityRole="alert" style={s.error}>
              {message}
            </Text>
          )}
          {cached && <Text style={s.note}>OFFLINE SNAPSHOT · Last downloaded routes and estimates only. Actual bus availability is unknown. Connect before starting trip.</Text>}
          {catalogue &&
            (!catalogue.routes.length ? (
              <Text accessibilityRole="alert">
                No verified active routes available for the current service
                window. No trip can be planned.
              </Text>
            ) : (
              <>
                <Text style={s.note}>
                  Verified catalogue fetched{" "}
                  {new Date(catalogue.fetchedAt).toLocaleTimeString()} •{" "}
                  {catalogue.routes.length} active route patterns
                </Text>
                <Button
                  title="Use current GPS origin"
                  disabled={busy}
                  onPress={gps}
                />
                {origin && !originId && (
                  <Text>
                    GPS origin: {origin.lat.toFixed(5)}, {origin.lon.toFixed(5)}
                  </Text>
                )}
                <StopPicker
                  title="Origin stop"
                  stops={catalogue.stops}
                  selected={originId}
                  disabled={busy}
                  onSelect={(st) => {
                    edit();
                    setOrigin(st);
                    setOriginId(st.id);
                  }}
                />
                <TravelQuestionAudio stage="destination" />
                {!offlineOnly && <VoiceDestination onUse={(text)=>{edit();setDestination(null);setDestinationSuggestion({text});}} onIntent={(intent)=>{
                  edit();setDestination(null);
                  if(intent.destinationText)setDestinationSuggestion({text:intent.destinationText});
                  if(intent.budgetPkr!==null)setBudget(String(intent.budgetPkr));
                  if(intent.maxMinutes!==null)setMinutes(String(intent.maxMinutes));
                  if(intent.preference!==null)setPreference(intent.preference);
                }} />}
                <Text style={s.note}>Choose the matching verified stop below. Voice suggestions are not geocoding or a confirmed destination.</Text>
                <StopPicker
                  title="Destination stop"
                  suggestion={destinationSuggestion}
                  stops={catalogue.stops}
                  selected={destination?.id}
                  disabled={busy}
                  onSelect={(st) => {
                    edit();
                    setDestination(st);
                  }}
                />
                {destination && (
                  <Text>Confirmed destination: {destination.name}</Text>
                )}
                <View style={s.card}>
                  <TravelQuestionAudio stage="preferences" />
                  <Text>Budget (PKR)</Text>
                  <TextInput
                    accessibilityLabel="Budget in PKR"
                    style={s.input}
                    keyboardType="numeric"
                    editable={!busy}
                    value={budget}
                    onChangeText={(v) => {
                      edit();
                      setBudget(v);
                    }}
                  />
                  <Text>Minutes available</Text>
                  <TextInput
                    accessibilityLabel="Minutes available"
                    style={s.input}
                    keyboardType="numeric"
                    editable={!busy}
                    value={minutes}
                    onChangeText={(v) => {
                      edit();
                      setMinutes(v);
                    }}
                  />
                  {(["cheapest", "fastest", "balanced"] as const).map((p) => (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: preference === p,
                        disabled: busy,
                      }}
                      disabled={busy}
                      key={p}
                      style={[s.option, preference === p && s.selected]}
                      onPress={() => {
                        edit();
                        setPreference(p);
                      }}
                    >
                      <Text>{p}</Text>
                    </Pressable>
                  ))}
                </View>
                <Button
                  title="Find matching bus routes"
                  disabled={busy || !origin || !destination}
                  onPress={() =>
                    void run(async () => {
                      edit();
                      if (!origin || !destination) return;
                      const latest = await loadForPlanning();
                      const c = criteriaFor(
                        origin,
                        destination,
                        budget,
                        minutes,
                        preference,
                      );
                      if (
                        !latest.stops.some(
                          (st) =>
                            st.id === destination.id &&
                            st.lat === destination.lat &&
                            st.lon === destination.lon,
                        ) ||
                        (originId &&
                          !latest.stops.some(
                            (st) =>
                              st.id === originId &&
                              st.lat === origin.lat &&
                              st.lon === origin.lon,
                          ))
                      )
                        throw new Error("Selected stop changed; refresh.");
                      const result = planCatalogue(latest, c);
                      setCatalogue(latest);
                      setCriteria(c);
                      setPlans(result);
                      if (!result.length)
                        setMessage(
                          "No verified bus route matches your budget, time and walking limits.",
                        );
                    })
                  }
                />
                {plans.map((p, i) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: selected === i,
                      disabled: busy,
                    }}
                    disabled={busy}
                    key={i}
                    style={[s.card, selected === i && s.selected]}
                    onPress={() => setSelected(i)}
                  >
                    <Text style={s.title}>
                      Option {i + 1} · {p.minutes} min (estimated) · PKR{" "}
                      {p.farePkr}
                      {p.legs.some(
                        (l) =>
                          l.kind === "bus" &&
                          catalogue.routes.find((r) => r.id === l.routeId)
                            ?.fareIsEstimate,
                      )
                        ? " (estimated)"
                        : ""}
                    </Text>
                    <Text>
                      {p.transfers} transfers · {p.walkingMeters} m estimated
                      walking
                    </Text>
                    {p.legs.map((l, j) => (
                      <Text key={j}>
                        {l.kind === "bus"
                          ? `${l.routeName} (${l.direction}): ${catalogue.stops.find((st) => st.id === l.board)?.name} → ${catalogue.stops.find((st) => st.id === l.alight)?.name}`
                          : `Estimated walk ${l.meters} m`}
                      </Text>
                    ))}
                  </Pressable>
                ))}
                {selected !== null && criteria && (
                  <Button
                    title={cached||offlineOnly?"Connect to start trip":"Confirm and start trip"}
                    disabled={busy || cached || offlineOnly}
                    onPress={() =>
                      void run(async () => {
                        if (pendingTrip.current)
                          throw new Error(
                            "Previous trip submission is unresolved. Tap Resume active trip to check it before retrying.",
                          );
                        const latest = await loadCatalogue();
                        if (
                          !destination ||
                          !latest.stops.some(
                            (st) =>
                              st.id === destination.id &&
                              st.lat === destination.lat &&
                              st.lon === destination.lon,
                          ) ||
                          (originId &&
                            !latest.stops.some(
                              (st) =>
                                st.id === originId &&
                                st.lat === criteria.origin.lat &&
                                st.lon === criteria.origin.lon,
                            ))
                        )
                          throw new Error("Selected stop changed; refresh.");
                        const matching = currentSelection(
                          plans[selected],
                          latest,
                          criteria,
                        );
                        if (!supabase) throw new Error("Service unavailable");
                        const { data: authState } = await supabase.auth.getSession();
                        if (authState.session?.user.id !== accountId) throw new Error("Account changed; reopen the planner.");
                        const args = startArgs(matching, criteria);
                        pendingTrip.current = true;
                        const { data, error, status } = await supabase.rpc(
                          "start_transit_trip",
                          args,
                        );
                        if (error) {
                          const rejected = tripRejection(status, error.message);
                          if (rejected) pendingTrip.current = false;
                          throw new Error(
                            rejected ??
                              "Trip creation could not be confirmed. Tap Resume active trip to check before starting another trip.",
                          );
                        }
                        setTripId(parseTripId(data));
                      })
                    }
                  />
                )}
              </>
            ))}
        </>
      )}
    </ScrollView>
  );
}
export default function PassengerPlanner() {
  const auth = useAuth();
  const router = useRouter();
  const [guestOffline,setGuestOffline]=useState(false);
  if(auth.configured && !auth.session && !auth.initializing && guestOffline) return <Planner key="public-offline" accountId="" offlineOnly />;
  if (
    !auth.configured ||
    !auth.session ||
    auth.initializing ||
    auth.profileLoading
  )
    return (
      <View style={s.wrap}>
        <Text style={s.heading}>Verified route planner</Text>
        <Text>
          {!auth.configured
            ? "Service is not configured. Real trip creation is disabled."
            : auth.initializing || auth.profileLoading
              ? "Checking account…"
              : "Sign in with a verified profile to plan a trip."}
        </Text>
        <Button title="Account" onPress={() => router.push("/account")} />
        {auth.configured && !auth.session && !auth.initializing && <Button title="Use downloaded routes (offline only)" onPress={()=>setGuestOffline(true)} />}
      </View>
    );
  return <Planner key={auth.session.user.id+":"+(auth.profile?"verified":"offline")} accountId={auth.session.user.id} offlineOnly={!auth.profile} />;
}
const s = StyleSheet.create({
  wrap: { padding: 20, gap: 12, backgroundColor: "#F3F7F2" },
  heading: { fontSize: 27, fontWeight: "700", color: "#15332D" },
  title: { fontSize: 17, fontWeight: "600" },
  note: { color: "#526C63" },
  button: { backgroundColor: "#006B51", padding: 14, borderRadius: 9 },
  buttonText: { color: "#fff", fontWeight: "600", textAlign: "center" },
  disabled: { opacity: 0.5 },
  card: {
    backgroundColor: "#fff",
    padding: 12,
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#DCE7DD",
  },
  input: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#B9D0C5",
  },
  option: {
    padding: 11,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "#DCE7DD",
  },
  selected: { borderColor: "#006B51", backgroundColor: "#DCF3E4" },
  error: { color: "#8D2A23" },
});
