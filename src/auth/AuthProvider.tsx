import React, { createContext, useContext, useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { supabase, authConfigured } from "./client";
import { markActive } from "../beta/api";
import { offlineStorage } from "../offline/storage";
import {
  keepsLoadedProfile,
  parseProfile,
  type AccountProfile,
} from "./validation";
type AuthContextValue = {
  configured: boolean;
  /** Signed in, or signed in here before and now without internet. */
  member: boolean;
  initializing: boolean;
  session: Session | null;
  profile: AccountProfile | null;
  profileLoading: boolean;
  profileError: string | null;
  refreshProfile: () => void;
};
// Only opens the public planner offline. The server checks every request on its own.
const memberKey = "hoplane:member";
const rememberMember = (yes: boolean) =>
  void (yes ? offlineStorage.setItem(memberKey, "1") : offlineStorage.removeItem(memberKey)).catch(() => {});
const AuthContext = createContext<AuthContextValue | null>(null);
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(authConfigured);
  const [offlineMember, setOfflineMember] = useState(false);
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
      if (next || event === "SIGNED_OUT") {
        rememberMember(!!next);
        setOfflineMember(false);
      }
      // An expired session can't be renewed without internet. That is not a sign-out.
      if (!next && event === "INITIAL_SESSION")
        setTimeout(() => {
          void (async () => {
            const { data, error } = await client.auth.getSession();
            const before = !data.session && error ? await offlineStorage.getItem(memberKey) : null;
            setOfflineMember(before === "1");
          })()
            .catch(() => {})
            .finally(() => setInitializing(false));
        }, 0);
      else setInitializing(false);
      if (
        event === "SIGNED_OUT" ||
        event === "SIGNED_IN" ||
        event === "USER_UPDATED"
      ) {
        // Re-verify in the background; clearing a still-valid profile would
        // unmount the open screen and lose whatever the person was typing.
        setLoaded((current) =>
          keepsLoadedProfile(event, current?.owner, next?.user.id)
            ? current
            : null,
        );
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
    void markActive(userId).catch(() => {});
    let cancelled = false;
    // A failed background re-check keeps this account's last verified profile;
    // the server still authorizes every action on its own.
    const settle = (result: NonNullable<typeof loaded>, failed: boolean) =>
      setLoaded((current) =>
        failed && current?.owner === userId && current.row ? current : result,
      );
    setLoaded((current) => (current?.owner === userId ? current : null));
    void (async () => {
      try {
        const { data, error } = await client
          .from("profiles")
          .select("id, display_name, role")
          .eq("id", userId)
          .maybeSingle();
        if (cancelled) return;
        const row = error ? null : parseProfile(data, userId);
        settle(
          {
            owner: userId,
            row,
            error: row
              ? null
              : "Verified profile unavailable. Retry after connecting; restricted actions remain disabled.",
          },
          !!error,
        );
      } catch {
        if (!cancelled)
          settle(
            {
              owner: userId,
              row: null,
              error:
                "Could not load profile. Restricted actions remain disabled.",
            },
            true,
          );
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
        member: !!session || offlineMember,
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
