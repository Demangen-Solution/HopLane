import React, { createContext, useContext, useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { supabase, authConfigured } from "./client";
import { parseProfile, type AccountProfile } from "./validation";
type AuthContextValue = {
  configured: boolean;
  initializing: boolean;
  session: Session | null;
  profile: AccountProfile | null;
  profileLoading: boolean;
  profileError: string | null;
  refreshProfile: () => void;
};
const AuthContext = createContext<AuthContextValue | null>(null);
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(authConfigured);
  const [loaded, setLoaded] = useState<{
    owner: string;
    row: AccountProfile | null;
    error: string | null;
  } | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, next) => {
      setSession(next);
      // Handle initial session via official event; callback does not await additional auth calls.
      setInitializing(false);
      if (
        event === "SIGNED_OUT" ||
        event === "SIGNED_IN" ||
        event === "USER_UPDATED"
      ) {
        setLoaded(null);
        setRevision((r) => r + 1);
      }
    });
    const state =
      Platform.OS === "web"
        ? null
        : AppState.addEventListener("change", (s) => {
            if (s === "active") client.auth.startAutoRefresh();
            else client.auth.stopAutoRefresh();
          });
    return () => {
      subscription.unsubscribe();
      state?.remove();
    };
  }, []);
  const userId = session?.user.id;
  useEffect(() => {
    const client = supabase;
    if (!client || !userId) return;
    let cancelled = false;
    setLoaded(null);
    void (async () => {
      try {
        const { data, error } = await client
          .from("profiles")
          .select("id, display_name, role")
          .eq("id", userId)
          .maybeSingle();
        if (cancelled) return;
        const row = error ? null : parseProfile(data, userId);
        setLoaded({
          owner: userId,
          row,
          error: row
            ? null
            : "Verified profile unavailable. Retry after connecting; restricted actions remain disabled.",
        });
      } catch {
        if (!cancelled)
          setLoaded({
            owner: userId,
            row: null,
            error:
              "Could not load profile. Restricted actions remain disabled.",
          });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, revision]);
  const matching = loaded?.owner === userId ? loaded : null;
  return (
    <AuthContext.Provider
      value={{
        configured: authConfigured,
        initializing,
        session,
        profile: matching?.row ?? null,
        profileLoading: !!userId && !matching,
        profileError: matching?.error ?? null,
        refreshProfile: () => {
          setLoaded(null);
          setRevision((r) => r + 1);
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
export function useOptionalAuth() {
  return useContext(AuthContext);
}
export function useAuth() {
  const context = useOptionalAuth();
  if (!context) throw Error("Wrap the app in AuthProvider first");
  return context;
}
