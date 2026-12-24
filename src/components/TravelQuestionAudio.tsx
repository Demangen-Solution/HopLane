import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Speech from "expo-speech";
import { speakUrdu } from "../voice/speak";
import { travelQuestions } from "../voice/speech";

const written = {
  destination: "Aap kahaan jaana chahte hain? Jagah ya qareebi mashhoor maqam ka naam batayein.",
  budget: "Aap ka budget kitna hai? Kam kiraya chahiye, kam stop, ya kam buses badalni hain?",
  preferences: "Aap ka budget kitna hai? Kitni dair mein pohanchna hai? Sasti, tez, ya darmiyani sawari chahiye?",
};
export default function TravelQuestionAudio({ stage }: { stage: keyof typeof travelQuestions }) {
  const [notice, setNotice] = useState("");
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current++;
      void Speech.stop().catch(() => {});
    },
    [stage],
  );
  async function play() {
    const mine = ++request.current;
    const isCurrent = () => request.current === mine;
    const fail = () => {
      if (isCurrent()) setNotice("Voice playback unavailable; read the question above.");
    };
    setNotice("");
    try {
      await Speech.stop();
      const spoke = await speakUrdu(travelQuestions[stage], { isCurrent, onError: fail });
      if (!spoke && isCurrent())
        setNotice("This device has no Urdu voice. Add one in its text-to-speech settings, or read the question above.");
    } catch {
      fail();
    }
  }
  return (
    <View style={s.group}>
      <Text style={s.note}>{written[stage]}</Text>
      <Pressable accessibilityRole="button" onPress={() => void play()} style={s.button}>
        <Text style={s.label}>🔊 Hear {{ destination: "destination question", budget: "budget question", preferences: "travel questions" }[stage]}</Text>
      </Pressable>
      {!!notice && <Text accessibilityLiveRegion="polite" style={s.note}>{notice}</Text>}
    </View>
  );
}
const s = StyleSheet.create({
  group: { gap: 6 },
  note: { color: "#587068", fontSize: 13 },
  button: { alignSelf: "flex-start", paddingVertical: 7, paddingHorizontal: 11, borderRadius: 8, backgroundColor: "#E4EFE6" },
  label: { color: "#006B51", fontWeight: "600", fontSize: 13 },
});
