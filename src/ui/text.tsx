import React, { createContext, useContext } from "react";
import {
  Text as NativeText,
  TextInput as NativeTextInput,
  StyleSheet,
} from "react-native";
import type { TextInputProps, TextProps, TextStyle } from "react-native";
import { color, font } from "./theme";
const Nested = createContext(false);
/** Custom fonts ship one weight per file, so the weight picks the family. */
function family(style: TextStyle): TextStyle {
  const weight = style.fontWeight === "bold" ? 700 : Number(style.fontWeight) || 400;
  const heavy = weight >= 600;
  return {
    fontFamily:
      heavy && (style.fontSize ?? 15) >= 20
        ? font.display
        : heavy
          ? font.bold
          : font.body,
    fontWeight: "normal",
  };
}
/** Drop-in replacement for React Native's Text, set in HopLane's typefaces. */
export function Text({ style, ...props }: TextProps) {
  const nested = useContext(Nested);
  const flat = StyleSheet.flatten(style) ?? {};
  const type =
    nested && flat.fontWeight === undefined && flat.fontSize === undefined
      ? null
      : family(flat);
  return (
    <Nested.Provider value>
      <NativeText
        {...props}
        style={[!nested && base.text, style, type]}
      />
    </Nested.Provider>
  );
}
export function TextInput({ style, ...props }: TextInputProps) {
  return (
    <NativeTextInput
      placeholderTextColor={color.muted}
      {...props}
      style={[style, base.input]}
    />
  );
}
const base = StyleSheet.create({
  text: { fontSize: 15, lineHeight: undefined, color: color.ink },
  input: { fontFamily: font.body, fontSize: 16 },
});
