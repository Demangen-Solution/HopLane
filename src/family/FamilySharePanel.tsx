import React, { useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { createShare, publishPosition, revokeShares } from "./api";
import {
  duration,
  parseGrant,
  privateLink,
  shouldPublish,
  type Position,
  type ShareGrant,
  type ShareMode,
} from "./share";

export default function FamilySharePanel({
  owner,
  trip,
  active,
  connected,
  fix,
  now,
  clockOffset = 0,
}: {
  owner: string;
  trip: string;
  active: boolean;
  connected: boolean;
  fix: Position | null;
  now: number;
  clockOffset?: number;
}) {
  const [mode, setMode] = useState<ShareMode>("progress"),
    [minutes, setMinutes] = useState("30"),
    [grant, setGrant] = useState<ShareGrant | null>(null),
    [publishing, setPublishing] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const pending = useRef<AbortController | null>(null),
    position = useRef<AbortController | null>(null),
    last = useRef(0),
    mounted = useRef(true);
  const eligible = active && connected,
    expiry = grant?.expiresAt ?? 0,
    live = !!grant && now < expiry;
  const origin =
    process.env.EXPO_PUBLIC_FAMILY_SHARE_WEB_URL ||
    (Platform.OS === "web" && typeof window !== "undefined"
      ? window.location.origin
      : undefined);
  const link = active && live && grant ? privateLink(origin, grant.token) : null;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.abort();
      position.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!active) {
      pending.current?.abort();
      position.current?.abort();
      setPublishing(false);
    }
  }, [active]);
  useEffect(() => {
    if (!live || !connected) {
      position.current?.abort();
      setPublishing(false);
    }
  }, [live, connected]);
  useEffect(() => {
    if (!fix) position.current?.abort();
  }, [fix]);
  useEffect(() => {
    if (
      !publishing ||
      !shouldPublish(grant, active, connected, fix, last.current, now) ||
      position.current
    )
      return;
    const controller = new AbortController();
    position.current = controller;
    last.current = fix.observedAt;
    void publishPosition(
      owner,
      trip,
      { ...fix, observedAt: fix.observedAt + clockOffset },
      controller.signal,
    )
      .catch(() => {
        if (!controller.signal.aborted && mounted.current) {
          setPublishing(false);
          setNotice("Location update not confirmed. Publishing paused.");
        }
      })
      .finally(() => {
        if (position.current === controller) position.current = null;
      });
    // Abort an in-flight request when consent changes, the screen leaves focus or expiry passes.
  }, [publishing, grant, active, connected, fix, now, clockOffset, owner, trip]);
  useEffect(
    () => () => {
      position.current?.abort();
    },
    [publishing, grant, active, connected],
  );
  const op = async (fn: (c: AbortController) => Promise<void>) => {
    if (!eligible || pending.current) return;
    const c = new AbortController();
    pending.current = c;
    setBusy(true);
    setNotice("");
    try {
      await fn(c);
    } catch {
      if (mounted.current && !c.signal.aborted)
        setNotice(
          "Request not confirmed. No new link displayed; use Revoke all to invalidate outstanding links.",
        );
    } finally {
      if (pending.current === c) pending.current = null;
      if (mounted.current) setBusy(false);
    }
  };
  const start = () =>
    void op(async (c) => {
      const n = duration(minutes);
      if (n === null) return;
      setGrant(null);
      setPublishing(false);
      position.current?.abort();
      const began = Date.now();
      const token = await createShare(owner, trip, mode, n, c.signal);
      if (c.signal.aborted || !mounted.current) return;
      const result = parseGrant(token, mode, n, began);
      if (!result || result.expiresAt <= Date.now()) throw Error();
      setGrant(result);
      last.current = 0;
      setNotice(
        mode === "location"
          ? "Link created. Start location publishing separately when passenger GPS is enabled."
          : "Progress-only link created. No location is published by this link.",
      );
    });
  const revoke = () => {
    setPublishing(false);
    position.current?.abort();
    setGrant(null);
    void op(async (c) => {
      await revokeShares(owner, trip, c.signal);
      if (!c.signal.aborted && mounted.current)
        setNotice("All family links revoked.");
    });
  };
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      if (mounted.current)
        setNotice("Copied. Share it privately with someone you trust.");
    } catch {
      if (mounted.current)
        setNotice("Select the private link to copy manually.");
    }
  };
  return (
    <View style={s.card}>
      <Text style={s.title}>Private family sharing</Text>
      <Text style={s.note}>
        Only create a link if you want someone to follow this trip. Anyone
        holding it can view your chosen information until expiry or revocation.
        Never post publicly.
      </Text>
      <Text>Share mode</Text>
      {(["progress", "location"] as const).map((v) => (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{
            selected: mode === v,
            disabled: busy || !eligible,
          }}
          key={v}
          disabled={busy || !eligible}
          onPress={() => {
            setMode(v);
            setPublishing(false);
            position.current?.abort();
          }}
          style={[s.choice, mode === v && s.selected]}
        >
          <Text>
            {v === "progress"
              ? "Progress only — no GPS"
              : "Progress + my passenger GPS — explicit consent"}
          </Text>
        </Pressable>
      ))}
      <Text>Expiry (5–120 minutes)</Text>
      <TextInput
        accessibilityLabel="Sharing expiry in minutes"
        keyboardType="numeric"
        editable={eligible && !busy}
        value={minutes}
        onChangeText={setMinutes}
        style={s.choice}
      />
      {!origin || !privateLink(origin, "a".repeat(64)) ? (
        <Text style={s.note}>
          Secure family web URL is not configured. Link creation disabled.
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        disabled={
          busy ||
          !eligible ||
          duration(minutes) === null ||
          !privateLink(origin, "a".repeat(64))
        }
        style={[
          s.button,
          (busy ||
            !eligible ||
            duration(minutes) === null ||
            !privateLink(origin, "a".repeat(64))) &&
            s.disabled,
        ]}
        onPress={start}
      >
        <Text style={s.text}>
          Create private {mode === "progress" ? "progress" : "location"} link
        </Text>
      </Pressable>
      {link && grant && (
        <>
          <Text>
            Expires by {new Date(grant.expiresAt).toLocaleTimeString()} ·{" "}
            {grant.mode === "location" ? "location consent" : "progress only"}
          </Text>
          <Text selectable style={s.url}>
            {link}
          </Text>
          {Platform.OS === "web" && (
            <Pressable
              accessibilityRole="button"
              onPress={() => void copy()}
              style={s.choice}
            >
              <Text>Copy private link</Text>
            </Pressable>
          )}
          {grant.mode === "location" && (
            <>
              <Text style={s.note}>
                Location is published only while this screen is focused, the
                trip is active, and fresh passenger GPS is available. If you
                leave, pause or lose service, the last position may remain
                visible temporarily until expiry or revocation. Older unexpired
                location links for this same trip also receive new shared GPS
                positions. Revoke all family links first to stop earlier
                recipients from seeing future updates.
              </Text>
              <Pressable
                accessibilityRole="button"
                disabled={!eligible || busy || mode !== "location"}
                onPress={() => {
                  if (publishing) {
                    position.current?.abort();
                    setPublishing(false);
                  } else {
                    setPublishing(true);
                    setNotice(
                      "Location publishing enabled for fresh passenger GPS only. Enable passenger GPS if off.",
                    );
                  }
                }}
                style={s.choice}
              >
                <Text>
                  {publishing
                    ? "Pause location publishing"
                    : "Start location publishing"}
                </Text>
              </Pressable>
              <Text>
                {publishing
                  ? fix
                    ? "Fresh fixes will be published when eligible."
                    : "Waiting for passenger GPS."
                  : "Location publishing off."}
              </Text>
            </>
          )}
        </>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={!eligible || busy}
        onPress={revoke}
        style={[s.choice, (!eligible || busy) && s.disabled]}
      >
        <Text>Revoke all family links</Text>
      </Pressable>
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={s.note}>
          {notice}
        </Text>
      )}
      {!eligible && (
        <Text style={s.note}>
          Fresh active trip connection required. Sharing is paused.
        </Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: "#fff", padding: 14, borderRadius: 12, gap: 10 },
  title: { fontSize: 18, fontWeight: "700", color: "#15332D" },
  note: { color: "#526C63" },
  choice: {
    borderWidth: 1,
    borderColor: "#DCE7DD",
    padding: 10,
    borderRadius: 8,
  },
  selected: { borderColor: "#006B51", backgroundColor: "#DCF3E4" },
  button: { backgroundColor: "#006B51", padding: 13, borderRadius: 8 },
  text: { color: "#fff", textAlign: "center", fontWeight: "600" },
  url: { color: "#006B51", fontSize: 13 },
  disabled: { opacity: 0.5 },
});
