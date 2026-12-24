/** One source for HopLane's colours. The yellow, red and blue come from the
 *  reflective "chamak patti" tape on Karachi minibuses. */
export const color = {
  ink: "#15332D",
  green: "#006B51",
  greenDeep: "#004A39",
  greenTint: "#DDF0E8",
  yellow: "#FFC629",
  yellowTint: "#FFF1C8",
  red: "#D62839",
  blue: "#1B6FB5",
  sheet: "#EEF4F2",
  white: "#FFFFFF",
  muted: "#4A635B",
  line: "#CFDDD7",
  danger: "#A32020",
} as const;
export const font = {
  display: "HopLaneDisplay",
  body: "HopLaneBody",
  bold: "HopLaneBold",
} as const;
export const fontFiles = {
  [font.display]: require("../../assets/fonts/Baloo-ExtraBold.ttf"),
  [font.body]: require("../../assets/fonts/Mukta-Regular.ttf"),
  [font.bold]: require("../../assets/fonts/Mukta-Bold.ttf"),
};
