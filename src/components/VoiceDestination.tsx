import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../ui/text";
import { useOptionalAuth } from "../auth/AuthProvider";
import { parsePublicConfig } from "../auth/validation";
import { requestVoiceIntent } from "../voice/requestIntent";
import { createLatestRequest } from "../voice/latestRequest";
import NativeVoiceCapture from "./NativeVoiceCapture";
import type { ExtractedIntent } from "../../supabase/functions/_shared/voiceIntent";
type BrowserRecognizer = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
function speechConstructor() {
  if (Platform.OS !== "web") return undefined;
  const api = globalThis as unknown as {
    SpeechRecognition?: new () => BrowserRecognizer;
    webkitSpeechRecognition?: new () => BrowserRecognizer;
  };
  return api.SpeechRecognition || api.webkitSpeechRecognition;
}
export default function VoiceDestination({
  onUse,
  onIntent,
}: {
  onUse: (destination: string) => void;
  onIntent?: (intent: ExtractedIntent) => void;
}) {
  const auth = useOptionalAuth();
  const cfg = parsePublicConfig(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  );
  const aiReady = !!(auth?.session && cfg);
  const [processing, setProcessing] = useState(false);
  const [opened, setOpened] = useState(false);
  const [language, setLanguage] = useState("ur-PK");
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState("");
  const active = useRef<BrowserRecognizer | null>(null);
  const requests = useRef(createLatestRequest());
  const ownerId = auth?.session?.user.id ?? null;
  const currentOwner = useRef(ownerId);
  currentOwner.current = ownerId;
  const invalidateExtraction = () => {
    requests.current.invalidate();
    setProcessing(false);
  };
  const updateTranscript = (words: string) => {
    invalidateExtraction();
    setTranscript(words);
  };
  const cancelRecognition = () => {
    const previous = active.current;
    active.current = null;
    try { previous?.abort(); } catch {}
    setListening(false);
  };
  useEffect(() => {
    requests.current.invalidate();
    cancelRecognition();
    setProcessing(false);
    setTranscript("");
    setNotice("");
    setOpened(false);
    return () => {
      requests.current.invalidate();
      const previous = active.current;
      active.current = null;
      try { previous?.abort(); } catch {}
    };
  }, [ownerId]);
  const start = () => {
    const Constructor = speechConstructor();
    if (!Constructor) {
      setNotice("Speech recognition unavailable. Type your exact destination.");
      return;
    }
    try {
      const recognition = new Constructor();
      recognition.lang = language;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        if (active.current !== recognition) return;
        const spoken = event.results[0]?.[0]?.transcript?.trim();
        if (spoken) updateTranscript(spoken.slice(0, 250));
        setNotice(
          "Review the transcript. Keep only the exact destination before using it.",
        );
      };
      recognition.onerror = () => {
        if (active.current !== recognition) return;
        active.current = null;
        setNotice(
          "Microphone or speech recognition unavailable. Type instead.",
        );
        setListening(false);
      };
      recognition.onend = () => {
        if (active.current !== recognition) return;
        setListening(false);
        active.current = null;
      };
      active.current = recognition;
      setNotice("");
      recognition.start();
      setListening(true);
    } catch {
      setNotice("Speech recognition unavailable. Type your exact destination.");
      setListening(false);
      active.current = null;
    }
  };
  return (
    <View style={styles.group}>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          cancelRecognition();
          invalidateExtraction();
          setOpened(!opened);
        }}
        style={styles.button}
      >
        <Text style={styles.buttonText}>🎙 Voice assistant</Text>
      </Pressable>
      {opened && (
        <>
          <Text style={styles.note}>
            {aiReady
              ? "AI transcript extraction requires a configured server. Review the words and send only if you agree."
              : "Live AI voice is not connected; use text for this demo."}
          </Text>
          {speechConstructor() && (
            <>
              <Text style={styles.note}>
                Optional browser speech recognition. Your browser may send
                microphone audio to its speech service. Tap only if you agree.
              </Text>
              <View style={styles.row}>
                {(["ur-PK", "en-PK", "hi-IN"] as const).map((lang) => (
                  <Pressable
                    key={lang}
                    accessibilityRole="button"
                    disabled={listening}
                    onPress={() => setLanguage(lang)}
                    style={[styles.lang, language === lang && styles.selected]}
                  >
                    <Text
                      style={
                        language === lang
                          ? { color: "#fff" }
                          : { color: "#15332D" }
                      }
                    >
                      {lang === "ur-PK"
                        ? "Urdu"
                        : lang === "en-PK"
                          ? "English"
                          : "Hindi"}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => (listening ? active.current?.stop() : start())}
                style={styles.button}
              >
                <Text style={styles.buttonText}>
                  {listening ? "Stop listening" : "Start speaking"}
                </Text>
              </Pressable>
            </>
          )}
          <NativeVoiceCapture visible={opened} onTranscript={updateTranscript} />
          <TextInput
            accessibilityLabel="Review exact destination"
            placeholder="Type or edit exact destination / landmark"
            value={transcript}
            maxLength={250}
            onChangeText={updateTranscript}
            style={styles.input}
          />
          {notice !== "" && <Text style={styles.note}>{notice}</Text>}
          {aiReady && onIntent && (
            <Pressable
              accessibilityRole="button"
              disabled={!transcript.trim() || listening || processing}
              style={styles.button}
              onPress={async () => {
                if (!auth?.session || !cfg) return;
                const ticket = requests.current.begin();
                const owner = auth.session.user.id;
                const current = () =>
                  requests.current.isCurrent(ticket) && currentOwner.current === owner;
                setProcessing(true);
                try {
                  const result = await requestVoiceIntent(
                    {
                      supabaseUrl: cfg.url,
                      publicKey: cfg.key,
                      userAccessToken: auth.session.access_token,
                    },
                    transcript,
                  );
                  if (!current()) return;
                  onIntent(result);
                  setOpened(false);
                } catch {
                  if (!current()) return;
                  setNotice(
                    "AI extraction unavailable. Review and use your destination text instead.",
                  );
                } finally {
                  if (current()) setProcessing(false);
                }
              }}
            >
              <Text style={styles.buttonText}>
                {processing
                  ? "Analyzing…"
                  : "Send transcript to AI for suggestions"}
              </Text>
            </Pressable>
          )}

          <Pressable
            accessibilityRole="button"
            disabled={!transcript.trim() || listening}
            onPress={() => {
              invalidateExtraction();
              onUse(transcript.trim());
              setOpened(false);
            }}
            style={[
              styles.button,
              (!transcript.trim() || listening) && { opacity: 0.4 },
            ]}
          >
            <Text style={styles.buttonText}>Use destination text</Text>
          </Pressable>
          <Text style={styles.note}>
            The destination still needs your explicit confirmation. No live
            route is guessed.
          </Text>
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  group: { gap: 8 },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  button: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#006B51",
    padding: 12,
    alignItems: "center",
  },
  buttonText: { color: "#006B51", fontWeight: "700" },
  note: { fontSize: 12, color: "#587068", lineHeight: 18 },
  input: {
    borderWidth: 1,
    borderColor: "#DCE7DD",
    borderRadius: 10,
    padding: 12,
    color: "#15332D",
  },
  lang: {
    borderWidth: 1,
    borderColor: "#DCE7DD",
    borderRadius: 10,
    padding: 10,
  },
  selected: { backgroundColor: "#006B51" },
});
