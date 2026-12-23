import type { Coord } from "../domain/routeEngine";
import type { Feature, LineString, Point } from "geojson";
export type MapProps = {
  from: Coord;
  to: Coord;
  progress: number;
  online: boolean;
};
export const centerOf = (from: Coord, to: Coord): [number, number] => [
  (from.lon + to.lon) / 2,
  (from.lat + to.lat) / 2,
];
export const routeFeature = (from: Coord, to: Coord): Feature<LineString> => ({
  type: "Feature",
  properties: {},
  geometry: {
    type: "LineString",
    coordinates: [
      [from.lon, from.lat],
      [to.lon, to.lat],
    ],
  },
});
export const busFeature = (
  from: Coord,
  to: Coord,
  progress: number,
): Feature<Point> => {
  const p = Math.max(0, Math.min(1, progress));
  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "Point",
      coordinates: [
        from.lon + (to.lon - from.lon) * p,
        from.lat + (to.lat - from.lat) * p,
      ],
    },
  };
};
export const localStyle = {
  version: 8 as const,
  sources: {},
  layers: [
    {
      id: "background",
      type: "background" as const,
      paint: { "background-color": "#E7F0E8" },
    },
  ],
};
