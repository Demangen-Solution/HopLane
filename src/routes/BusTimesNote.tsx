import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../ui/text";
import { ui } from "../ui/styles";
import { color } from "../ui/theme";
import { busComing, inDirection, timesText, type BusTimes } from "./busArrival";
import { loadTimes } from "./busTimes";
import { karachiRoutes } from "./karachi";
import type { Ride } from "./planTrips";
/** When this bus should come, as far as riders' taps can tell. Asks again every minute. */
export default function BusTimesNote({ ride }: { ride: Ride }) {
  const { id, code, towards, from } = ride;
  const [times, setTimes] = useState<BusTimes | "loading" | null>("loading");
  useEffect(() => {
    let alive = true;
    const load = () => void loadTimes(id, towards).catch(() => null).then((next) => { if (alive) setTimes(next); });
    setTimes("loading");
    load();
    const timer = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(timer); };
  }, [id, towards]);
  const stops = useMemo(() => {
    const route = karachiRoutes.find((r) => r.id === id);
    return route ? inDirection(route, towards) : [];
  }, [id, towards]);
  const { title, note } =
    times === "loading" ? { title: "Checking when it comes…", note: "" }
    : times ? timesText(code, times, busComing(stops, from, times.seen))
    : { title: "Couldn't check when it comes", note: "Connect to the internet. HopLane tries again every minute." };
  return (
    <View style={s.box}>
      <Text accessibilityLiveRegion="polite" style={ui.title}>{title}</Text>
      {!!note && <Text style={s.note}>{note}</Text>}
    </View>
  );
}
const s = StyleSheet.create({
  box: { backgroundColor: color.yellowTint, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, gap: 2 },
  note: { fontSize: 14, lineHeight: 21, color: "#5A3F00" },
});
