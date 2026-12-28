import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../ui/text";
import { ui } from "../ui/styles";
import { color } from "../ui/theme";
import type { Action, AdminRpc } from "./AdminOperations";
type Person = { id: string; name: string; role?: string };
type Bus = { id: string; label: string; active: boolean; onShift: boolean; drivers: Person[] };
type Route = { id: string; name: string; direction: string; active: boolean; demo: boolean; fare: number | null; stops: { name: string; minutes: number }[]; buses: Bus[] };
type FleetView = { routes: Route[]; stops: Person[] };
function parse(data: unknown): FleetView | null {
  const v = data as FleetView | null;
  return v && typeof v === "object" && Array.isArray(v.stops) && Array.isArray(v.routes) && v.routes.every((r) => Array.isArray(r?.stops) && Array.isArray(r.buses)) ? v : null;
}
/** The live routes with their stops, buses and drivers. Adding happens in the form below,
 * which `onPick` opens with the ids filled in. `version` changes when that form saved. */
export default function Fleet({ rpc, version, onPick }: { rpc: AdminRpc; version: number; onPick: (action: Action, values: Record<string, string>) => void }) {
  const [view, setView] = useState<FleetView | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const [names, setNames] = useState({ name: "", direction: "" });
  const [stopSearch, setStopSearch] = useState("");
  const [driverFor, setDriverFor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [people, setPeople] = useState<Person[] | null>(null);
  const [notice, setNotice] = useState("Loading…");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const result = await rpc("admin_fleet", {}).catch(() => null);
    const next = result && !result.error ? parse(result.data) : null;
    if (next) setView(next);
    setNotice(next ? "" : "Could not load the routes. Check your connection and try again.");
  }, [rpc]);
  useEffect(() => void load(), [load, version]);
  async function run(name: string, args: Record<string, unknown>, done: string) {
    if (busy) return;
    setBusy(true);
    setAsked(null);
    const result = await rpc(name, args).catch(() => null);
    await load();
    setNotice(result && !result.error ? done : `Not changed: ${result?.error?.message ?? "check your connection"}.`);
    setBusy(false);
  }
  async function find() {
    const result = await rpc("admin_find_people", { p_name: search }).catch(() => null);
    if (result && !result.error && Array.isArray(result.data)) return setPeople(result.data as Person[]);
    setNotice(`Search failed: ${result?.error?.message ?? "check your connection"}.`);
  }
  function show(r: Route) {
    setOpen(open === r.id ? null : r.id);
    setNames({ name: r.name, direction: r.direction });
    setAsked(null);
    setDriverFor(null);
    setStopSearch("");
    setNotice("");
  }
  const link = (label: string, onPress: () => void, name = label) => (
    <Pressable key={name} accessibilityRole="button" accessibilityLabel={name} disabled={busy} onPress={onPress}>
      <Text style={ui.link}>{label}</Text>
    </Pressable>
  );
  /** What takes something away from riders or a driver is asked twice. */
  const ask = (key: string, label: string, name: string, act: () => void) =>
    asked === key ? link(`Yes, ${label.toLowerCase()}`, act, `Yes, ${name}`) : link(label, () => setAsked(key), name);
  const found = stopSearch.trim().length < 2 ? [] : (view?.stops ?? []).filter((x) => x.name.toLowerCase().includes(stopSearch.trim().toLowerCase())).slice(0, 6);
  return (
    <View style={ui.panel}>
      <Text accessibilityRole="header" style={ui.title}>Live routes, buses and drivers</Text>
      <Text style={ui.note}>These are the routes with bus tracking. The listed routes in the planner are kept in the app itself.</Text>
      {view && !view.routes.length && <Text>No live routes yet. Create the first one below.</Text>}
      {view?.routes.map((r) => (
        <View key={r.id} style={s.item}>
          <Pressable accessibilityRole="button" aria-expanded={open === r.id} accessibilityLabel={`Route ${r.name}`} onPress={() => show(r)}>
            <Text style={ui.title}>{open === r.id ? "▾" : "▸"} {r.name}, {r.direction}</Text>
            <Text style={ui.note}>
              {r.active ? "Published" : "Draft"}{r.demo ? ", demo" : ""}. {r.stops.length} stops, {r.buses.filter((b) => b.active).length} buses, {r.fare === null ? "no fare" : `Rs ${r.fare}`}
            </Text>
          </Pressable>
          {open === r.id && (
            <View style={s.body}>
              {r.stops.map((stop, i) => <Text key={i}>{i + 1}. {stop.name}{i ? `, ${stop.minutes} min` : ""}</Text>)}
              {!r.active && (
                <>
                  <TextInput style={ui.input} accessibilityLabel="New route name" value={names.name} maxLength={100} onChangeText={(name) => setNames((old) => ({ ...old, name }))} />
                  <TextInput style={ui.input} accessibilityLabel="New route direction" value={names.direction} maxLength={100} onChangeText={(direction) => setNames((old) => ({ ...old, direction }))} />
                  <View style={s.links}>
                    {link("Save name", () => void run("admin_rename_route", { p_route: r.id, p_name: names.name, p_direction: names.direction }, "Name saved."))}
                    {!!r.stops.length && ask("last" + r.id, "Remove last stop", "Remove last stop", () => void run("admin_remove_last_stop", { p_route: r.id }, "Stop removed."))}
                    {link("Set fare", () => onPick("fare", { route: r.id }))}
                    {link("Publish", () => onPick("publish", { route: r.id }))}
                  </View>
                  <TextInput style={ui.input} accessibilityLabel="Find a stop to add" placeholder="Find a stop to add" value={stopSearch} onChangeText={setStopSearch} />
                  {found.map((stop) => <View key={stop.id}>{link(`Add ${stop.name}`, () => onPick("append", { route: r.id, stop: stop.id }))}</View>)}
                </>
              )}
              {r.buses.map((b) => (
                <View key={b.id} style={s.item}>
                  <Text style={ui.title}>{b.label}{b.active ? "" : " (off)"}{b.onShift ? ", on shift now" : ""}</Text>
                  {b.drivers.map((d) => (
                    <View key={d.id} style={s.links}>
                      <Text style={s.driver}>{d.name}</Text>
                      {ask(`off${d.id}${b.id}`, "Take off this bus", `Take ${d.name} off ${b.label}`, () => void run("admin_unassign_driver", { p_driver: d.id, p_vehicle: b.id }, `${d.name} no longer drives ${b.label}.`))}
                    </View>
                  ))}
                  <View style={s.links}>
                    {b.active && link("Add driver", () => { setDriverFor(b.id); setPeople(null); setSearch(""); }, `Add driver to ${b.label}`)}
                    {b.active
                      ? ask("bus" + b.id, "Switch bus off", `Switch ${b.label} off`, () => void run("admin_set_bus_active", { p_vehicle: b.id, p_active: false }, `${b.label} is off.`))
                      : link("Switch bus on", () => void run("admin_set_bus_active", { p_vehicle: b.id, p_active: true }, `${b.label} is on.`), `Switch ${b.label} on`)}
                  </View>
                  {driverFor === b.id && (
                    <>
                      <TextInput style={ui.input} accessibilityLabel="Driver's account name" placeholder="Driver's account name" value={search} onChangeText={setSearch} onSubmitEditing={() => void find()} />
                      {link("Search accounts", () => void find())}
                      {people?.map((p) => <View key={p.id}>{link(`${p.name}, ${p.role}`, () => onPick("assign", { driver: p.id, vehicle: b.id }))}</View>)}
                      {people && !people.length && <Text style={ui.note}>No account has that name. The driver must create one first.</Text>}
                    </>
                  )}
                </View>
              ))}
              {r.active && (
                <View style={s.links}>
                  {link("Add bus", () => onPick("bus", { route: r.id }))}
                  {link("Set times", () => onPick("schedule", { route: r.id }))}
                  {ask("pull" + r.id, "Take offline to edit", `Take ${r.name} offline`, () => void run("admin_unpublish_route", { p_route: r.id }, `${r.name} is offline. Publish it again when it's ready.`))}
                </View>
              )}
            </View>
          )}
        </View>
      ))}
      {!!notice && <Text accessibilityLiveRegion="polite" style={ui.note}>{notice}</Text>}
      {link("Refresh routes", () => void load())}
    </View>
  );
}
const s = StyleSheet.create({
  item: { gap: 4, paddingTop: 10, borderTopWidth: 1, borderTopColor: color.line },
  body: { gap: 8, paddingLeft: 14 },
  links: { flexDirection: "row", flexWrap: "wrap", columnGap: 18, alignItems: "center" },
  driver: { flexShrink: 1 },
});
