import { Stack } from "expo-router";
import { DemoSessionProvider } from "../src/demo/session";
export default function Layout() {
  return (
    <DemoSessionProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </DemoSessionProvider>
  );
}
