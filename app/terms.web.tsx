import React from "react";
import Legal from "../src/landing/Legal";
import { terms } from "../src/legal/content";
export default function Terms() {
  return <Legal page={terms} path="/terms" />;
}
