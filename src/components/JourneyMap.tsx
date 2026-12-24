import { View } from "react-native";
import { Text } from "../ui/text";
import type { MapProps } from "./mapData";
export default function JourneyMap({ progress, online }: MapProps) {
  return (
    <View
      style={{
        height: 130,
        backgroundColor: "#E7F0E8",
        borderRadius: 12,
        justifyContent: "center",
        padding: 14,
        gap: 12,
      }}
    >
      <Text>Route-only schematic · {online ? "simulated" : "last known"}</Text>
      <View style={{ height: 12, backgroundColor: "#8EBDAB", borderRadius: 6 }}>
        <View
          style={{
            position: "absolute",
            left: `${Math.min(95, progress * 95)}%`,
            top: -10,
          }}
        >
          <Text>🚌</Text>
        </View>
      </View>
    </View>
  );
}
