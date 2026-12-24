import React, { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { usePathname } from "expo-router";
import { offerAndroidApp } from "./installState";
import { Text } from "./text";
import { color } from "./theme";
const KEY = "hoplane.install.dismissed";
const APK = "/download/hoplane.apk";
const readDismissed = () => {
  try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; }
};
export default function InstallBanner() {
  const path = usePathname();
  const [dismissedAt, setDismissedAt] = useState(readDismissed);
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const offer = offerAndroidApp({
    userAgent: navigator.userAgent,
    installed: window.matchMedia("(display-mode: standalone)").matches,
    dismissedAt,
    now: Date.now(),
  });
  // Someone opening a private family link came to check on a trip, not to install.
  const wanted = offer && path !== "/family";
  // The file is added to the site by hand, so never offer one that isn't there.
  useEffect(() => {
    if (!wanted) return;
    fetch(APK, { method: "HEAD" })
      .then((res) => setReady(res.ok && !res.headers.get("content-type")?.includes("html")))
      .catch(() => {});
  }, [wanted]);
  if (!wanted || !ready) return null;
  const close = () => {
    const now = Date.now();
    try { localStorage.setItem(KEY, String(now)); } catch {}
    setDismissedAt(now);
  };
  return (
    <View role="region" aria-label="Install HopLane" style={s.banner}>
      <View style={s.row}>
        <Image source={require("../../assets/icon.png")} style={s.icon} />
        <View style={s.words}>
          <Text style={s.title}>Install HopLane</Text>
          <Text style={s.note}>Android test app, 68 MB</Text>
        </View>
        <a href={APK} download="HopLane.apk" onClick={() => setStarted(true)} style={{ textDecoration: "none" }}>
          <View style={s.install}>
            <Text style={s.installText}>Install</Text>
          </View>
        </a>
        <Pressable accessibilityRole="button" accessibilityLabel="Close install banner" onPress={close} style={s.close}>
          <Text style={s.closeText}>×</Text>
        </Pressable>
      </View>
      {started && (
        <Text accessibilityLiveRegion="polite" style={s.help}>
          When the download finishes, open it and tap Install. Android may ask
          you to allow apps from this browser first.
        </Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  banner: { backgroundColor: color.ink, paddingLeft: 14, paddingRight: 4, paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  icon: { width: 42, height: 42, borderRadius: 10 },
  words: { flex: 1, minWidth: 0 },
  title: { color: color.white, fontSize: 16, lineHeight: 21, fontWeight: "700" },
  note: { color: "#D5E4DE", fontSize: 13, lineHeight: 18 },
  install: { minHeight: 44, justifyContent: "center", paddingHorizontal: 18, borderRadius: 10, backgroundColor: color.yellow },
  installText: { fontSize: 16, fontWeight: "700" },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  closeText: { color: color.white, fontSize: 26, lineHeight: 30 },
  help: { color: color.white, lineHeight: 21, paddingTop: 8, paddingBottom: 4, paddingRight: 12, fontSize: 15 },
});
