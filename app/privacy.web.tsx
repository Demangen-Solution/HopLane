import React from "react";
import Legal from "../src/landing/Legal";
import { privacy } from "../src/legal/content";
export default function Privacy() {
  return <Legal page={privacy} path="/privacy" />;
}
