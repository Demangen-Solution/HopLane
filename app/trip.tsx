import React from "react";
import { Link } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useDemoSession } from "../src/demo/session";
import JourneyMap from "../src/components/JourneyMap";
import { demoStops } from "../src/demo/fixtures";
const green = "#006B51",
  dark = "#15332D";
function Button({
  label,
  onPress,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[s.button, secondary && s.secondary]}
    >
      <Text style={[s.buttonText, secondary && { color: green }]}>{label}</Text>
    </Pressable>
  );
}
export default function Trip() {
  const a = useDemoSession();
  const { model: m } = a;
  const j = m.journey,
    step = j?.steps[j.index];
  const busLeg = j && m.chosen?.plan.legs[j.index];
  const board =
    busLeg?.kind === "bus"
      ? demoStops.find((s) => s.id === busLeg.board)
      : null;
  const alight =
    busLeg?.kind === "bus"
      ? demoStops.find((s) => s.id === busLeg.alight)
      : null;
  if (!m.chosen || !j)
    return (
      <View style={s.empty}>
        <Text>No selected journey</Text>
        <Link href="/">Return to planner</Link>
      </View>
    );
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.wrap}>
      <Link href="/" replace style={s.back}>
        ‹ Plan a journey
      </Link>
      <Text accessibilityRole="header" style={s.head}>
        Your journey
      </Text>
      <Text style={s.note}>
        To {m.chosen.destination} · local simulation only
      </Text>
      <View style={s.banner}>
        <Text style={s.badge}>
          {m.online ? "SIMULATED ONLINE" : "SIMULATED OFFLINE"}
        </Text>
        <Text style={s.title}>
          Rs {m.chosen.plan.farePkr} • {m.chosen.plan.minutes} min estimated
        </Text>
        <Text style={s.note}>
          Demo coordinates, not real travel directions.
        </Text>
      </View>
      <View style={s.card}>
        <Text style={s.label}>Journey progress</Text>
        {j.steps.map((st, i) => (
          <View key={st.id} style={s.step}>
            <Text
              style={{
                color: i < j.index ? "#006B51" : dark,
                fontWeight: "800",
              }}
            >
              {i < j.index ? "✓" : i === j.index ? "●" : "○"} {st.label}
            </Text>
            <Text style={s.note}>
              {i < j.index
                ? "Complete"
                : i === j.index
                  ? "Current step"
                  : "Upcoming"}
            </Text>
          </View>
        ))}
      </View>
      {j.status === "active" && step && (
        <View style={s.card}>
          <Text style={s.label}>
            {step.kind === "walk" ? "Walking guidance" : "Bus stop"}
          </Text>
          {step.kind === "walk" ? (
            <>
              <Text style={s.title}>{step.label}</Text>
              <Button label="Simulate GPS arrival" onPress={a.advanceGps} />
            </>
          ) : (
            <>
              <Text style={s.title}>{step.label}</Text>
              {board && alight && (
                <JourneyMap
                  from={board}
                  to={alight}
                  progress={m.distanceAlong / 2500}
                  online={m.online}
                />
              )}
              <Text style={s.note}>
                {m.online
                  ? `Estimated ${a.eta.estimatedMinutes ?? "—"} min · demo GPS`
                  : `Last known bus position · ${new Date(m.lastUpdate).toLocaleTimeString()} · not live`}
              </Text>
              <Text style={s.note}>
                Bus 1 waiting: {a.waitingCount} · Bus 2 waiting:{" "}
                {a.waitingCountOther}
              </Text>
              {!j.boarded ? (
                <>
                  <Button
                    label="I'm waiting — any bus"
                    onPress={() => a.wait(false)}
                  />
                  <Button
                    label="I'm waiting — bus 1"
                    onPress={() => a.wait(true)}
                    secondary
                  />
                  <Button
                    label="I'm on board — bus 1"
                    onPress={() => a.board("1")}
                  />
                  <Button
                    label="I'm on board — bus 2"
                    onPress={() => a.board("2")}
                    secondary
                  />
                </>
              ) : (
                <Button
                  label="Simulate GPS at drop-off"
                  onPress={a.advanceGps}
                />
              )}
              <Link href="/driver" asChild>
                <Pressable style={s.secondary}>
                  <Text style={s.back}>Open demo driver panel →</Text>
                </Pressable>
              </Link>
            </>
          )}
          <Button
            label={m.online ? "Simulate connection loss" : "Reconnect"}
            onPress={() => a.setOnline(!m.online)}
            secondary
          />
          <Button label="Cancel journey" onPress={a.cancel} secondary />
        </View>
      )}
      {j.status === "completed" && (
        <View style={s.card}>
          <Text style={s.head}>You arrived ✓</Text>
          <Text style={s.title}>Reward wallet: {a.balance} demo coins</Text>
          <Text style={s.note}>
            Real ride redemption coming soon; no cash value.
          </Text>
        </View>
      )}
      {j.status === "cancelled" && (
        <Text style={s.title}>Journey cancelled.</Text>
      )}
      {a.walletSaveNotice !== "" && (
        <Text style={s.notice}>{a.walletSaveNotice}</Text>
      )}
      {m.notice !== "" && (
        <Text accessibilityLiveRegion="polite" style={s.notice}>
          {m.notice}
        </Text>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F3F7F2" },
  wrap: {
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    padding: 20,
    gap: 14,
    paddingBottom: 48,
  },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  back: { color: green, fontWeight: "800" },
  head: { fontSize: 30, color: dark, fontWeight: "900" },
  banner: { backgroundColor: "#E1F3E8", borderRadius: 18, padding: 18, gap: 6 },
  badge: { fontSize: 12, fontWeight: "800", color: green },
  title: { fontSize: 16, fontWeight: "700", color: dark },
  note: { fontSize: 13, color: "#587068", lineHeight: 20 },
  card: { borderRadius: 18, backgroundColor: "#fff", padding: 18, gap: 12 },
  label: { fontSize: 17, color: dark, fontWeight: "800" },
  step: {
    borderLeftWidth: 3,
    borderLeftColor: green,
    paddingLeft: 14,
    paddingVertical: 7,
    gap: 3,
  },
  button: {
    backgroundColor: green,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  buttonText: { fontWeight: "800", color: "white" },
  secondary: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: green,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  track: {
    height: 38,
    backgroundColor: "#DDECE3",
    borderRadius: 10,
    justifyContent: "center",
  },
  bus: {
    position: "absolute",
    backgroundColor: "#C8F56B",
    padding: 5,
    borderRadius: 9,
  },
  notice: { color: dark, fontWeight: "700", lineHeight: 22 },
});
