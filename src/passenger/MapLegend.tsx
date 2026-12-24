import React from "react";
import { View, StyleSheet, Pressable } from "react-native";
import { Text } from "../ui/text";
import type { MarkerPoint } from "./positionMap";
export default function MapLegend({
  markers,
  basemap,
  fit,
}: {
  markers: MarkerPoint[];
  basemap: boolean;
  fit: () => void;
}) {
  return (
    <View style={s.wrap}>
      <View style={s.legend}>
        {markers.map((m) => (
          <View key={m.key} style={s.item}>
            <View style={[s.dot, { backgroundColor: m.color }]} />
            <Text style={s.caption}>
              {m.label}
              {m.kind === "bus"
                ? m.fresh
                  ? " · reported GPS"
                  : " · last known"
                : ""}
            </Text>
          </View>
        ))}
      </View>
      <Pressable onPress={fit} accessibilityRole="button" style={s.button}>
        <Text style={s.caption}>Fit reported points</Text>
      </Pressable>
      <Text style={s.caption}>
        {basemap
          ? "Approved provider basemap."
          : "No street basemap configured/available."}{" "}
        Actual reported positions only. Moving markers interpolate briefly
        between fresh fixes; no street route or predicted movement.
      </Text>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { gap: 6 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  item: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  caption: { fontSize: 12, lineHeight: 18, color: "#4A635B" },
  button: {
    alignSelf: "flex-start",
    padding: 5,
    borderColor: "#C7D6CE",
    borderWidth: 1,
    borderRadius: 5,
  },
});
