import React, { useEffect, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  setWorkerUrl,
  type GeoJSONSource,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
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
  const container = useRef<HTMLDivElement | null>(null),
    mapRef = useRef<MapLibreMap | null>(null);
  const latest = useRef(actual);
  latest.current = actual;
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false);
  const style = approvedStyleUrl(
    process.env.EXPO_PUBLIC_MAP_STYLE_URL,
    process.env.EXPO_PUBLIC_MAP_STYLE_APPROVED,
    props.connected,
  );
  const fit = () => {
    const bounds = markerBounds(latest.current);
    if (bounds)
      mapRef.current?.fitBounds(bounds, {
        padding: 25,
        duration: 0,
        maxZoom: 15,
      });
  };
  useEffect(() => {
    if (!container.current) return;
    setReady(false);
    setFailed(false);
    let map: MapLibreMap | undefined;
    let cancelled = false;
    try {
      setWorkerUrl(
        new URL("/maplibre/maplibre-gl-worker.mjs", window.location.href).href,
      );
      map = new MapLibreMap({
        container: container.current,
        style: style ?? localStyle,
        center: [props.target.lon, props.target.lat],
        zoom: 13,
        attributionControl: style ? {} : false,
        dragRotate: false,
        pitchWithRotate: false,
      });
      mapRef.current = map;
      map.on("load", () => {
        if (cancelled || !map) return;
        map.addSource("verified-trip-points", {
          type: "geojson",
          data: markerFeatures(latest.current),
        });
        map.addLayer({
          id: "verified-trip-markers",
          source: "verified-trip-points",
          type: "circle",
          paint: {
            "circle-radius": 9,
            "circle-color": ["get", "color"],
            "circle-stroke-width": 2,
            "circle-stroke-color": "#ffffff",
          },
        });
        fit();
        setReady(true);
      });
      map.on("error", () => {
        if (!cancelled) setFailed(true);
      });
    } catch {
      setFailed(true);
    }
    return () => {
      cancelled = true;
      if (mapRef.current === map) {
        map?.remove();
        mapRef.current = null;
      }
    };
  }, [style, props.target.lat, props.target.lon]);
  useEffect(() => {
    if (failed) {
      mapRef.current?.remove();
      mapRef.current = null;
      setReady(false);
    }
  }, [failed]);
  useEffect(() => {
    if (ready && !failed)
      (
        mapRef.current?.getSource("verified-trip-points") as
          | GeoJSONSource
          | undefined
      )?.setData(markerFeatures(displayed));
  }, [ready, failed, displayed]);
  const ids = actual.map((p) => p.key).join("|");
  useEffect(() => {
    if (ready) fit();
  }, [ready, ids]);
  return (
    <>
      <div
        ref={container}
        style={{
          height: failed ? 0 : 220,
          width: "100%",
          borderRadius: 12,
          overflow: "hidden",
          background: "#E7F0E8",
        }}
        aria-label="Verified GPS map, no calculated street path"
      />
      {failed ? (
        <PositionSchematic {...props} />
      ) : (
        <MapLegend markers={actual} basemap={!!style && ready} fit={fit} />
      )}
    </>
  );
}
