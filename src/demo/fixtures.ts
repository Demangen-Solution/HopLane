import type { Stop, Route } from "../domain/routeEngine";
// Deliberately fictional routes near Karachi coordinates. Never use as real travel directions.
export const demoStops: Stop[] = [
  { id: "A", name: "Demo Origin Stop", lat: 24.86, lon: 67.05 },
  { id: "B", name: "Demo Transfer Stop", lat: 24.86, lon: 67.08 },
  { id: "C", name: "Demo Destination Stop", lat: 24.86, lon: 67.11 },
];
export const demoRoutes: Route[] = [
  {
    id: "demo-1",
    name: "Demo Bus A",
    direction: "east",
    stopIds: ["A", "B"],
    segmentMinutes: [10],
    farePkr: 50,
    waitMinutes: 5,
  },
  {
    id: "demo-2",
    name: "Demo Bus B",
    direction: "east",
    stopIds: ["B", "C"],
    segmentMinutes: [12],
    farePkr: 60,
    waitMinutes: 4,
  },
  {
    id: "demo-direct",
    name: "Demo Express",
    direction: "east",
    stopIds: ["A", "C"],
    segmentMinutes: [15],
    farePkr: 180,
    waitMinutes: 2,
  },
];
export const demoOrigin = { lat: 24.86, lon: 67.05 };
export const demoDestination = { lat: 24.86, lon: 67.11 };
