import React from "react";
import { Link } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
export default function NotFound() {
  return (
    <View style={s.page}>
      <Text accessibilityRole="header" style={s.title}>
        Page not found
      </Text>
      <Text style={s.note}>This address is not part of HopLane.</Text>
      <Link href="/" replace style={s.link}>
        ‹ HopLane home
      </Link>
    </View>
  );
}
const s = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 12,
    backgroundColor: "#F3F7F2",
  },
  title: { fontSize: 28, fontWeight: "900", color: "#15332D" },
  note: { color: "#587068", textAlign: "center" },
  link: { color: "#006B51", fontWeight: "800" },
});
