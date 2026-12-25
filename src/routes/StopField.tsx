import React, { useDeferredValue, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../ui/text";
import { ui } from "../ui/styles";
import { color } from "../ui/theme";
import { areaGuide, findPlaces, nearStops, sureMatch } from "./findPlaces";
import type { Area, Place } from "./findPlaces";
const shown = 6, perKind = 4;
const distance = (metres: number) => (metres < 1000 ? `${metres} m` : `${(metres / 1000).toFixed(1)} km`);
/** Typing or speaking only suggests; the stop counts once the person taps it, or presses Enter on a clear match. */
export default function StopField({ label, query, selected, onQuery, onSelect }: {
  label: string;
  query: string;
  selected: string | null;
  onQuery: (text: string) => void;
  onSelect: (stop: string) => void;
}) {
  const [area, setArea] = useState<Area | null>(null);
  const [openKind, setOpenKind] = useState<string | null>(null);
  const [near, setNear] = useState<{ place: string; stop: string; metres: number } | null>(null);
  const [hintFor, setHintFor] = useState<string | null>(null);
  const typed = useDeferredValue(query.trim());
  const hits = useMemo(() => (typed && !selected ? findPlaces(typed) : null), [typed, selected]);
  const inArea = area?.name === query && !selected ? area : null;
  const guide = useMemo(() => (inArea ? areaGuide(inArea) : null), [inArea]);
  const pickPlace = (place: Place) => {
    const [closest] = nearStops(place);
    if (!closest) return;
    setNear({ place: place.name, ...closest });
    onSelect(closest.stop);
  };
  const openArea = (a: Area) => {
    onQuery(a.name);
    setArea(a);
    setOpenKind(null);
  };
  const enter = () => {
    if (selected || inArea || !query.trim()) return;
    const match = sureMatch(findPlaces(query), query);
    if (match && "stop" in match) onSelect(match.stop.name);
    else if (match && "area" in match) openArea(match.area);
    else if (match && nearStops(match.place).length) pickPlace(match.place);
    else setHintFor(query);
  };
  const placeButton = (place: Place) => {
    const [closest] = nearStops(place);
    return (
      <Pressable key={`${place.kind} ${place.name} ${place.lat}`} accessibilityRole="button" disabled={!closest} onPress={() => pickPlace(place)} style={ui.choice}>
        <Text style={ui.title}>{place.name}</Text>
        <Text style={ui.note}>
          {place.kind}. {closest ? `Nearest stop ${closest.stop}, about ${distance(closest.metres)}` : "No listed stop within 2 km"}
        </Text>
      </Pressable>
    );
  };
  const areaButton = (a: Area) => (
    <Pressable key={`${a.name} ${a.lat}`} accessibilityRole="button" onPress={() => openArea(a)} style={ui.choice}>
      <Text style={ui.title}>{a.name}</Text>
      <Text style={ui.note}>Area. See its stops and well-known places</Text>
    </Pressable>
  );
  const exactStop = hits?.stops[0]?.name.toLowerCase() === typed.toLowerCase();
  const areaFirst = !exactStop && hits?.areas[0]?.name.toLowerCase() === typed.toLowerCase();
  const areas = hits?.areas.slice(0, areaFirst ? 1 : 3).map(areaButton);
  return (
    <View style={s.group}>
      <TextInput
        accessibilityLabel={label}
        value={query}
        onChangeText={onQuery}
        onSubmitEditing={enter}
        onKeyPress={(e) => { if (e.nativeEvent.key === "Tab") setHintFor(query); }}
        returnKeyType="done"
        placeholder="Type a stop, area or place, like Lyari"
        style={[ui.input, !!selected && ui.chosen]}
      />
      {hintFor === query && !selected && !inArea && !!hits && hits.stops.length + hits.areas.length + hits.places.length > 0 && (
        <Text accessibilityLiveRegion="polite" style={s.hint}>Pick a stop from the list</Text>
      )}
      {near && near.stop === selected && (
        <Text style={ui.note}>
          {near.stop} is the nearest listed stop to {near.place}, about {distance(near.metres)} in a straight line.
        </Text>
      )}
      {inArea && guide && (
        <>
          {guide.stops.length + guide.groups.length > 0 && (
            <Text accessibilityLiveRegion="polite" style={s.next}>
              Now choose a {guide.stops.length ? "stop" : "place"} in {inArea.name}
            </Text>
          )}
          {guide.stops.length === 0 && <Text style={ui.note}>No listed stop here has a known map position.</Text>}
          {guide.stops.slice(0, openKind === "stops" ? 20 : perKind).map((n) => (
            <Pressable key={n.stop} accessibilityRole="button" onPress={() => onSelect(n.stop)} style={ui.choice}>
              <Text style={ui.title}>{n.stop}</Text>
            </Pressable>
          ))}
          {guide.stops.length > perKind && openKind !== "stops" && (
            <Pressable accessibilityRole="button" onPress={() => setOpenKind("stops")}>
              <Text style={ui.link}>Show more stops</Text>
            </Pressable>
          )}
          {guide.groups.map(({ kind, places }) => (
            <View key={kind} style={s.group}>
              <Text style={ui.title}>{kind === "Bus stop" ? "Other local bus stops" : kind}</Text>
              {places.slice(0, openKind === kind ? places.length : perKind).map(placeButton)}
              {places.length > perKind && openKind !== kind && (
                <Pressable accessibilityRole="button" onPress={() => setOpenKind(kind)}>
                  <Text style={ui.link}>Show all {places.length}: {kind.toLowerCase()}</Text>
                </Pressable>
              )}
            </View>
          ))}
          <Text style={ui.note}>Places and positions: © OpenStreetMap contributors, Overture Maps.</Text>
        </>
      )}
      {!inArea && hits && (
        <>
          {areaFirst && areas}
          {hits.stops.slice(0, shown).map((stop) => (
            <Pressable key={stop.name} accessibilityRole="button" onPress={() => onSelect(stop.name)} style={ui.choice}>
              <Text style={ui.title}>{stop.name}</Text>
              <Text style={ui.note}>
                {stop.routes.slice(0, 5).join(", ")}{stop.routes.length > 5 ? ` and ${stop.routes.length - 5} more` : ""}
              </Text>
            </Pressable>
          ))}
          {!areaFirst && areas}
          {hits.places.slice(0, hits.stops.length > 3 ? 3 : shown).map(placeButton)}
          {hits.stops.length > shown && <Text style={ui.note}>Type more letters to see other matches.</Text>}
          {hits.stops.length + hits.areas.length + hits.places.length === 0 && (
            <Text style={ui.note}>No listed stop or place sounds like this. Try a bigger place nearby.</Text>
          )}
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  group: { gap: 8 },
  next: { fontSize: 17, lineHeight: 24, fontWeight: "700", backgroundColor: color.yellowTint, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14 },
  hint: { fontSize: 15, lineHeight: 22, color: "#5A3F00", fontWeight: "700" },
});
