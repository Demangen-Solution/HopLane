import React, { createContext, useContext, useState } from "react";
import type { Plan } from "../domain/routeEngine";
export type Chosen = { destination: string; plan: Plan };
const Session = createContext<{
  chosen: Chosen | null;
  choose: (v: Chosen | null) => void;
} | null>(null);
export function DemoSessionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [chosen, choose] = useState<Chosen | null>(null);
  return (
    <Session.Provider value={{ chosen, choose }}>{children}</Session.Provider>
  );
}
export function useDemoSession() {
  const c = useContext(Session);
  if (!c) throw Error("Missing journey session");
  return c;
}
