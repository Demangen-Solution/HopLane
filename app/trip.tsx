import React from "react";
import { Link } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../src/ui/text";
import Page from "../src/ui/Page";
import { ui } from "../src/ui/styles";
import { color, font } from "../src/ui/theme";
import { useDemoSession } from "../src/demo/session";
import JourneyMap from "../src/components/JourneyMap";
import { demoStops } from "../src/demo/fixtures";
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
      style={[ui.button, secondary && ui.secondary]}
    >
      <Text style={secondary ? ui.secondaryText : ui.buttonText}>{label}</Text>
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
        <Text style={ui.title}>No selected journey</Text>
        <Text style={ui.note}>Plan a trip first, then follow it here.</Text>
        <Link href="/plan" style={ui.link}>Return to planner</Link>
      </View>
    );
  return (
    <Page
      header={
        <>
          <Link href="/plan" replace style={s.back}>
            ‹ Plan a journey
          </Link>
          <Text accessibilityRole="header" style={ui.heading}>
            Your journey
          </Text>
          <Text>
            To {m.chosen.destination} · local simulation only
          </Text>
        </>
      }
    >
      <View style={s.banner}>
        <Text style={s.badge}>
          {m.online ? "SIMULATED ONLINE" : "SIMULATED OFFLINE"}
        </Text>
        <Text style={ui.title}>
          Rs {m.chosen.plan.farePkr} • {m.chosen.plan.minutes} min estimated
        </Text>
        <Text style={ui.note}>
          Demo coordinates, not real travel directions.
        </Text>
      </View>
      <View style={ui.panel}>
        <Text style={ui.title}>Journey progress</Text>
        <View>
          {j.steps.map((st, i) => (
            <View key={st.id} style={s.step}>
              <View style={s.rail}>
                <View
                  style={[
                    s.dot,
                    i < j.index && s.dotDone,
                    i === j.index && s.dotNow,
                  ]}
                />
                {i < j.steps.length - 1 && (
                  <View style={[s.line, i < j.index && s.lineDone]} />
                )}
              </View>
              <View style={s.stepText}>
                <Text style={i <= j.index ? ui.title : s.later}>{st.label}</Text>
                <Text style={ui.note}>
                  {i < j.index
                    ? "Complete"
                    : i === j.index
                      ? "Current step"
                      : "Upcoming"}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </View>
      {j.status === "active" && step && (
        <View style={ui.panel}>
          <Text style={ui.title}>
            {step.kind === "walk" ? "Walking guidance" : "Bus stop"}
          </Text>
          {step.kind === "walk" ? (
            <>
              <Text style={ui.title}>{step.label}</Text>
              <Button label="Simulate GPS arrival" onPress={a.advanceGps} />
            </>
          ) : (
            <>
              <Text style={ui.title}>{step.label}</Text>
              {board && alight && (
                <JourneyMap
                  from={board}
                  to={alight}
                  progress={m.distanceAlong / 2500}
                  online={m.online}
                />
              )}
              <Text style={ui.note}>
                {m.online
                  ? `Estimated ${a.eta.estimatedMinutes ?? "—"} min · demo GPS`
                  : `Last known bus position · ${new Date(m.lastUpdate).toLocaleTimeString()} · not live`}
              </Text>
              <Text style={ui.note}>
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
                <Pressable style={StyleSheet.flatten([ui.button, ui.secondary])}>
                  <Text style={ui.secondaryText}>Open demo driver panel →</Text>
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
        <View style={ui.panel}>
          <Text style={ui.heading}>You arrived ✓</Text>
          <Text style={ui.title}>Reward wallet: {a.balance} demo coins</Text>
          <Text style={ui.note}>
            Real ride redemption coming soon; no cash value.
          </Text>
        </View>
      )}
      {j.status === "cancelled" && (
        <Text style={ui.title}>Journey cancelled.</Text>
      )}
      {a.walletSaveNotice !== "" && (
        <Text style={s.notice}>{a.walletSaveNotice}</Text>
      )}
      {m.notice !== "" && (
        <Text accessibilityLiveRegion="polite" style={s.notice}>
          {m.notice}
        </Text>
      )}
    </Page>
  );
}
const s = StyleSheet.create({
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6, padding: 24, backgroundColor: color.sheet },
  back: { color: color.ink, fontFamily: font.bold, fontSize: 15, paddingVertical: 6 },
  banner: { backgroundColor: color.greenTint, borderRadius: 14, padding: 18, gap: 4 },
  badge: { fontSize: 13, fontWeight: "700", color: color.green },
  step: { flexDirection: "row", gap: 14 },
  rail: { width: 20, alignItems: "center" },
  dot: { width: 20, height: 20, borderRadius: 10, marginTop: 2, borderWidth: 4, borderColor: color.line, backgroundColor: color.white },
  dotDone: { borderColor: color.green, backgroundColor: color.green },
  dotNow: { borderColor: color.ink, backgroundColor: color.yellow },
  line: { flex: 1, width: 4, backgroundColor: color.line },
  lineDone: { backgroundColor: color.green },
  stepText: { flex: 1, paddingBottom: 14 },
  later: { fontSize: 17, lineHeight: 24, color: color.muted },
  notice: { fontWeight: "700", lineHeight: 22 },
});
