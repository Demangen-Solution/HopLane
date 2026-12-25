import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Tape from "./Tape";
import { color } from "./theme";
/** Every app screen: a yellow plate holding the title, then the content. */
export default function Page({
  header,
  children,
  wide = false,
  scrollRef,
}: {
  header: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
  scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>>;
}) {
  const insets = useSafeAreaInsets();
  const width = { maxWidth: wide ? 1080 : 720 };
  return (
    <ScrollView
      ref={scrollRef}
      style={s.screen}
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[s.plate, { paddingTop: insets.top + 14 }]}>
        <View style={[s.column, s.head, width]}>{header}</View>
      </View>
      <Tape />
      <View style={[s.column, s.body, width]}>{children}</View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.sheet },
  content: { flexGrow: 1 },
  plate: { backgroundColor: color.yellow, paddingBottom: 18 },
  column: { width: "100%", alignSelf: "center", paddingHorizontal: 20 },
  head: { gap: 6 },
  body: { gap: 16, paddingTop: 20, paddingBottom: 48 },
});
