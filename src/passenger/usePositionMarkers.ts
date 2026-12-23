import { useEffect, useRef, useState } from "react";
import {
  canAnimateMarker,
  interpolateMarker,
  mapMarkers,
  type MarkerPoint,
  type PositionMapProps,
} from "./positionMap";

export function usePositionMarkers(props: PositionMapProps): {
  actual: MarkerPoint[];
  displayed: MarkerPoint[];
} {
  const actual = mapMarkers(props);
  const signature = JSON.stringify(actual);
  const previous = useRef<MarkerPoint[]>([]);
  const [animated, setAnimated] = useState<MarkerPoint[]>(actual);
  const now = props.now;
  useEffect(() => {
    const next: MarkerPoint[] = JSON.parse(signature);
    const old = new Map(previous.current.map((p) => [p.key, p]));
    previous.current = next;
    const moves = next.some((p) => canAnimateMarker(old.get(p.key), p, now));
    if (!moves) {
      setAnimated(next);
      return;
    }
    const start = Date.now();
    const render = () => {
      const fraction = Math.min(1, (Date.now() - start) / 400);
      setAnimated(
        next.map((p) => {
          const from = old.get(p.key);
          return from && canAnimateMarker(from, p, now)
            ? interpolateMarker(from, p, fraction)
            : p;
        }),
      );
      if (fraction === 1) clearInterval(timer);
    };
    // 20fps only for the short period between two real fixes; never extrapolate.
    const timer = setInterval(render, 50);
    render();
    return () => clearInterval(timer);
    // Timer ticks for freshness are represented in the derived marker signature.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  const byKey = new Map(animated.map((p) => [p.key, p]));
  // Consent withdrawal, stale/offline transitions and removed buses take effect
  // in the current render, not after the animation/effect completes.
  const displayed = actual.map((p) => {
    const a = byKey.get(p.key);
    if (!p.fresh || p.kind !== "bus" || !a?.fresh) return p;
    if (a.observedAt === p.observedAt) return a;
    // Keep the last displayed position until the new interpolation starts.
    if (
      canAnimateMarker(
        previous.current.find((old) => old.key === p.key),
        p,
        now,
      )
    )
      return { ...p, lat: a.lat, lon: a.lon };
    return p;
  });
  return { actual, displayed };
}
