import React from "react";
import { View } from "react-native";
import { Text } from "../ui/text";
import {
  Map,
  Camera,
  GeoJSONSource,
  Layer,
} from "@maplibre/maplibre-react-native";
import { busFeature, centerOf, localStyle, routeFeature } from "./mapData";
import type { MapProps } from "./mapData";
export default function JourneyMap({ from, to, progress, online }: MapProps) {
  return (
    <View
      style={{
        borderRadius: 12,
        overflow: "hidden",
        backgroundColor: "#E7F0E8",
      }}
    >
      <Map
        mapStyle={localStyle}
        style={{ height: 200 }}
        androidView="texture"
        preferredFramesPerSecond={30}
        attribution={false}
      >
        <Camera initialViewState={{ center: centerOf(from, to), zoom: 12 }} />
        <GeoJSONSource id="demo-route" data={routeFeature(from, to)}>
          <Layer
            id="route-line"
            type="line"
            paint={{
              "line-color": "#006B51",
              "line-width": 5,
              "line-dasharray": [1.5, 1],
            }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="demo-bus" data={busFeature(from, to, progress)}>
          <Layer
            id="bus-marker"
            type="circle"
            paint={{
              "circle-radius": 11,
              "circle-color": "#FFC629",
              "circle-stroke-width": 3,
              "circle-stroke-color": "#15332D",
            }}
          />
        </GeoJSONSource>
      </Map>
      <Text style={{ fontSize: 12, padding: 8, color: "#15332D" }}>
        Route-only map · fictional geometry ·{" "}
        {online ? "simulated bus" : "last known marker"}
      </Text>
    </View>
  );
}
