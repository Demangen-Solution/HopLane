import { Text, View } from "react-native";
import { Link } from "expo-router";
import { useDemoSession } from "../src/demo/session";
export default function Trip() {
  const { chosen } = useDemoSession();
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: 20,
        gap: 16,
      }}
    >
      <Text>
        {chosen
          ? `Selected journey: ${chosen.destination}`
          : "No selected journey"}
      </Text>
      <Text>Guided stops will be implemented in the navigation PR.</Text>
      <Link href="/">Return to planner</Link>
    </View>
  );
}
