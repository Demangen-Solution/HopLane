import { MAX_AUDIO_BYTES, MAX_DURATION_SECONDS, parseAudioTranscript, validateAudio } from "../../supabase/functions/_shared/voiceAudio.ts";

export const androidRecordingOptions = {
  extension: ".aac", sampleRate: 16000, numberOfChannels: 1, bitRate: 32000, directory: "cache",
  android: { outputFormat: "aac_adts", audioEncoder: "aac" },
} as const;

// Implement with SDK 58's Expo Audio recorder + FileSystem File. Dependency
// deliberately injected until the native modules are installed/device-tested.
export interface RecorderPort {
  requestPermission(): Promise<boolean>;
  start(maxSeconds: number): Promise<void>;
  stop(): Promise<{ uri: string }>;
  size(uri: string): Promise<number>;
  read(uri: string): Promise<Uint8Array>;
  remove(uri: string): Promise<void>;
}
type State = "idle" | "starting" | "recording" | "stopping" | "review" | "sending";
export function createNativeAudioSession(port: RecorderPort, notify: (state: State) => void = () => {}) {
  let state: State = "idle";
  let uri: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancelled = false;
  function set(next: State) { state = next; notify(next); }
  async function remove() {
    if (uri) {
      await port.remove(uri);
      uri = undefined;
    }
  }
  async function stop() {
    if (state !== "recording") return;
    clearTimeout(timer);
    set("stopping");
    try {
      uri = (await port.stop()).uri;
      if (!uri || await port.size(uri) > MAX_AUDIO_BYTES) throw new Error("Invalid audio file.");
      if (cancelled) { await remove(); set("idle"); return; }
      set("review");
    } catch (error) {
      try { await remove(); } finally { set("idle"); }
      throw error;
    }
  }
  return {
    get state() { return state; },
    async start() {
      if (state !== "idle") throw new Error("Recording already in progress.");
      // Clean a previous clip before the next recording.
      set("starting"); cancelled = false;
      try {
        await remove();
        if (!await port.requestPermission() || cancelled) { set("idle"); return; }
        // Leave headroom for native encoder frame padding; port must hard-cap duration.
        await port.start(MAX_DURATION_SECONDS - 1);
        set("recording");
        if (cancelled) { await stop(); return; }
        timer = setTimeout(() => { void stop().catch(() => {}); }, (MAX_DURATION_SECONDS - 1) * 1000);
      } catch (error) { set("idle"); throw error; }
    },
    stop,
    async discard() {
      cancelled = true;
      if (state === "recording") await stop();
      else if (state === "review" || state === "idle") { await remove(); set("idle"); }
      // Cancelled while permission or stop pending: completion deletes clip.
      // While in transit, discard suppresses the response and cleanup runs in finally.
    },
    async send(confirmed: boolean, sendAudio: (bytes: Uint8Array) => Promise<string>) {
      if (!confirmed || state !== "review" || !uri) throw new Error("Review recording and confirm sending it first.");
      set("sending");
      let bytes: Uint8Array | undefined;
      try {
        if (await port.size(uri) > MAX_AUDIO_BYTES) throw new Error("Audio too large.");
        bytes = await port.read(uri);
        validateAudio(bytes);
        if (cancelled) throw new Error("Recording discarded.");
        const text = await sendAudio(bytes);
        if (cancelled) throw new Error("Recording discarded.");
        return parseAudioTranscript({ transcript: text });
      } finally {
        bytes?.fill(0);
        try { await remove(); } finally { set("idle"); }
      }
    },
  };
}

export async function requestAudioTranscript(
  config: { supabaseUrl:string; publicKey:string; userAccessToken:string },
  audio:Uint8Array, transport = fetch,
):Promise<string> {
  validateAudio(audio);
  if (!config.supabaseUrl || !config.publicKey || !config.userAccessToken) throw new Error("Sign-in and voice service configuration required.");
  const url = new URL(config.supabaseUrl);
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error("Invalid service URL.");
  const result = await transport(url.origin + "/functions/v1/voice-transcribe",{
    method:"POST", headers:{"Content-Type":"audio/aac","X-Recording-Consent":"confirmed",apikey:config.publicKey,Authorization:"Bearer "+config.userAccessToken},
    body:new Uint8Array(audio), signal:AbortSignal.timeout(25000), redirect:"error"
  });
  if (!result.ok) throw new Error("Transcription unavailable. Type the destination.");
  const data = await result.json();
  if (data?.requiresConfirmation !== true) throw new Error("Invalid transcription response.");
  return parseAudioTranscript({transcript:data.transcript});
}

// Structurally typed adapter: inject the actual Expo SDK 58 API objects from
// a native development build. No native dependency enters the web bundle.
type ExpoRecorder = {
  uri: string | null;
  prepareToRecordAsync(): Promise<void>;
  record(options: { forDuration: number }): void;
  stop(): Promise<void>;
  getStatus(): { isRecording: boolean };
};
type ExpoCacheFile = { size: number; bytes(): Promise<Uint8Array>; delete(): void };
export function expoAndroidRecorderPort(
  requestRecordingPermissionsAsync: () => Promise<{ granted: boolean }>,
  recorder: ExpoRecorder,
  openCacheFile: (uri: string) => ExpoCacheFile,
): RecorderPort {
  return {
    async requestPermission() { return (await requestRecordingPermissionsAsync()).granted; },
    async start(maxSeconds) {
      await recorder.prepareToRecordAsync();
      recorder.record({forDuration: Math.min(maxSeconds, MAX_DURATION_SECONDS - 1)});
    },
    async stop() {
      if (recorder.getStatus().isRecording) await recorder.stop();
      if (!recorder.uri) throw new Error("No recorded audio.");
      return {uri:recorder.uri};
    },
    async size(uri) { return openCacheFile(uri).size; },
    async read(uri) { return openCacheFile(uri).bytes(); },
    async remove(uri) { openCacheFile(uri).delete(); },
  };
}
