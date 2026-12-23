import React, { useRef, useState, useEffect } from "react";
import { View } from "react-native";
import {
  Map,
  Camera,
  GeoJSONSource,
  Layer,
  type CameraRef,
} from "@maplibre/maplibre-react-native";
import { localStyle } from "../components/mapData";
import {
  approvedStyleUrl,
  markerBounds,
  markerFeatures,
  type PositionMapProps,
} from "./positionMap";
import { usePositionMarkers } from "./usePositionMarkers";
import PositionSchematic from "./PositionSchematic";
import MapLegend from "./MapLegend";
export default function PositionOverview(props: PositionMapProps) {
  const { actual, displayed } = usePositionMarkers(props);
  const camera = useRef<CameraRef | null>(null);
  const [failed, setFailed] = useState(false),
    [ready, setReady] = useState(false);
  const style = approvedStyleUrl(
    process.env.EXPO_PUBLIC_MAP_STYLE_URL,
    process.env.EXPO_PUBLIC_MAP_STYLE_APPROVED,
    props.connected,
  );
  const fit = () => {
    const bounds = markerBounds(actual);
    if (bounds)
      camera.current?.fitBounds(bounds, {
        duration: 0,
        padding: { top: 25, bottom: 25, left: 25, right: 25 },
      });
  };
  const ids = actual.map((p) => p.key).join("|");
  useEffect(() => {
    if (ready) fit();
  }, [ids, ready]);
  useEffect(() => {
    setFailed(false);
    setReady(false);
  }, [style]);
  if (failed) return <PositionSchematic {...props} />;
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          borderRadius: 12,
          overflow: "hidden",
          backgroundColor: "#E7F0E8",
        }}
      >
        <Map
          key={style ?? "local"}
          mapStyle={style ?? localStyle}
          style={{ height: 220 }}
          androidView="texture"
          preferredFramesPerSecond={30}
          attribution={!!style}
          onDidFinishLoadingMap={() => setReady(true)}
          onDidFailLoadingMap={() => setFailed(true)}
        >
          <Camera
            ref={camera}
            initialViewState={{
              center: [props.target.lon, props.target.lat],
              zoom: 13,
            }}
          />
          <GeoJSONSource
            id="verified-trip-points"
            data={markerFeatures(displayed)}
          >
            <Layer
              id="verified-trip-markers"
              type="circle"
              paint={{
                "circle-radius": 9,
                "circle-color": ["get", "color"],
                "circle-stroke-width": 2,
                "circle-stroke-color": "#ffffff",
              }}
            />
          </GeoJSONSource>
        </Map>
      </View>
      <MapLegend markers={actual} basemap={!!style && ready} fit={fit} />
    </View>
  );
}
