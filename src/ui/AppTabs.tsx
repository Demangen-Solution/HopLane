import React from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import type { ImageSourcePropType } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./text";
import { color } from "./theme";
type Tab = { href: "/plan" | "/passenger-planner" | "/shared-transport" | "/account"; label: string; icon: ImageSourcePropType; also?: string[] };
const tabs: Tab[] = [
  { href: "/plan", label: "Plan", icon: require("../../assets/brand/tab-plan.png"), also: ["/trip"] },
  { href: "/passenger-planner", label: "Live routes", icon: require("../../assets/brand/tab-bus.png"), also: ["/active-trip"] },
  { href: "/shared-transport", label: "Rickshaw", icon: require("../../assets/brand/tab-rickshaw.png") },
  { href: "/account", label: "Account", icon: require("../../assets/brand/tab-account.png") },
];
/** On a phone the planner is the first screen, so "/" counts as Plan there. */
export function activeTab(path: string, planAtRoot: boolean) {
  const here = planAtRoot && path === "/" ? "/plan" : path;
  return tabs.find((t) => t.href === here || t.also?.includes(here))?.href ?? null;
}
export default function AppTabs({ active, side }: { active: string; side: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={side ? s.side : [s.bottom, { paddingBottom: insets.bottom + 6 }]}
    >
      {tabs.map((tab) => {
        const on = tab.href === active;
        return (
          <Pressable
            key={tab.href}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => router.navigate(tab.href)}
            style={[s.tab, side && s.sideTab]}
          >
            <View style={[s.mark, on && s.markOn]}>
              <Image source={tab.icon} style={s.icon} tintColor={color.ink} />
            </View>
            <Text style={[s.label, on && s.labelOn]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  bottom: {
    flexDirection: "row",
    backgroundColor: color.white,
    borderTopWidth: 1,
    borderColor: color.line,
    paddingTop: 6,
  },
  side: {
    width: 104,
    backgroundColor: color.white,
    borderRightWidth: 1,
    borderColor: color.line,
    paddingTop: 20,
    gap: 10,
  },
  tab: { flex: 1, alignItems: "center", gap: 2, minHeight: 50 },
  sideTab: { flex: 0, paddingVertical: 6 },
  mark: { paddingHorizontal: 16, paddingVertical: 4, borderRadius: 14 },
  markOn: { backgroundColor: color.yellow },
  icon: { width: 24, height: 24 },
  label: { fontSize: 13, lineHeight: 18, color: color.muted },
  labelOn: { color: color.ink, fontWeight: "700" },
});
