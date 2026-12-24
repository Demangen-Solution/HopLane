import React from "react";
import { Image } from "react-native";
/** A strip of the reflective tape that decorates Karachi minibuses. */
export default function Tape() {
  return (
    <Image
      source={require("../../assets/brand/tape.png")}
      resizeMode="repeat"
      style={{ width: "100%", height: 16 }}
      accessible={false}
      aria-hidden
    />
  );
}
