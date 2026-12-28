import React, { useCallback, useEffect, useState } from "react";
import { Link } from "expo-router";
import { Pressable, View } from "react-native";
import { Text } from "../ui/text";
import { ui } from "../ui/styles";
import { finishPoints, totalPoints } from "./points";
const rule = "10 coins for a finished trip of 10 minutes or more, up to 4 trips a day. Coins buy things in the coin shop and can't be changed into cash.";
/** The person's total, or what a finished trip earned when tripId is given. */
export default function Points({ tripId }: { tripId?: string }) {
  const [state, setState] = useState<{ earned: number | null; total: number | null } | "loading">("loading");
  const load = useCallback(async () => {
    setState("loading");
    const earned = tripId ? await finishPoints(tripId).catch(() => null) : null;
    setState({ earned, total: await totalPoints().catch(() => null) });
  }, [tripId]);
  useEffect(() => void load(), [load]);
  if (state === "loading") return <Text style={ui.note}>Checking your coins…</Text>;
  const failed = state.total === null || (!!tripId && state.earned === null);
  return (
    <View style={{ gap: 6 }}>
      {failed ? (
        <>
          <Text style={ui.note}>Couldn't check your coins. Connect to the internet and try again.</Text>
          <Pressable accessibilityRole="button" onPress={load}><Text style={ui.link}>Try again</Text></Pressable>
        </>
      ) : (
        <>
          {!!tripId && <Text style={ui.title}>{state.earned ? `You earned ${state.earned} coins` : "No coins for this trip"}</Text>}
          <Text style={tripId ? undefined : ui.title}>{state.total} HopLane coins</Text>
        </>
      )}
      <Link href="/shop" style={ui.link}>Open the coin shop</Link>
      <Text style={ui.note}>{rule}</Text>
    </View>
  );
}
