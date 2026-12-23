# Optional Android voice recording (integrated; device test pending)

The native audio/filesystem dependencies and explicit-consent capture UI are integrated.
The existing web and text fallback remain available. The Android project was generated with microphone permission; APK and physical microphone testing remain pending.
There is **no actual Android microphone or Gemini test yet**.

Integration steps when dependencies and auth session are available:
1. Install the versions prescribed by SDK 58: `npx expo install expo-audio expo-file-system` and rebuild the Android dev client. Enable microphone permission in the plugin and disable background recording. Do not request permission until the passenger taps Record.
2. Instantiate `useAudioRecorder` with the SDK-compatible Android ADTS AAC options in `nativeAudio.ts` (16 kHz mono 32 kbps, cache only). Merge platform-required options from the official preset. Use `requestRecordingPermissionsAsync`, `prepareToRecordAsync`, and `record({ forDuration: 14 })`; implement stop so it obtains the final URI even if the native recorder auto-stopped. Pass the recorder, permission function, and URI-to-File constructor to `expoAndroidRecorderPort`; it uses File.size, bytes(), and delete(). Confirm Android actually produces ADTS AAC on device; reject any other file.
3. UI controls: Record, Stop, Discard, and explicit **Send recording for transcription**. Explain audio goes to Google's Gemini API and may be subject to its provider retention policy. Keep send disabled until recording stops. On screen close, logout, or background, call discard. Make any pending asynchronous start/stop complete cleanup. Never run capture in the driver view, start automatically, or use background recording. On interruption or cleanup error, show text entry and clean any orphan cache clips at next app start.
4. Send through `createNativeAudioSession(...).send(true, bytes => requestAudioTranscript(authConfig, bytes))` only from the consent button. Show returned text as editable, use existing exact-destination confirmation, and route only on verified destination data. Empty/unclear recordings fail closed to manual text. Do not retain recordings or transcripts in analytics.
5. Deploy `voice-transcribe` only when ready, with Supabase Auth variables, server `GEMINI_API_KEY` and `GEMINI_AUDIO_MODEL` explicitly configured with supported audio model. No client Gemini key. Endpoint streams bounded payload (256 KiB), checks mono AAC ADTS frame lengths and duration (15 seconds maximum), uses in-memory inline audio, no file uploads or storage. Per-isolate 3 requests/minute and 1000 user cap, not a production distributed limit. Provision global quota and provider-data policy review before public rollout. Provider may retain data according to its own terms; no claim of guaranteed erasure.
6. Verify permission deny, start/stop, background discard, duration, MIME/file, send consent, offline/failure, deletion, edit and destination confirmation on a physical Android phone. Verify authenticated request and response against actual configured Supabase/Gemini separately.

References:
- https://docs.expo.dev/versions/v58.0.0/sdk/audio/
- https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/
- https://ai.google.dev/gemini-api/docs/audio
