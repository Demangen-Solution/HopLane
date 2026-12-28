import React, { useEffect, useRef } from "react";
import { Platform, View, useWindowDimensions } from "react-native";
import { useFonts } from "expo-font";
import { Stack, usePathname } from "expo-router";
import { watchErrors } from "../src/monitor/errors";
import AppTabs, { activeTab } from "../src/ui/AppTabs";
import InstallBanner from "../src/ui/InstallBanner";
import { color, fontFiles } from "../src/ui/theme";
import { AuthProvider, useAuth } from "../src/auth/AuthProvider";
import { SignInGate } from "../src/auth/Account";
import { parsePublicConfig } from "../src/auth/validation";
import {
  updateTrackingAuth,
  stopDriverTracking,
} from "../src/tracking/driverTracking";
watchErrors();
export { default as ErrorBoundary } from "../src/monitor/Crashed";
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
  index: "HopLane: Karachi bus trips by fare and changes",
  "for-drivers": "HopLane for bus drivers",
  about: "About HopLane",
  privacy: "Privacy policy | HopLane",
  terms: "Terms of use | HopLane",
  plan: "Plan a trip | HopLane",
  trip: "Your trip | HopLane",
  driver: "Driver shift | HopLane",
  account: "Your account | HopLane",
  "passenger-planner": "Live routes | HopLane",
  "active-trip": "Your live trip | HopLane",
  "shared-transport": "Chingchi and shared rickshaw | HopLane",
  "verified-driver": "Driver shift | HopLane",
  shop: "Coin shop | HopLane",
  admin: "Administration | HopLane",
  family: "Private trip | HopLane",
};
// The website, the account form and a family member's private link need no account.
const open = new Set(["for-drivers", "about", "privacy", "terms", "account", "family", "+not-found", ...(web ? ["index"] : [])]);
function Gate({ screen, children }: { screen: string; children: React.ReactElement }) {
  const { configured, initializing, member } = useAuth();
  if (!configured || member || open.has(screen)) return children;
  return initializing ? <View style={{ flex: 1, backgroundColor: color.sheet }} /> : <SignInGate />;
}
/** The website pages stand alone; app screens get tabs, at the side when wide. */
function Frame() {
  const { configured, member } = useAuth();
  const here = activeTab(usePathname(), !web);
  const tab = member || !configured ? here : null;
  const side = useWindowDimensions().width >= 900;
  return (
    <View style={{ flex: 1 }}>
      <InstallBanner />
      <View style={{ flex: 1, flexDirection: side ? "row-reverse" : "column", backgroundColor: color.sheet }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Stack screenLayout={({ route, children }) => <Gate screen={route.name}>{children}</Gate>} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.sheet } }}>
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
      <Frame />
    </AuthProvider>
  );
}
