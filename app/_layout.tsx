import React, { useEffect, useRef } from "react";
import { Platform, View, useWindowDimensions } from "react-native";
import { useFonts } from "expo-font";
import { Stack, usePathname } from "expo-router";
import AppTabs, { activeTab } from "../src/ui/AppTabs";
import InstallBanner from "../src/ui/InstallBanner";
import { color, fontFiles } from "../src/ui/theme";
import { DemoSessionProvider } from "../src/demo/session";
import { AuthProvider, useAuth } from "../src/auth/AuthProvider";
import { parsePublicConfig } from "../src/auth/validation";
import {
  updateTrackingAuth,
  stopDriverTracking,
} from "../src/tracking/driverTracking";
function TrackingAuthBridge() {
  const { session, initializing } = useAuth();
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (initializing) return;
    const uid = session?.user.id ?? null;
    const old = previous.current;
    previous.current = uid;
    if (!uid || (old && old !== uid)) {
      void stopDriverTracking().catch(() => {});
      return;
    }
    if (session) {
      const c = parsePublicConfig(
        process.env.EXPO_PUBLIC_SUPABASE_URL,
        process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
      );
      if (c)
        void updateTrackingAuth({
          url: c.url,
          publicKey: c.key,
          accessToken: session.access_token,
        }, session.user.id).catch(() => {});
    }
  }, [session?.access_token, session?.user.id, initializing]);
  return null;
}
const web = Platform.OS === "web";
const titles = {
  index: "HopLane: Karachi bus trips by fare and time",
  "for-drivers": "HopLane for bus drivers",
  about: "About HopLane",
  plan: "Plan a trip | HopLane",
  trip: "Your trip | HopLane",
  driver: "Driver demo | HopLane",
  account: "Your account | HopLane",
  "passenger-planner": "Live routes | HopLane",
  "active-trip": "Your live trip | HopLane",
  "shared-transport": "Chingchi and shared rickshaw | HopLane",
  "verified-driver": "Driver shift | HopLane",
  admin: "Administration | HopLane",
  family: "Private trip | HopLane",
};
/** The website pages stand alone; app screens get tabs, at the side when wide. */
function Frame() {
  const tab = activeTab(usePathname(), !web);
  const side = useWindowDimensions().width >= 900;
  return (
    <View style={{ flex: 1 }}>
      <InstallBanner />
      <View style={{ flex: 1, flexDirection: side ? "row-reverse" : "column", backgroundColor: color.sheet }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.sheet } }}>
            {Object.entries(titles).map(([name, title]) => (
              <Stack.Screen key={name} name={name} options={{ title }} />
            ))}
          </Stack>
        </View>
        {tab && <AppTabs active={tab} side={side} />}
      </View>
    </View>
  );
}
export default function Layout() {
  const [loaded, fontError] = useFonts(fontFiles);
  // A browser swaps fonts in when they arrive; Android needs them before drawing.
  if (!web && !loaded && !fontError) return null;
  return (
    <AuthProvider>
      <TrackingAuthBridge />
      <DemoSessionProvider>
        <Frame />
      </DemoSessionProvider>
    </AuthProvider>
  );
}
