// Local stand-in for Supabase Auth + PostgREST, used only by browser checks.
// It runs the real SQL migrations in PGlite, so permissions, RLS and RPC rules
// are the project's own. Every account, stop, route and token is synthetic and
// no request leaves this machine.
import { createRequire } from "node:module";
import { readdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const requireDb = createRequire(
  new URL("../../supabase/tests/package.json", import.meta.url),
);
const { PGlite } = requireDb("@electric-sql/pglite");
const { postgis } = requireDb("@electric-sql/pglite-postgis");
export const BACKEND = "https://backend.hoplane.invalid";
export const PASSWORD = "synthetic-pass-1";
/** The code every synthetic email carries. */
export const CODE = "482913";
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const reply = (status, body) => ({
  status,
  headers: { ...cors, "content-type": "application/json" },
  body: body === undefined ? "" : JSON.stringify(body),
});
const SETUP = `create schema auth;create schema extensions;create role anon;create role authenticated;
create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth,extensions to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
create publication supabase_realtime;
alter default privileges in schema public grant execute on functions to anon,authenticated;`;

export async function createBackend() {
  const db = new PGlite({ extensions: { postgis } });
  await db.waitReady;
  await db.exec(SETUP);
  const dir = new URL("../../supabase/migrations/", import.meta.url);
  const files = (await readdir(dir))
    .filter((f) => /^\d{3}_.+\.sql$/.test(f))
    .sort();
  for (const file of files)
    await db.exec(await readFile(new URL(file, dir), "utf8"));
  const users = new Map();
  const calls = [];
  const emails = [];
  /** RPC name -> "error" | "abort": simulates an outage of one call. */
  const outage = new Map();
  async function addUser(email, name, role = "passenger") {
    const user = { id: randomUUID(), email, password: PASSWORD, confirmed: true };
    await db.query("insert into auth.users values($1,$2)", [
      user.id,
      { display_name: name },
    ]);
    if (role !== "passenger")
      await db.query("update public.profiles set role=$2 where id=$1", [
        user.id,
        role,
      ]);
    users.set(email, user);
    return user;
  }
  const publicUser = (u) => ({
    id: u.id,
    aud: "authenticated",
    role: "authenticated",
    email: u.email,
    app_metadata: {},
    user_metadata: {},
    created_at: new Date().toISOString(),
  });
  const session = (u) => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const claims = { sub: u.id, role: "authenticated", exp };
    return {
      access_token: `${b64({ alg: "none" })}.${b64(claims)}.x`,
      token_type: "bearer",
      expires_in: 3600,
      expires_at: exp,
      refresh_token: randomUUID(),
      user: publicUser(u),
    };
  };
  const subject = (headers) => {
    try {
      const token = (headers.authorization ?? "").split(".")[1];
      return JSON.parse(Buffer.from(token, "base64url")).sub ?? null;
    } catch {
      return null;
    }
  };
  /** Runs SQL as the caller: same role and JWT subject PostgREST would set. */
  const as = (uid, sql, args = []) =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
        uid ?? "",
      ]);
      await tx.exec(`set local role ${uid ? "authenticated" : "anon"}`);
      return (await tx.query(sql, args)).rows;
    });
  async function table(url, uid) {
    const eq = (key) => url.searchParams.get(key)?.replace(/^eq\./, "");
    switch (url.pathname.split("/").at(-1)) {
      case "profiles":
        return as(
          uid,
          "select id,display_name,role from public.profiles where id=$1",
          [eq("id")],
        );
      case "trips":
        return as(
          uid,
          "select id from public.trips where passenger_id=$1 and status='active' order by created_at desc limit 1",
          [eq("passenger_id")],
        );
      case "driver_assignments":
        return as(
          uid,
          "select a.vehicle_id,jsonb_build_object('id',v.id,'label',v.label,'route_id',v.route_id) vehicles from public.driver_assignments a join public.vehicles v on v.id=a.vehicle_id where a.driver_id=$1 and a.active",
          [eq("driver_id")],
        );
      case "route_stops":
        return as(
          uid,
          "select rs.stop_id,rs.sequence,jsonb_build_object('name',s.name) stops from public.route_stops rs join public.stops s on s.id=rs.stop_id where rs.route_id=$1 order by rs.sequence limit 120",
          [eq("route_id")],
        );
      default:
        throw Error("Unhandled table " + url.pathname);
    }
  }
  function auth(path, data, headers) {
    if (path === "logout") return reply(204);
    // Like the hosted service, these don't say whether the address has an account.
    if (path === "recover" || path === "resend") {
      emails.push({ kind: path, to: data.email });
      return reply(200, {});
    }
    if (path === "verify") {
      const user = users.get(data.email);
      if (!user || data.token !== CODE || !["email", "recovery"].includes(data.type))
        return reply(403, { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" });
      user.confirmed = true;
      return reply(200, session(user));
    }
    if (path === "user") {
      const user = [...users.values()].find((u) => u.id === subject(headers));
      if (!user) return reply(401, { error_code: "no_authorization", msg: "Sign in required" });
      if (data.password === user.password) return reply(422, { error_code: "same_password", msg: "Same password" });
      if (/^password/.test(data.password)) return reply(422, { error_code: "weak_password", msg: "Weak password", weak_password: { reasons: ["pwned"] } });
      user.password = data.password;
      return reply(200, publicUser(user));
    }
    if (path === "token") {
      const user = users.get(data.email);
      const known = user && user.password === data.password;
      if (known && !user.confirmed) return reply(400, { error_code: "email_not_confirmed", msg: "Email not confirmed" });
      return known
        ? reply(200, session(user))
        : reply(400, {
            error_code: "invalid_credentials",
            message: "Invalid login credentials",
          });
    }
    return null;
  }
  async function handle({ method, url: raw, headers, body }) {
    const url = new URL(raw);
    if (method === "OPTIONS") return { status: 204, headers: cors, body: "" };
    const data = body ? JSON.parse(body) : {};
    if (url.pathname === "/auth/v1/signup") {
      if (users.has(data.email))
        return reply(422, {
          code: "user_already_exists",
          message: "User already registered",
        });
      const user = await addUser(data.email, data.data?.display_name ?? "User");
      // Hosted projects normally require email confirmation before sign-in.
      Object.assign(user, { password: data.password, confirmed: false });
      return reply(200, publicUser(user));
    }
    if (url.pathname.startsWith("/auth/v1/"))
      return auth(url.pathname.slice(9), data, headers) ?? reply(404, {});
    const uid = subject(headers);
    const name = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/)?.[1];
    calls.push({ name: name ?? url.pathname, args: data });
    const down = outage.get(name ?? url.pathname);
    if (down === "abort") return null;
    if (down === "error") return reply(503, { message: "synthetic outage" });
    try {
      if (name) {
        const keys = Object.keys(data);
        if (!keys.every((k) => /^p_[a-z_]+$/.test(k)))
          throw Error("Unexpected argument");
        const named = keys.map((k, i) => `${k}=>$${i + 1}`).join(",");
        const rows = await as(
          uid,
          `select to_jsonb(q.r) r from (select public.${name}(${named}) r) q`,
          keys.map((k) => data[k]),
        );
        return reply(200, rows[0]?.r === "" ? null : (rows[0]?.r ?? null));
      }
      const rows = await table(url, uid);
      if (!(headers.accept ?? "").includes("vnd.pgrst.object"))
        return reply(200, rows);
      return rows.length
        ? reply(200, rows[0])
        : reply(406, { code: "PGRST116", message: "no rows", details: "0 rows" });
    } catch (error) {
      return reply(error.code === "42501" ? 403 : 400, {
        code: error.code ?? "P0001",
        message: error.message,
      });
    }
  }
  return {
    db,
    users,
    calls,
    emails,
    outage,
    handle,
    as,
    addUser,
    /** Routes one browser context here and records any other network request. */
    async attach(context) {
      await context.route(BACKEND + "/**", async (route) => {
        const request = route.request();
        const result = await handle({
          method: request.method(),
          url: request.url(),
          headers: request.headers(),
          body: request.postData(),
        });
        await (result ? route.fulfill(result) : route.abort()).catch(() => {});
      });
      const external = [];
      context.on("request", (request) => {
        const { protocol, hostname, href } = new URL(request.url());
        if (
          /^https?:$/.test(protocol) &&
          hostname !== "127.0.0.1" &&
          !href.startsWith(BACKEND)
        )
          external.push(href);
      });
      return external;
    },
    close: () => db.close(),
  };
}
