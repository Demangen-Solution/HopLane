/** One sentence in both scripts. Spoken Urdu and Hindi are nearly the same, so a
 * device without an Urdu voice can still say it properly with a Hindi one. */
export type Spoken = { ur: string; hi: string };
export type DeviceVoice = { identifier: string; name: string; language: string; quality?: string };
export type SpeechChoice = { text: string; language: string; voice?: string };

export const travelQuestions: Record<"destination" | "preferences" | "budget", Spoken> = {
  destination: {
    ur: "آپ کہاں جانا چاہتے ہیں؟ جگہ یا قریبی مشہور مقام کا نام بتائیں۔",
    hi: "आप कहाँ जाना चाहते हैं? जगह या क़रीबी मशहूर मक़ाम का नाम बताएँ।",
  },
  budget: {
    ur: "آپ کا بجٹ کتنا ہے؟ کم کرایہ چاہیے، کم سٹاپ، یا کم بسیں بدلنی ہیں؟",
    hi: "आप का बजट कितना है? कम किराया चाहिए, कम स्टॉप, या कम बसें बदलनी हैं?",
  },
  preferences: {
    ur: "آپ کا بجٹ کتنا ہے؟ کتنی دیر میں پہنچنا ہے؟ سستی، تیز، یا درمیانی سواری چاہیے؟",
    hi: "आप का बजट कितना है? कितनी देर में पहुँचना है? सस्ती, तेज़, या दरमियानी सवारी चाहिए?",
  },
};

export function waitingAlert(stop: string, count: number): Spoken {
  if (count === 0)
    return { ur: `${stop} پر کوئی مسافر انتظار نہیں کر رہا۔`, hi: `${stop} पर कोई मुसाफ़िर इंतज़ार नहीं कर रहा।` };
  if (count === 1)
    return { ur: `${stop} پر ایک مسافر انتظار کر رہا ہے۔`, hi: `${stop} पर एक मुसाफ़िर इंतज़ार कर रहा है।` };
  return { ur: `${stop} پر ${count} مسافر انتظار کر رہے ہیں۔`, hi: `${stop} पर ${count} मुसाफ़िर इंतज़ार कर रहे हैं।` };
}

/** The best installed voice, or null when the device can only misread the text.
 * An empty list means the device did not say, so Urdu is still worth trying. */
export function chooseSpeech(spoken: Spoken, voices: DeviceVoice[]): SpeechChoice | null {
  if (!voices.length) return { text: spoken.ur, language: "ur-PK" };
  const rank = (voice: DeviceVoice) =>
    (/^ur[-_]PK/i.test(voice.language) ? 2 : 0) +
    (voice.quality === "Enhanced" || /natural|neural|google/i.test(voice.name) ? 1 : 0);
  for (const script of ["ur", "hi"] as const) {
    const [best] = voices
      .filter((voice) => new RegExp(`^${script}([-_]|$)`, "i").test(voice.language))
      .sort((a, b) => rank(b) - rank(a));
    if (best) return { text: spoken[script], language: best.language.replace("_", "-"), voice: best.identifier };
  }
  return null;
}
