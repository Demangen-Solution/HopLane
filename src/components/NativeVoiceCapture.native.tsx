import React, { useEffect, useMemo, useState } from "react";
import { AppState, Platform, Pressable, View } from "react-native";
import { Text } from "../ui/text";
import {
  useAudioRecorder,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from "expo-audio";
import { File } from "expo-file-system";
import { useOptionalAuth } from "../auth/AuthProvider";
import { parsePublicConfig } from "../auth/validation";
import {
  androidRecordingOptions,
  createNativeAudioSession,
  expoAndroidRecorderPort,
  requestAudioTranscript,
} from "../voice/nativeAudio";
export default function NativeVoiceCapture({
  onTranscript,
  visible,
}: {
  onTranscript: (transcript: string) => void;
  visible: boolean;
}) {
  const auth = useOptionalAuth(),
    cfg = parsePublicConfig(
      process.env.EXPO_PUBLIC_SUPABASE_URL,
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    );
  const [state, setState] = useState("idle"),
    [message, setMessage] = useState("");
  const recorder = useAudioRecorder({
    ...RecordingPresets.LOW_QUALITY,
    ...androidRecordingOptions,
    android: {
      ...RecordingPresets.LOW_QUALITY.android,
      ...androidRecordingOptions.android,
      maxFileSize: 256 * 1024,
    },
  });
  const controller = useMemo(
    () =>
      createNativeAudioSession(
        expoAndroidRecorderPort(
          requestRecordingPermissionsAsync,
          recorder,
          (uri) => new File(uri),
        ),
        setState,
      ),
    [recorder],
  );
  const ready = Platform.OS === "android" && !!(auth?.session && cfg);
  useEffect(() => {
    if (!visible || !ready) {
      void controller.discard().catch(() => {});
      return;
    }
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") void controller.discard().catch(() => {});
    });
    return () => {
      sub.remove();
      void controller.discard().catch(() => {});
    };
  }, [controller, visible, ready, auth?.session?.user.id]);
  async function start() {
    if (!ready) return;
    setMessage("");
    try {
      await setAudioModeAsync({
        allowsRecording: true,
        shouldPlayInBackground: false,
      });
      await controller.start();
    } catch {
      setMessage("Recording failed. Use text instead.");
    }
  }
  async function stop() {
    try {
      await controller.stop();
      await setAudioModeAsync({ allowsRecording: false });
    } catch {
      setMessage("Recording could not be prepared. Use text instead.");
    }
  }
  async function send() {
    if (!auth?.session || !cfg) return;
    try {
      const text = await controller.send(true, (bytes) =>
        requestAudioTranscript(
          {
            supabaseUrl: cfg.url,
            publicKey: cfg.key,
            userAccessToken: auth.session!.access_token,
          },
          bytes,
        ),
      );
      onTranscript(text);
      setMessage(
        "Review and edit the transcript before confirming your destination.",
      );
    } catch {
      setMessage("Transcription unavailable. Type your destination.");
    }
  }
  if (!visible || Platform.OS !== "android") return null;
  if (!ready)
    return (
      <Text style={{ fontSize: 12, color: "#587068" }}>
        Native microphone capture requires verified sign-in and configured
        AI transcription. Type the destination meanwhile.
      </Text>
    );
  const btn = (label: string, fn: () => void) => (
    <Pressable
      accessibilityRole="button"
      onPress={fn}
      style={{
        padding: 11,
        borderWidth: 1,
        borderColor: "#006B51",
        borderRadius: 9,
      }}
    >
      <Text style={{ color: "#006B51", fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 12, color: "#587068" }}>
        Record up to 14 seconds. Audio remains in temporary cache until you
        explicitly send it to the configured AI transcription provider (which may
        include OpenRouter, OpenAI, Groq or Gemini). Provider retention terms apply. No background recording.
      </Text>
      {state === "idle" && btn("Record voice", start)}
      {state === "recording" && btn("Stop recording", stop)}
      {state === "review" && (
        <>
          {btn("Send recording for transcription", send)}
          {btn("Discard recording", () => {
            void controller
              .discard()
              .catch(() => setMessage("Could not clean recording; use text."));
          })}
        </>
      )}
      {state === "starting" || state === "stopping" || state === "sending" ? (
        <Text>Working…</Text>
      ) : null}
      {message !== "" && (
        <Text accessibilityLiveRegion="polite">{message}</Text>
      )}
    </View>
  );
}
