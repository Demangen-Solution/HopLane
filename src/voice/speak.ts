import * as Speech from "expo-speech";
import { chooseSpeech, type DeviceVoice, type Spoken } from "./speech";

/** Some browsers never answer when no voice is installed. */
async function deviceVoices(): Promise<DeviceVoice[]> {
  try {
    return await Promise.race([
      Speech.getAvailableVoicesAsync(),
      new Promise<DeviceVoice[]>((resolve) => setTimeout(() => resolve([]), 1000)),
    ]);
  } catch {
    return [];
  }
}
/** False when this device has no voice that can say it. */
export async function speakUrdu(
  spoken: Spoken,
  options: { onError?: () => void; isCurrent?: () => boolean } = {},
): Promise<boolean> {
  const choice = chooseSpeech(spoken, await deviceVoices());
  if (!choice) return false;
  if (options.isCurrent && !options.isCurrent()) return true;
  Speech.speak(choice.text, { language: choice.language, voice: choice.voice, onError: options.onError });
  return true;
}
