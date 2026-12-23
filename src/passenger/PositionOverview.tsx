import React from "react";
import { Text, View, StyleSheet } from "react-native";
import { type Point, type Vehicle, type Fix, freshVehicle } from "./activeTrip";
export default function PositionOverview({
  target,
  vehicles,
  fix,
  connected,
  now,
}: {
  target: Point;
  vehicles: Vehicle[];
  fix: Fix | null;
  connected: boolean;
  now: number;
}) {
  const points = [
    { ...target, label: "Target", color: "#15332D", key: "target" },
    ...(fix
      ? [{ ...fix, label: "You", color: "#006B51", key: "passenger" }]
      : []),
    ...vehicles.flatMap((v) =>
      v.position
        ? [
            {
              ...v.position,
              label: v.label,
              color: connected && freshVehicle(v, now) ? "#245CB0" : "#777777",
              key: v.id,
            },
          ]
        : [],
    ),
  ];
  const minLat = Math.min(...points.map((p) => p.lat)),
    maxLat = Math.max(...points.map((p) => p.lat)),
    minLon = Math.min(...points.map((p) => p.lon)),
    maxLon = Math.max(...points.map((p) => p.lon));
  const span = Math.max(maxLat - minLat, maxLon - minLon, 0.002);
  const centerLat = (minLat + maxLat) / 2,
    centerLon = (minLon + maxLon) / 2;
  return (
    <View style={{ gap: 6 }}>
      <View
        accessibilityLabel="GPS position overview, no street routes"
        style={s.chart}
      >
        {points.map((p) => (
          <View
            key={p.key}
            style={{
              position: "absolute",
              left: `${50 + ((p.lon - centerLon) / span) * 78}%`,
              top: `${50 - ((p.lat - centerLat) / span) * 78}%`,
              backgroundColor: p.color,
              borderRadius: 8,
              width: 16,
              height: 16,
              marginLeft: -8,
              marginTop: -8,
            }}
          />
        ))}
      </View>
      <View style={s.legend}>
        {points.map((p) => (
          <View key={p.key} style={s.item}>
            <View
              style={{
                backgroundColor: p.color,
                width: 10,
                height: 10,
                borderRadius: 5,
              }}
            />
            <Text style={s.caption}>{p.label}</Text>
          </View>
        ))}
      </View>
      <Text style={s.caption}>
        North-up GPS overview. Actual reported points only; gray bus markers are
        stale. No street basemap, calculated path or live ETA.
      </Text>
    </View>
  );
}
const s = StyleSheet.create({
  chart: {
    height: 180,
    backgroundColor: "#E7F0E8",
    borderColor: "#C7D6CE",
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  item: { flexDirection: "row", alignItems: "center", gap: 5 },
  caption: { fontSize: 12, lineHeight: 18, color: "#587068" },
});
