import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, Share, View } from "react-native";
import { Text, TextInput } from "../ui/text";
import { ui } from "../ui/styles";
import { color } from "../ui/theme";
import { moveListedTrip, shareListedTrip, stopListedShare } from "./api";
import { duration, privateLink } from "./share";
/** A private link that shows family how many steps of a listed trip are done. */
export default function ShareTrip({ tripId, done, total }: { tripId?: string; done: number; total: number }) {
  const [minutes, setMinutes] = useState("60");
  const [link, setLink] = useState<{ url: string; until: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const alive = useRef(new AbortController());
  useEffect(() => {
    alive.current = new AbortController();
    return () => alive.current.abort();
  }, []);
  const shared = useRef(false);
  shared.current = !!link;
  // A link made before the app was reopened keeps following the trip too.
  useEffect(() => {
    if (!tripId) return;
    const request = new AbortController();
    moveListedTrip(tripId, done, request.signal).catch(() => {
      if (shared.current && !request.signal.aborted) setNotice("Couldn't update the link. It catches up on your next step.");
    });
    return () => request.abort();
  }, [tripId, done]);
  const origin = process.env.EXPO_PUBLIC_FAMILY_SHARE_WEB_URL || (Platform.OS === "web" && typeof window !== "undefined" ? window.location.origin : undefined);
  const time = duration(minutes);
  async function run(work: (id: string, signal: AbortSignal) => Promise<void>) {
    if (!tripId || busy) return;
    const { signal } = alive.current;
    setBusy(true);
    setNotice("");
    await work(tripId, signal).catch(() => {
      if (!signal.aborted) setNotice("That didn't reach HopLane. Check your internet and try again.");
    });
    if (!signal.aborted) setBusy(false);
  }
  const create = () => run(async (id, signal) => {
    if (time === null) return;
    const until = Date.now() + time * 60000;
    const url = privateLink(origin, await shareListedTrip(id, done, total, time, signal));
    if (!url) throw new Error("No website address for the link.");
    setLink({ url, until });
  });
  const stop = () => run(async (id, signal) => {
    await stopListedShare(id, signal);
    setLink(null);
    setNotice("Sharing stopped. The link no longer works.");
  });
  async function send(url: string) {
    try {
      if (Platform.OS === "web") {
        await navigator.clipboard.writeText(url);
        setNotice("Copied. Send it to someone you trust.");
      } else await Share.share({ message: url });
    } catch {
      setNotice("Select the link above and copy it.");
    }
  }
  return (
    <View style={ui.panel}>
      <Text style={ui.title}>Share with family</Text>
      <Text style={ui.note}>
        Anyone with the link sees how many steps are done. It doesn't show your name, location or stops.
      </Text>
      {!tripId ? (
        <Text>This trip isn't online yet. Reopen it with internet to share it.</Text>
      ) : (
        <>
          <Text>Link lasts, in minutes (5 to 120)</Text>
          <TextInput accessibilityLabel="Link minutes" keyboardType="numeric" value={minutes} onChangeText={setMinutes} editable={!busy} style={ui.input} />
          <Pressable accessibilityRole="button" disabled={busy || time === null} onPress={() => void create()} style={[ui.button, ui.secondary, (busy || time === null) && ui.disabled]}>
            <Text style={ui.secondaryText}>{link ? "Create a new link" : "Create family link"}</Text>
          </Pressable>
          {link && (
            <>
              <Text selectable style={{ color: color.green, fontSize: 14 }}>{link.url}</Text>
              <Text style={ui.note}>Works until {new Date(link.until).toLocaleTimeString()}, or until you arrive.</Text>
              <Pressable accessibilityRole="button" onPress={() => void send(link.url)}>
                <Text style={ui.link}>{Platform.OS === "web" ? "Copy link" : "Send link"}</Text>
              </Pressable>
            </>
          )}
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void stop()}>
            <Text style={ui.link}>Stop sharing</Text>
          </Pressable>
        </>
      )}
      {!!notice && <Text accessibilityLiveRegion="polite" style={ui.note}>{notice}</Text>}
    </View>
  );
}
