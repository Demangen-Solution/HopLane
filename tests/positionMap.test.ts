import { test } from "node:test";
import assert from "node:assert/strict";
import {
  approvedStyleUrl,
  mapMarkers,
  canAnimateMarker,
  interpolateMarker,
  markerBounds,
  markerFeatures,
} from "../src/passenger/positionMap.ts";
import type { PositionMapProps } from "../src/passenger/positionMap.ts";
const now = Date.parse("2026-01-01T12:00:00Z");
const prop: PositionMapProps = {
  target: { lat: 24.8, lon: 67 },
  fix: { lat: 24.81, lon: 67.02, accuracy: 12, observedAt: now - 1000 },
  vehicles: [
    {
      id: "a",
      label: "Verified bus A",
      position: {
        lat: 24.82,
        lon: 67.03,
        accuracy: 30,
        observedAt: new Date(now - 1000).toISOString(),
      },
    },
    {
      id: "b",
      label: "Verified bus B",
      position: {
        lat: 24.83,
        lon: 67.04,
        accuracy: 30,
        observedAt: new Date(now - 40000).toISOString(),
      },
    },
    { id: "c", label: "Unreported", position: null },
  ],
  connected: true,
  now,
};
test("map uses only reported target, consented fresh passenger and actual bus fixes; no synthetic route", () => {
  const points = mapMarkers(prop);
  assert.deepEqual(
    points.map((p) => [p.key, p.fresh]),
    [
      ["target", false],
      ["passenger", true],
      ["bus:a", true],
      ["bus:b", false],
    ],
  );
  assert.equal(points[3].color, "#777777");
  const features = markerFeatures(points);
  assert(features.features.every((f) => f.geometry.type === "Point"));
  assert.deepEqual(
    features.features.map((f) => f.geometry.coordinates),
    [
      [67, 24.8],
      [67.02, 24.81],
      [67.03, 24.82],
      [67.04, 24.83],
    ],
  );
  const offline = mapMarkers({ ...prop, connected: false, fix: null });
  assert(!offline.some((p) => p.kind === "passenger"));
  assert(
    offline
      .filter((p) => p.kind === "bus")
      .every((p) => !p.fresh && p.color === "#777777"),
  );
  assert(
    !mapMarkers({ ...prop, now: now + 20000 }).some(
      (p) => p.kind === "passenger",
    ),
  );
  assert.deepEqual(markerBounds(points), [67, 24.8, 67.04, 24.83]);
});
test("only fresh increasing actual bus samples animate; stale and offline snap to reported position", () => {
  const from = mapMarkers(prop)[2];
  const to = { ...from, lat: 24.84, lon: 67.05, observedAt: now };
  assert(canAnimateMarker(from, to, now));
  const half = interpolateMarker(from, to, 0.5);
  assert(Math.abs(half.lat - 24.83) < 1e-9);
  assert(Math.abs(half.lon - 67.04) < 1e-9);
  assert.deepEqual(interpolateMarker(from, to, 9), to);
  assert.deepEqual(interpolateMarker(from, { ...to, fresh: false }, 0.5), {
    ...to,
    fresh: false,
  });
  assert(!canAnimateMarker(from, { ...to, observedAt: from.observedAt }, now));
  assert(!canAnimateMarker({ ...from, observedAt: now - 31000 }, to, now));
});
test("provider style requires separate explicit approval, HTTPS, no embedded auth and online", () => {
  const url = "https://maps.example.org/style.json";
  assert.equal(approvedStyleUrl(undefined, "true", true), undefined);
  assert.equal(approvedStyleUrl(url, undefined, true), undefined);
  assert.equal(approvedStyleUrl(url, "false", true), undefined);
  assert.equal(approvedStyleUrl(url, "true", false), undefined);
  assert.equal(
    approvedStyleUrl("http://maps.example.org/style.json", "true", true),
    undefined,
  );
  assert.equal(
    approvedStyleUrl("https://a:b@maps.example.org/style.json", "true", true),
    undefined,
  );
  assert.equal(approvedStyleUrl(url + "?key=test", "true", true), undefined);
  assert.equal(approvedStyleUrl(url, "true", true), url);
});
