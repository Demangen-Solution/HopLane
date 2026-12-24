import { rpcPayload, type Position, type Shift } from "./position.ts";

export type TrackingAuth = {
  /** Supabase project HTTPS URL, no path, no secrets in source. */
  url: string;
  publicKey: string;
  accessToken: string;
};
export class RpcError extends Error {
  readonly status: number;
  /** The server refused this one GPS sample; the shift itself is still valid. */
  readonly invalidPosition: boolean;
  /** This driver or this bus already has an open shift. */
  readonly alreadyOnShift: boolean;
  constructor(status: number, invalidPosition = false, alreadyOnShift = false) {
    super(`Tracking API request failed (${status})`);
    this.status = status;
    this.invalidPosition = invalidPosition;
    this.alreadyOnShift = alreadyOnShift;
  }
}
/** Only a lost authorization or shift ends tracking, not one rejected sample. */
export function endsShift(error: unknown) {
  return (
    error instanceof RpcError &&
    !error.invalidPosition &&
    [400, 401, 403, 404].includes(error.status)
  );
}
export async function trackingRpc<T>(
  auth: TrackingAuth,
  name:
    | "start_bus_shift"
    | "stop_bus_shift"
    | "publish_vehicle_position"
    | "get_driver_upcoming_stop",
  body: object,
  timeoutMs = 12000,
): Promise<T> {
  return request<T>(auth, `/rest/v1/rpc/${name}`, body, timeoutMs);
}
async function request<T>(
  auth: TrackingAuth,
  path: string,
  body?: object,
  timeoutMs = 12000,
): Promise<T> {
  const url = new URL(auth.url);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !auth.publicKey ||
    !auth.accessToken
  )
    throw new Error("Invalid tracking API configuration");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${url.origin}${path}`, {
      method: body ? "POST" : "GET",
      signal: controller.signal,
      headers: {
        apikey: auth.publicKey,
        Authorization: `Bearer ${auth.accessToken}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      // Match known messages only; never surface server text.
      const detail = await response.text().catch(() => "");
      throw new RpcError(
        response.status,
        response.status === 400 && detail.includes("invalid or stale position"),
        response.status === 400 && detail.includes("already on shift"),
      );
    }
    const content = await response.text();
    return (content ? JSON.parse(content) : null) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const publishPosition = (
  auth: TrackingAuth,
  shiftId: string,
  point: Position,
) =>
  trackingRpc<boolean>(
    auth,
    "publish_vehicle_position",
    rpcPayload(shiftId, point),
  );

export async function readShiftLease(
  auth: TrackingAuth,
  id: string,
  now = Date.now(),
): Promise<Shift> {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))
    throw new Error("Invalid shift ID");
  const rows = await request<
    { id: string; expires_at: string; ended_at: string | null }[]
  >(auth, `/rest/v1/shifts?id=eq.${id}&select=id,expires_at,ended_at`);
  const row = Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
  const expiresAt = row ? Date.parse(row.expires_at) : NaN;
  if (
    !row ||
    row.id !== id ||
    row.ended_at !== null ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= now
  )
    throw new Error("Active shift lease not confirmed");
  return { id, expiresAt };
}
