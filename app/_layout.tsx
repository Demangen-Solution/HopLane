import React, { useEffect, useRef } from "react";
import { Stack } from "expo-router";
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
export default function Layout() {
  return (
    <AuthProvider>
      <TrackingAuthBridge />
      <DemoSessionProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </DemoSessionProvider>
    </AuthProvider>
  );
}
