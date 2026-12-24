import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../ui/text";
import { ui } from "../ui/styles";
import { findStops } from "../voice/stopSearch";
import { karachiStops } from "./karachi";
const shown = 6;
/** Typing or speaking only suggests; the stop counts once the person taps it. */
export default function StopField({ label, query, selected, onQuery, onSelect }: {
  label: string;
  query: string;
  selected: string | null;
  onQuery: (text: string) => void;
  onSelect: (stop: string) => void;
}) {
  const hits = query.trim() && !selected ? findStops(karachiStops, query) : [];
  return (
    <View style={s.group}>
      <TextInput
        accessibilityLabel={label}
        value={query}
        onChangeText={onQuery}
        placeholder="Type a stop or area, like Saddar"
        style={[ui.input, !!selected && ui.chosen]}
      />
      {hits.slice(0, shown).map((stop) => (
        <Pressable key={stop.name} accessibilityRole="button" onPress={() => onSelect(stop.name)} style={ui.choice}>
          <Text style={ui.title}>{stop.name}</Text>
          <Text style={ui.note}>
            {stop.routes.slice(0, 5).join(", ")}{stop.routes.length > 5 ? ` and ${stop.routes.length - 5} more` : ""}
          </Text>
        </Pressable>
      ))}
      {hits.length > shown && <Text style={ui.note}>Type more letters to see other matches.</Text>}
      {!!query.trim() && !selected && hits.length === 0 && (
        <Text style={ui.note}>No listed stop sounds like this. Try a bigger place nearby.</Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({ group: { gap: 8 } });
