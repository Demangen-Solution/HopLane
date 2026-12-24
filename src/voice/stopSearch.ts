/** Finds stops by how a name sounds, so "نمائش", "नुमाइश" and "Numaish
 * chowrangi" all reach "Numaish". It only suggests; the person still picks. */

const urdu: Record<string, string> = {
  ب: "B", پ: "P", ف: "P", ت: "T", ٹ: "T", ط: "T", ة: "T",
  ث: "S", س: "S", ص: "S", ش: "X", ج: "J", چ: "C", خ: "K", ک: "K", ك: "K", ق: "K",
  د: "D", ڈ: "D", ذ: "Z", ز: "Z", ژ: "Z", ض: "Z", ظ: "Z", ر: "R", ڑ: "R",
  غ: "G", گ: "G", ل: "L", م: "M", ن: "N", ں: "N",
};
const hindi: Record<string, string> = {
  ब: "B", भ: "B", प: "P", फ: "P", त: "T", थ: "T", ट: "T", ठ: "T",
  स: "S", श: "X", ष: "X", ज: "J", झ: "J", च: "C", छ: "C", क: "K", ख: "K",
  द: "D", ध: "D", ड: "D", ढ: "D", र: "R", ग: "G", घ: "G", ल: "L", म: "M",
  न: "N", ण: "N", "ं": "N", "ँ": "N",
};
// Consonants with a dot below are separate sounds: ज़ is z, ड़ is r, फ़ is f.
const hindiDotted: Record<string, string> = { ज: "Z", ड: "R", ढ: "R", फ: "P", क: "K", ख: "K", ग: "G" };
const latinPairs: Record<string, string> = { sh: "X", ch: "C", kh: "K", gh: "G", ph: "P", th: "T", dh: "D", zh: "Z", ck: "K" };
const latin: Record<string, string> = {
  b: "B", p: "P", f: "P", t: "T", s: "S", j: "J", c: "K", k: "K", q: "K", x: "KS",
  d: "D", z: "Z", r: "R", g: "G", l: "L", m: "M", n: "N",
};

/** The consonants of one word. Vowels, h, w and y are spelled too freely to compare. */
function sound(word: string): string {
  let out = "";
  const text = word.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i], next = text[i + 1] ?? "";
    if (latinPairs[c + next]) { out += latinPairs[c + next]; i++; continue; }
    if (c === "c" && /[eiy]/.test(next)) out += "S";
    else if (next === "\u093c" && hindiDotted[c]) out += hindiDotted[c];
    else if (/[0-9]/.test(c)) out += c;
    else if (/[۰-۹]/.test(c)) out += c.charCodeAt(0) - 0x6f0;
    else if (/[०-९]/.test(c)) out += c.charCodeAt(0) - 0x966;
    else out += latin[c] ?? urdu[c] ?? hindi[c] ?? "";
  }
  return out.replace(/([A-Z])\1+/g, "$1");
}

// Words around a place name in a spoken request.
const filler = new Set(
  ("mujhe mujhay mjhe hamein mein main me may mai jana jaana jaane hai he hain hoon hun ho ko ke kay ka ki pe par pay se tak paas pas qareeb chahta chahti chahiye raha rahi " +
    "i want to go going the at near please take is my and from " +
    "مجھے ہمیں میں جانا جانے ہے ہیں ہوں ہو کو کے کا کی پہ پر سے تک پاس قریب چاہتا چاہتی چاہیے رہا رہی " +
    "मुझे हमें में मैं जाना जाने है हैं हूं हूँ हो को के का की पे पर से तक पास करीब चाहता चाहती चाहिए रहा रही").split(" "),
);
// Shared by many stops, so on their own they say little about which one is meant.
const common = new Set(
  "chowrangi chowk mor more stop bus colony town road goth market station sector block no number phase hospital masjid".split(" ").map(sound),
);

const known = new Map<string, string[]>();
/** Thousands of names are compared on every keystroke, so each is worked out once. */
function nameSounds(name: string): string[] {
  let found = known.get(name);
  if (!found) known.set(name, (found = sounds(name)));
  return found;
}
function sounds(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((word) => word && !filler.has(word))
    .map(sound)
    .filter(Boolean);
}
function weight(word: string): number {
  return common.has(word) ? word.length * 0.2 : word.length;
}
function nearly(a: string, b: string): boolean {
  if (a === b) return true;
  if (common.has(a) || common.has(b)) return false;
  // One slip is forgiven only in a word long enough to stay recognisable.
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (s: string, from: number) => s.slice(from);
  return rest(a, i + 1) === rest(b, i + 1) || rest(a, i + 1) === rest(b, i) || rest(a, i) === rest(b, i + 1);
}
function score(query: string[], name: string[]): number {
  const q = query.join(""), n = name.join("");
  if (!q || !n || query.every((word) => common.has(word))) return 0;
  if (q === n) return 2;
  // Word breaks differ between scripts: "قائد آباد" is "Quaidabad".
  if (q.length >= 4 && n.length >= 4 && (n.includes(q) || q.includes(n)))
    return 1 + Math.min(q.length, n.length) / Math.max(q.length, n.length);
  let matched = 0, total = 0, telling = false;
  for (const word of name) {
    total += weight(word);
    if (word.length >= 2 && query.some((other) => nearly(other, word))) {
      matched += weight(word);
      if (!common.has(word)) telling = true;
    }
  }
  return telling ? matched / total : 0;
}

export function findStops<T extends { name: string }>(stops: T[], query: string): T[] {
  const typed = query.toLowerCase().trim();
  // "orangi" means Orangi Town before Korangi, which only contains those letters.
  const at = (stop: T) => {
    const name = stop.name.toLowerCase();
    return name === typed ? 0 : (" " + name).replace(/[(-]/g, " ").includes(" " + typed) ? 1 : 2;
  };
  const exact = stops.filter((stop) => stop.name.toLowerCase().includes(typed));
  if (!typed || exact.length) return typed ? exact.sort((a, b) => at(a) - at(b)) : exact;
  const spoken = sounds(typed);
  return stops
    .map((stop) => ({ stop, score: score(spoken, nameSounds(stop.name)) }))
    .filter((hit) => hit.score >= 0.4)
    .sort((a, b) => b.score - a.score)
    .map((hit) => hit.stop);
}
