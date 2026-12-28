import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../ui/text";
import { ui } from "../ui/styles";
import { color } from "../ui/theme";
import { reasons } from "../beta/api";
import type { AdminRpc } from "./AdminOperations";
import { parseOverview, type Overview } from "./overview";
const reasonText = (value: string) => reasons.find(([key]) => key === value)?.[1] ?? value;
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dayName = (day: string) => new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
/** What riders did and reported. The server refuses it to anyone but an admin. */
export default function BetaOverview({ rpc }: { rpc: AdminRpc }) {
  const [view, setView] = useState<Overview | null>(null);
  const [notice, setNotice] = useState("Loading…");
  const [closing, setClosing] = useState<string | null>(null);
  const load = useCallback(async () => {
    const result = await rpc("admin_beta_overview", {}).catch(() => null);
    const next = result && !result.error ? parseOverview(result.data) : null;
    if (next) setView(next);
    setNotice(next ? "" : "Could not load the overview. Check your connection and try again.");
  }, [rpc]);
  useEffect(() => void load(), [load]);
  async function close(id: string) {
    setClosing(id);
    const result = await rpc("admin_close_report", { p_id: id }).catch(() => null);
    await load();
    if (!result || result.error) setNotice("That report was not closed. Try again.");
    setClosing(null);
  }
  return (
    <View style={ui.panel}>
      <Text accessibilityRole="header" style={ui.title}>Beta overview</Text>
      {view && (
        <>
          <Text>
            {view.week_people} {view.week_people === 1 ? "person" : "people"} in the last 7 days, {view.returning_people} on more than one day.
          </Text>
          <View>
            <View style={s.row}>
              {["Day", "People", "Trips", "Errors"].map((name, i) => <Text key={name} style={[ui.note, i ? s.number : s.day]}>{name}</Text>)}
            </View>
            {view.days.map((d) => (
              <View key={d.day} style={s.row}>
                <Text style={s.day}>{dayName(d.day)}</Text>
                {[d.people, d.trips, d.errors].map((n, i) => <Text key={i} style={s.number}>{n}</Text>)}
              </View>
            ))}
          </View>
          <Text style={ui.title}>Route reports: {view.open_reports} open</Text>
          {view.reports.map((r) => (
            <View key={r.id} style={s.item}>
              <Text style={ui.title}>{r.route}: {reasonText(r.reason)}</Text>
              <Text>{r.from_stop} to {r.to_stop}</Text>
              {!!r.note && <Text>“{r.note}”</Text>}
              <Text style={ui.note}>{when(r.created_at)}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Close report on ${r.route}`} disabled={!!closing} onPress={() => close(r.id)}>
                <Text style={ui.link}>{closing === r.id ? "Closing…" : "Mark as dealt with"}</Text>
              </Pressable>
            </View>
          ))}
          {view.open_reports > view.reports.length && <Text style={ui.note}>Showing the newest {view.reports.length}. Close some to see the rest.</Text>}
          <Text style={ui.title}>Most started trips, last 30 days</Text>
          {view.top_trips.length ? view.top_trips.map((t) => (
            <Text key={`${t.origin}|${t.destination}`}>{t.trips} × {t.origin} to {t.destination}</Text>
          )) : <Text style={ui.note}>No trips yet.</Text>}
          <Text style={ui.title}>Errors, last 7 days</Text>
          {view.errors.length ? view.errors.map((e, i) => (
            <View key={i} style={s.item}>
              <Text selectable>{e.message}</Text>
              <Text style={ui.note}>{e.times} × on {[e.platform, e.version, e.screen].filter(Boolean).join(", ")}. Last {when(e.last_at)}</Text>
            </View>
          )) : <Text style={ui.note}>No errors reported.</Text>}
        </>
      )}
      {!!notice && <Text accessibilityLiveRegion="polite" style={ui.note}>{notice}</Text>}
      <Pressable accessibilityRole="button" onPress={load}><Text style={ui.link}>Refresh overview</Text></Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: color.line },
  day: { flex: 2 },
  number: { flex: 1, textAlign: "right" },
  item: { gap: 2, paddingTop: 10, borderTopWidth: 1, borderTopColor: color.line },
});
