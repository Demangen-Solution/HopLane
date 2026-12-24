import { trackingOwnerMatches } from "./position.ts";
import { RpcError, type TrackingAuth } from "./rpc.ts";

type SessionResult = {
  data: { session: { access_token: string; user: { id: string } } | null };
  error: unknown;
};
/** The part of the app's one Supabase auth client that tracking needs. Sharing
 * it keeps a single owner of the rotating refresh token. */
export type SessionSource = {
  getSession(): Promise<SessionResult>;
  refreshSession(): Promise<SessionResult>;
};
type Renewal =
  | { status: "current"; auth: TrackingAuth }
  | { status: "retry" }
  | { status: "lost" };

const temporary = (error: unknown) => {
  const e = error as { name?: unknown; status?: unknown } | null;
  return (
    e?.name === "AuthRetryableFetchError" ||
    (typeof e?.status === "number" &&
      (e.status === 0 || e.status === 429 || e.status >= 500))
  );
};
export async function renewTrackingAuth(
  auth: TrackingAuth,
  ownerId: string | undefined,
  source: SessionSource,
  force: boolean,
  timeoutMs = 10_000,
): Promise<Renewal> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      // getSession renews by itself when the saved token is about to expire.
      force ? source.refreshSession() : source.getSession(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
    if (!result) return { status: "retry" };
    if (result.error)
      return temporary(result.error) ? { status: "retry" } : { status: "lost" };
    const session = result.data.session;
    if (!session || !trackingOwnerMatches(ownerId, session.user.id))
      return { status: "lost" };
    return {
      status: "current",
      auth: { ...auth, accessToken: session.access_token },
    };
  } catch {
    return { status: "retry" };
  } finally {
    clearTimeout(timer);
  }
}
/** Send one position with a valid token while the app is in the background.
 * Only a refused renewal reports lost authorization; a network problem does not. */
export async function withRenewedAuth<T>(
  auth: TrackingAuth,
  ownerId: string | undefined,
  source: SessionSource | null,
  send: (auth: TrackingAuth) => Promise<T>,
): Promise<{ auth: TrackingAuth; result: T }> {
  if (!source) return { auth, result: await send(auth) };
  const first = await renewTrackingAuth(auth, ownerId, source, false);
  const current = first.status === "current" ? first.auth : auth;
  try {
    return { auth: current, result: await send(current) };
  } catch (error) {
    if (!(error instanceof RpcError) || error.status !== 401) throw error;
    const renewed = await renewTrackingAuth(current, ownerId, source, true);
    if (renewed.status === "lost") throw error;
    if (renewed.status === "retry")
      throw new Error("Sign-in renewal is waiting for a connection");
    return { auth: renewed.auth, result: await send(renewed.auth) };
  }
}
