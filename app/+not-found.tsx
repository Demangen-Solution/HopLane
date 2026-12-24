import React from "react";
import { Link } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Text } from "../src/ui/text";
import { ui } from "../src/ui/styles";
import { color } from "../src/ui/theme";
export default function NotFound() {
  return (
    <View style={s.page}>
      <Text accessibilityRole="header" style={ui.heading}>
        Page not found
      </Text>
      <Text >This address is not part of HopLane.</Text>
      <Link href="/" replace style={[ui.link, { color: color.ink }]}>
        ‹ HopLane home
      </Link>
    </View>
  );
}
const s = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 8,
    backgroundColor: color.yellow,
  },
});
