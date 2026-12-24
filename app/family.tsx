import React, { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { AppState, Platform, Pressable, View } from "react-native";
import { Text } from "../src/ui/text";
import Page from "../src/ui/Page";
import { ui } from "../src/ui/styles";
import { supabase } from "../src/auth/client";
import { readFamily } from "../src/family/api";
import type { FamilySnapshot } from "../src/family/share";
import { consumeFamilyLink, subscribeFamilyLinks } from "../src/family/browserLink";

export default function FamilyViewer() {
  const [token, setToken] = useState<string | null>(null),
    [ready, setReady] = useState(false),
    [focused, setFocused] = useState(false),
    [foreground, setForeground] = useState(AppState.currentState === "active"),
    [snapshot, setSnapshot] = useState<FamilySnapshot | null>(null),
    [checked, setChecked] = useState<number | null>(null),
    [notice, setNotice] = useState("Checking private trip link…"),
    [now, setNow] = useState(Date.now());
  const request = useRef<AbortController | null>(null);
  const cancelRequest = () => {
    request.current?.abort();
    // Free the slot now, so the next link does not wait for a later poll.
    request.current = null;
  };
  useEffect(() => {
    setReady(true);
    if (Platform.OS !== "web") return;
    setToken(consumeFamilyLink());
    return subscribeFamilyLinks((next) => {
      cancelRequest();
      setSnapshot(null);
      setChecked(null);
      setNotice("Checking private trip link…");
      setToken(next);
    });
  }, []);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        cancelRequest();
        setSnapshot(null);
      };
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      setForeground(s === "active");
      if (s !== "active") {
        cancelRequest();
        setSnapshot(null);
      }
    });
    return () => sub.remove();
  }, []);
  const active = focused && foreground;
  const load = useCallback(async () => {
    if (!token || !active || !supabase || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const data = await readFamily(token, controller.signal);
      if (controller.signal.aborted) return;
      setSnapshot(data);
      setChecked(Date.now());
      setNotice(
        data
          ? ""
          : "Trip unavailable: link expired, revoked, invalid or trip ended.",
      );
    } catch {
      setSnapshot(null);
      setChecked(null);
      setNotice(
        "Live update unavailable. No cached private location is displayed.",
      );
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) request.current = null;
    }
  }, [active, token]);
  useEffect(() => {
    if (!active || !token || !supabase) {
      setSnapshot(null);
      setChecked(null);
      return;
    }
    void load();
    const poll = setInterval(() => void load(), 10000),
      clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
      request.current?.abort();
    };
  }, [active, token, load]);
  const freshResponse = active && checked !== null && now - checked <= 16000;
  return (
    <Page
      header={
        <>
          <Text accessibilityRole="header" style={ui.heading}>
            Private trip progress
          </Text>
          <Text>
            You can only view this trip. This page doesn't ask for your location
            or show who anyone is. Keep the link private.
          </Text>
        </>
      }
    >
      <View style={ui.panel}>
        {Platform.OS !== "web" ? (
          <Text>Open the original private link in a web browser.</Text>
        ) : !supabase ? (
          <Text>Family sharing service is not configured.</Text>
        ) : !ready ? (
          <Text>Checking link…</Text>
        ) : !token ? (
          <Text>
            No valid private link was supplied. Open the original link again;
            the token is intentionally not retained in the address bar.
          </Text>
        ) : !freshResponse || !snapshot ? (
          <Text accessibilityLiveRegion="polite">
            {notice || "No fresh trip update. Refresh to check."}
          </Text>
        ) : (
          <>
            <Text style={ui.title}>Trip in progress</Text>
            <Text>
              {snapshot.completedLegs} of {snapshot.totalLegs} journey steps
              complete
            </Text>
            <Text style={ui.note}>
              Checked at {new Date(checked!).toLocaleTimeString()}
            </Text>
            {snapshot.location ? (
              <>
                <Text style={ui.title}>
                  {snapshot.location.fresh &&
                  now - snapshot.location.observedAt <= 60000
                    ? "Recent shared passenger location"
                    : "Last shared passenger location — not live"}
                </Text>
                <Text selectable>
                  {snapshot.location.lat.toFixed(5)},{" "}
                  {snapshot.location.lon.toFixed(5)}
                </Text>
                <Text style={ui.note}>
                  Observed at{" "}
                  {new Date(snapshot.location.observedAt).toLocaleTimeString()}{" "}
                  ·{" "}
                  {snapshot.location.fresh &&
                  now - snapshot.location.observedAt <= 60000
                    ? "recent update"
                    : "stale update; passenger may have moved"}
                </Text>
              </>
            ) : (
              <Text>
                No passenger location available. It may not be shared, or no
                recent update exists.
              </Text>
            )}
          </>
        )}
        {token && supabase && (
          <Pressable
            accessibilityRole="button"
            onPress={() => void load()}
            style={ui.button}
          >
            <Text style={ui.buttonText}>Refresh trip</Text>
          </Pressable>
        )}
      </View>
    </Page>
  );
}
