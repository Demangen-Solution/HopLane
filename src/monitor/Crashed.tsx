import React, { useEffect } from "react";
import { Pressable, View } from "react-native";
import type { ErrorBoundaryProps } from "expo-router";
import { Text } from "../ui/text";
import { ui } from "../ui/styles";
import { color } from "../ui/theme";
import { reportError } from "./errors";
/** Shown in place of a blank screen when a screen fails to draw. */
export default function Crashed({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => reportError(error), [error]);
  return (
    <View style={{ flex: 1, padding: 24, gap: 14, alignItems: "center", justifyContent: "center", backgroundColor: color.sheet }}>
      <Text accessibilityRole="header" style={ui.heading}>Something broke</Text>
      <Text>HopLane has told us about it. Your saved trip is still on this device.</Text>
      <Pressable accessibilityRole="button" onPress={() => void retry()} style={ui.button}>
        <Text style={ui.buttonText}>Try again</Text>
      </Pressable>
    </View>
  );
}
