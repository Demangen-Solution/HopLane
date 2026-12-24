import { useRouter } from "expo-router";
import React, { useEffect, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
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
    <ScrollView
      style={{ flex: 1, backgroundColor: "#F3F7F2" }}
      contentContainerStyle={s.wrap}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/trip")
        }
      >
        <Text style={s.back}>‹ Passenger journey</Text>
      </Pressable>
      <Text accessibilityRole="header" style={s.head}>
        Driver demo
      </Text>
      <Text style={s.note}>
        Local simulation, not an authenticated driver session. Do not use while
        driving.
      </Text>
      <View style={s.card}>
        <Text style={s.label}>
          {a.currentVehicle?.id ?? "No upcoming bus leg"}
        </Text>
        <Text style={s.count}>{a.waitingCount}</Text>
        <Text style={s.label}>Passengers waiting</Text>
        <Text style={s.note}>Bus 2 aggregate: {a.waitingCountOther}</Text>
        <Text style={s.note}>{announcement}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={a.tickBus}
          disabled={!a.currentVehicle}
          style={[s.button, !a.currentVehicle && { opacity: 0.45 }]}
        >
          <Text style={s.buttonText}>Simulate vehicle moving</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => a.setOnline(!m.online)}
          style={s.button}
        >
          <Text style={s.buttonText}>
            {m.online ? "Simulate offline" : "Reconnect"}
          </Text>
        </Pressable>
      </View>
      <Text style={s.note}>
        The driver sees aggregate counts, not passenger information. Native
        voice and locked-screen tracking are pending physical device
        verification.
      </Text>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: {
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    padding: 20,
    gap: 15,
  },
  back: { color: "#006B51", fontWeight: "800" },
  head: { fontSize: 32, fontWeight: "900", color: "#15332D" },
  note: { color: "#587068", lineHeight: 20 },
  card: { padding: 22, borderRadius: 20, backgroundColor: "white", gap: 14 },
  count: { fontSize: 66, color: "#006B51", fontWeight: "900" },
  label: { fontSize: 20, fontWeight: "800", color: "#15332D" },
  button: {
    backgroundColor: "#006B51",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonText: { color: "white", fontWeight: "800" },
});
