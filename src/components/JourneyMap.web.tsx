import React, { useEffect, useRef, useState } from "react";
import { Map as MapLibreMap, Marker, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { busFeature, centerOf, localStyle, routeFeature } from "./mapData";
import type { MapProps } from "./mapData";
export default function JourneyMap(p: MapProps) {
  const ref = useRef<HTMLDivElement | null>(null),
    mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false);
  const { from, to, progress, online } = p;
  useEffect(() => {
    if (!ref.current) return;
    setReady(false);
    setFailed(false);
    let map: MapLibreMap;
    try {
      setWorkerUrl(
        new URL("/maplibre/maplibre-gl-worker.mjs", window.location.href).href,
      );
      map = new MapLibreMap({
        container: ref.current,
        style: localStyle,
        center: centerOf(from, to),
        zoom: 12,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      });
      mapRef.current = map;
      map.on("load", () => {
        map.addSource("demo-route", {
          type: "geojson",
          data: routeFeature(from, to),
        });
        map.addLayer({
          id: "route-line",
          type: "line",
          source: "demo-route",
          paint: {
            "line-color": "#006B51",
            "line-width": 5,
            "line-dasharray": [1.5, 1],
          },
        });
        const el = document.createElement("div");
        el.textContent = "🚌";
        el.setAttribute("aria-label", "Simulated bus marker");
        Object.assign(el.style, {
          background: "#FFC629",
          border: "2px solid #15332D",
          borderRadius: "10px",
          padding: "5px",
          fontSize: "20px",
          lineHeight: "24px",
        });
        markerRef.current = new Marker({ element: el })
          .setLngLat([from.lon, from.lat])
          .addTo(map);
        setReady(true);
      });
      map.on("error", () => setFailed(true));
    } catch {
      setFailed(true);
      return;
    }
    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [from.lat, from.lon, to.lat, to.lon]);
  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const marker = markerRef.current;
    if (!marker) return;
    const coords = busFeature(from, to, progress).geometry.coordinates as [
      number,
      number,
    ];
    const old = marker.getLngLat();
    if (!online) {
      marker.setLngLat(coords);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const move = (now: number) => {
      const t = Math.min(1, (now - start) / 450);
      marker.setLngLat([
        old.lng + (coords[0] - old.lng) * t,
        old.lat + (coords[1] - old.lat) * t,
      ]);
      if (t < 1) frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [ready, from.lat, from.lon, to.lat, to.lon, progress, online]);
  return (
    <div
      style={{ borderRadius: 12, overflow: "hidden", background: "#E7F0E8", fontFamily: "HopLaneBody, system-ui, sans-serif" }}
    >
      <div
        ref={ref}
        style={{ height: 200, width: "100%" }}
        aria-label="Demo route map with simulated bus marker"
      />
      {failed && (
        <div style={{ padding: 12 }}>
          Map renderer unavailable — use the journey step list.
        </div>
      )}
      <div style={{ padding: 8, fontSize: 14, color: "#15332D" }}>
        Route-only map · fictional geometry ·{" "}
        {online ? "simulated bus" : "last known marker"} · no live basemap
      </div>
    </div>
  );
}
