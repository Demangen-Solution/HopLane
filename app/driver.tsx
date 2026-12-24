import { useRouter } from "expo-router";
import React, { useEffect, useRef } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../src/ui/text";
import Page from "../src/ui/Page";
import { ui } from "../src/ui/styles";
import { color } from "../src/ui/theme";
import { useDemoSession } from "../src/demo/session";
export default function Driver() {
  const router = useRouter();
  const a = useDemoSession(),
    m = a.model;
  const previous = useRef("");
  const announcement = a.currentVehicle
    ? `${a.waitingCount} passengers waiting at the next demo stop.`
    : "No upcoming bus leg."
  const key = `${a.currentVehicle?.id ?? "none"}:${a.waitingCount}`;
  useEffect(() => {
    if (!m.online || !a.currentVehicle || previous.current === key) return;
    previous.current = key;
    if (
      a.waitingCount > 0 &&
      typeof globalThis.speechSynthesis !== "undefined" &&
      typeof SpeechSynthesisUtterance !== "undefined"
    ) {
      try {
        globalThis.speechSynthesis.cancel();
        globalThis.speechSynthesis.speak(
          new SpeechSynthesisUtterance(announcement),
        );
      } catch {
        /* browser speech may be unavailable; text remains visible */
      }
    }
  }, [a.currentVehicle?.id, a.waitingCount, m.online, announcement, key]);
  return (
    <Page header={<>
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/trip")
        }
      >
        <Text style={s.back}>‹ Passenger journey</Text>
      </Pressable>
      <Text accessibilityRole="header" style={ui.heading}>
        Driver demo
      </Text>
      <Text style={s.note}>
        Local simulation, not an authenticated driver session. Do not use while
        driving.
      </Text>
    </>}>
      <View style={s.card}>
        <Text style={s.label}>
          {a.currentVehicle?.id ?? "No upcoming bus leg"}
        </Text>
        <Text style={s.count}>{a.waitingCount}</Text>
        <Text style={s.label}>Passengers waiting</Text>
        <Text style={s.dim}>Bus 2 aggregate: {a.waitingCountOther}</Text>
        <Text style={s.dim}>{announcement}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={a.tickBus}
          disabled={!a.currentVehicle}
          style={[ui.button, !a.currentVehicle && ui.disabled]}
        >
          <Text style={ui.buttonText}>Simulate vehicle moving</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => a.setOnline(!m.online)}
          style={[ui.button, s.outline]}
        >
          <Text style={ui.buttonText}>
            {m.online ? "Simulate offline" : "Reconnect"}
          </Text>
        </Pressable>
      </View>
      <Text style={s.note}>
        The driver sees aggregate counts, not passenger information. Native
        voice and locked-screen tracking are pending physical device
        verification.
      </Text>
    </Page>
  );
}
const s = StyleSheet.create({
  back: { fontWeight: "700", paddingVertical: 6 },
  note: { fontSize: 15, lineHeight: 22 },
  card: { padding: 24, borderRadius: 20, backgroundColor: color.ink, gap: 12 },
  dim: { fontSize: 15, lineHeight: 22, color: "#D5E4DE" },
  count: { fontSize: 120, lineHeight: 124, color: color.yellow, fontWeight: "800" },
  label: { fontSize: 20, lineHeight: 28, fontWeight: "800", color: color.white },
  outline: { backgroundColor: color.ink, borderColor: color.white },
});
