import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../ui/text";
import { ui } from "../ui/styles";
import { color } from "../ui/theme";
import { reasons, reportRoute, type Reason } from "./api";
/** Lets a rider say that a listed route is wrong. Give it a key per ride, so it starts afresh. */
export default function ReportRoute({ code, from, to }: { code: string; from: string; to: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "limit" | "failed" | "unclear">("idle");
  async function send() {
    if (state === "sending") return;
    if (!reason || (reason === "other" && !note.trim())) return setState("unclear");
    setState("sending");
    setState(await reportRoute(code, from, to, reason, note).catch(() => "failed" as const));
  }
  if (state === "sent")
    return <Text accessibilityLiveRegion="polite" style={ui.note}>Shukriya! We'll check {code}.</Text>;
  if (!open)
    return (
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)}>
        <Text style={ui.link}>Is {code} wrong? Tell us</Text>
      </Pressable>
    );
  return (
    <View style={s.box}>
      <Text style={ui.title}>What's wrong with {code}?</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={`What's wrong with ${code}`} style={s.reasons}>
        {reasons.map(([value, label]) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            aria-checked={reason === value}
            onPress={() => { setReason(value); setState("idle"); }}
            style={[ui.choice, reason === value && ui.chosen]}
          >
            <Text>{label}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        style={ui.input}
        accessibilityLabel="What should it say?"
        placeholder={reason === "other" ? "What should it say?" : "What should it say? (optional)"}
        value={note}
        onChangeText={(value) => { setNote(value); setState("idle"); }}
        maxLength={500}
        multiline
      />
      <View style={ui.row}>
        <Pressable accessibilityRole="button" onPress={send} disabled={state === "sending"} style={[ui.button, state === "sending" && ui.disabled]}>
          <Text style={ui.buttonText}>{state === "sending" ? "Sending…" : "Send report"}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => { setOpen(false); setState("idle"); }} style={[ui.button, ui.secondary]}>
          <Text style={ui.secondaryText}>Close</Text>
        </Pressable>
      </View>
      {(state === "unclear" || state === "limit" || state === "failed") && (
        <Text accessibilityLiveRegion="polite" style={ui.error}>
          {state === "unclear"
            ? reason ? "Write what is wrong." : "Choose what is wrong."
            : state === "limit" ? "You've sent many reports today. Please try again tomorrow." : "Not sent. Connect to the internet and try again."}
        </Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  box: { gap: 10, marginTop: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: color.line },
  reasons: { gap: 8 },
});
