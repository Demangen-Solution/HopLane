// Browser checks for every signed-in role against the local mock backend
// (real SQL migrations, synthetic data). Build the export first with:
//   EXPO_PUBLIC_SUPABASE_URL=https://backend.hoplane.invalid \
//   EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_test \
//   EXPO_PUBLIC_FAMILY_SHARE_WEB_URL=https://family.hoplane.invalid \
//   npx expo export --platform web --output-dir dist-roles
// This proves browser and SQL behaviour together. It is not a hosted Supabase,
// real GPS or Android check.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { launchBrowser } from "./runtime.mjs";
import { createBackend, CODE, PASSWORD } from "./mock-backend.mjs";
const root = path.resolve(process.argv[2] ?? "./dist-roles");
const shots = process.env.HOPLANE_QA_SCREENSHOT_DIR;
const types = { ".js": "application/javascript", ".mjs": "application/javascript", ".html": "text/html", ".css": "text/css", ".png": "image/png", ".ico": "image/x-icon" };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const file = path.resolve(root, url.pathname.includes(".") ? "." + url.pathname : "index.html");
    if (!file.startsWith(root + path.sep)) throw Error("invalid static path");
    res.setHeader("Content-Type", types[path.extname(file)] ?? "application/octet-stream");
    res.end(await readFile(file));
  } catch {
    res.statusCode = 404;
    res.end("Not found");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const backend = await createBackend();
const browser = await launchBrowser();
const failures = [];
let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log("PASS " + name);
  } catch (error) {
    failures.push(name);
    console.log("FAIL " + name + "\n     " + String(error.message).split("\n").slice(0, 3).join(" | ").slice(0, 400));
  }
}
const A = { latitude: 24.86, longitude: 67.1, accuracy: 8 };
const C = { latitude: 24.88, longitude: 67.12, accuracy: 8 };
/** One isolated browser: each has its own session. */
async function open(width, { clockOffset = 0 } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, permissions: ["geolocation"], geolocation: A, serviceWorkers: "block" });
  context.setDefaultTimeout(7000);
  const external = await backend.attach(context);
  const page = await context.newPage();
  if (clockOffset)
    await page.addInitScript((offset) => {
      const real = Date.now.bind(Date);
      const RealDate = Date;
      globalThis.Date = class extends RealDate {
        constructor(...args) {
          super(...(args.length ? args : [real() + offset]));
        }
        static now() {
          return real() + offset;
        }
      };
      // Browsers stamp GPS fixes with the same device clock.
      const stamp = Object.getOwnPropertyDescriptor(GeolocationPosition.prototype, "timestamp").get;
      Object.defineProperty(GeolocationPosition.prototype, "timestamp", { configurable: true, get() { return stamp.call(this) + offset; } });
    }, clockOffset);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name, exact = true) => page.getByRole("button", { name, exact });
  const text = (value) => page.getByText(value).filter({ visible: true }).first();
  const field = (label) => page.getByLabel(label, { exact: true }).filter({ visible: true });
  const ui = {
    context, page, errors, external, button, text, field,
    see: (value) => text(value).waitFor(),
    gone: (value) => text(value).waitFor({ state: "hidden" }),
    async login(email, password = PASSWORD) {
      await page.goto(base + "/account");
      await field("Email").fill(email);
      await field("Password").fill(password);
      await button("Sign in").click();
    },
    async home() {
      await page.getByText("‹ HopLane home").filter({ visible: true }).click();
      await page.getByRole("heading", { name: "HopLane" }).waitFor();
    },
    /** What a browser does when the person visits another tab and returns. */
    async switchTabAndBack() {
      for (const state of ["hidden", "visible"]) {
        await page.evaluate((value) => {
          Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
          Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
          document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
        }, state);
        await page.waitForTimeout(150);
      }
    },
    async overflow() {
      return page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    },
    async shot(name) {
      if (shots) await page.screenshot({ path: path.join(shots, name + ".png"), fullPage: true });
    },
  };
  return ui;
}
/** A small GPS drift every second, as a real receiver reports. */
function driftGps(context, point) {
  let i = 0;
  const send = () => void context.setGeolocation({ ...point, latitude: point.latitude + (i++ % 2) * 0.00002 }).catch(() => {});
  send();
  const timer = setInterval(send, 1000);
  return () => clearInterval(timer);
}
const past = () => new Date(Date.now() - 60_000).toISOString();
const later = (hours) => new Date(Date.now() + hours * 3600_000).toISOString();
const source = "https://example.test/evidence";

try {
  const admin = await backend.addUser("admin@example.test", "Test Admin", "admin");
  const driver = await backend.addUser("driver@example.test", "Test Driver");
  const rider = await backend.addUser("rider@example.test", "Test Rider");
  await backend.addUser("skew@example.test", "Skewed Rider");
  const ids = {};

  // ---------- Accounts ----------
  const guest = await open(390);
  await check("account: empty and malformed input is refused before any request", async () => {
    await guest.page.goto(base + "/account");
    await guest.button("Sign in").click();
    await guest.see(/valid email/i);
    await guest.field("Email").fill("nope");
    await guest.field("Password").fill("short");
    await guest.button("Sign in").click();
    await guest.see(/valid email|8 characters/i);
  });
  await check("account: wrong password shows an error and stays signed out", async () => {
    await guest.login("rider@example.test", "wrong-password");
    await guest.see("Could not sign in. Check your email and password.");
  });
  await check("account: sign-up needs a name, then asks for the emailed code", async () => {
    await guest.page.getByText("New here? Create account").click();
    await guest.field("Email").fill("new@example.test");
    await guest.field("Password").fill(PASSWORD);
    await guest.button("Create account").click();
    await guest.see(/name/i);
    await guest.field("Display name").fill("New Person");
    await guest.button("Create account").click();
    await guest.see("We emailed you a code. If none comes, you may already have an account: sign in or reset your password.");
  });
  await check("account: unconfirmed account cannot sign in", async () => {
    await guest.login("new@example.test");
    await guest.see(/Confirm your email first/);
    await guest.shot("confirm-email-390");
  });
  await check("account: a forgotten password is replaced with an emailed code", async () => {
    const p = guest.page;
    await p.goto(base + "/plan");
    await guest.button("Forgot your password?").click();
    await guest.button("Email me a code").click();
    await guest.see("Enter a valid email address.");
    await guest.field("Email").fill("skew@example.test");
    await guest.button("Email me a code").click();
    await guest.see(/If this email has an account/);
    await guest.field("New password").fill("password1");
    await guest.field("Code from the email").fill("12");
    await guest.button("Change password").click();
    await guest.see(/at least 6 digits/);
    await guest.field("Code from the email").fill("000000");
    await guest.button("Change password").click();
    await guest.see(/wrong or too old/);
    await guest.field("Code from the email").fill(CODE);
    await guest.button("Change password").click();
    await guest.see(/too easy to guess/);
    await guest.shot("reset-password-390");
    await guest.field("New password").fill("a-better-secret");
    await guest.button("Change password").click();
    await guest.see("Where are you going?");
    await guest.page.goto(base + "/account");
    await guest.button("Sign out").click();
    await guest.login("skew@example.test");
    await guest.see("Could not sign in. Check your email and password.");
    // Later checks sign in with the shared synthetic password.
    backend.users.get("skew@example.test").password = PASSWORD;
  });
  await check("account: an unknown address gets the same answer", async () => {
    await guest.button("Forgot your password?").click();
    await guest.field("Email").fill("nobody@example.test");
    await guest.button("Email me a code").click();
    await guest.see(/If this email has an account/);
  });
  await check("account: the emailed code confirms a new account and opens it", async () => {
    await guest.login("new@example.test");
    await guest.button("Send a new code").click();
    await guest.see(/a new code is on its way/);
    assert.deepEqual(backend.emails.at(-1), { kind: "resend", to: "new@example.test" });
    await guest.field("Code from the email").fill(CODE);
    await guest.button("Confirm email").click();
    await guest.see("Verified account role: passenger");
    await guest.button("Sign out").click();
    await guest.see("Signed out.");
  });
  await check("privacy and terms open signed out, at phone and desktop width", async () => {
    for (const width of [380, 1366]) for (const [path, title] of [["/privacy", "Privacy policy"], ["/terms", "Terms of use"]]) {
      await guest.page.setViewportSize({ width, height: 900 });
      await guest.page.goto(base + path);
      await guest.page.getByRole("heading", { name: title }).waitFor();
      assert(!(await guest.overflow()));
      await guest.shot(`${path.slice(1)}-${width}`);
    }
    await guest.page.setViewportSize({ width: 390, height: 900 });
  });
  await check("signed out: planner, driver, admin and trip screens stay closed", async () => {
    for (const path of ["/", "/plan", "/trip", "/shared-transport", "/passenger-planner", "/verified-driver", "/driver", "/admin", `/active-trip?tripId=${rider.id}`]) {
      await guest.page.goto(base + path);
      if (path === "/") await guest.see("Find my bus");
      else await guest.see("Sign in to use HopLane");
    }
  });
  await check("signed out: unknown address shows a not-found screen, not a crash", async () => {
    await guest.page.goto(base + "/no-such-page");
    await guest.see("Page not found");
  });

  // ---------- Admin ----------
  const boss = await open(1280);
  const op = async (title, values, expected = /Saved successfully/) => {
    await boss.page.getByText(title, { exact: true }).first().click();
    for (const [label, value] of Object.entries(values)) await boss.field(label).fill(value);
    await boss.button("Review operation").click();
    await boss.button("Confirm operation").click();
    await boss.see(expected);
    const notice = await boss.text(expected).textContent();
    return notice.match(/[0-9a-f]{8}-[0-9a-f-]{27}/)?.[0];
  };
  const real = { "HTTPS source URL (required for real data)": source, "Verified date/time (ISO 8601)": past() };
  await check("admin: sign in, verified role shown, operations open", async () => {
    await boss.login("admin@example.test");
    await boss.see("Verified account role: admin");
    await boss.home();
    await boss.button("Admin operations").click();
    await boss.see("Transit administration");
  });
  await check("admin: invalid input is refused with a reason", async () => {
    await op("Create draft route", {}, /name is required/);
    await op("Create draft route", { "Route name": "X", Direction: "E", "Is demo data? yes / no": "maybe" }, /demo must be yes or no/);
    await op("Create stop", { "Stop name": "X", Latitude: "95", Longitude: "67" }, /lat has an invalid value/);
    await op("Publish route", { "Draft route ID": "123" }, /route must be a UUID/);
  });
  await check("admin: creates route, stops, fare, publishes, schedules", async () => {
    ids.route = await op("Create draft route", { "Route name": "Synthetic Line 1", Direction: "East", ...real, "Is demo data? yes / no": "no" });
    ids.stops = [];
    for (const [name, lat, lon] of [["Alpha Stop", "24.86", "67.10"], ["Beta Stop", "24.87", "67.11"], ["Gamma Stop", "24.88", "67.12"]])
      ids.stops.push(await op("Create stop", { "Stop name": name, Latitude: lat, Longitude: lon, "HTTPS source URL (optional for demo)": source, "Verified date/time (ISO 8601)": past() }));
    for (const [i, stop] of ids.stops.entries())
      await op("Add stop to draft route", { "Draft route ID": ids.route, "Stop ID": stop, "Minutes from previous stop (0 for first)": i ? "6" : "0" });
    await op("Set draft fare", { "Draft route ID": ids.route, "Fare in PKR": "50", "HTTPS evidence URL": source, "Verified date/time (ISO 8601)": past(), "Estimated fare? yes / no": "yes" });
    await op("Publish route", { "Draft route ID": ids.route });
    await op("Set verified operating schedule", { "Route UUID": ids.route, "Start time in Karachi (HH:MM)": "00:00", "End time in Karachi (HH:MM)": "23:59", "Days: 0 Sunday through 6 Saturday, comma-separated": "0,1,2,3,4,5,6", "Estimated wait minutes (0–120)": "5", "HTTPS evidence URL": source, "Verification timestamp (ISO 8601)": past(), "Source expiry timestamp (ISO 8601; ≤31 days)": later(24) });
  });
  await check("admin: registers a bus and assigns a driver", async () => {
    await op("Register verified bus", { "Published route ID": ids.route, "Bus identifier": "TEST-1", "Vehicle independently verified? yes / no": "no" }, /verif|invalid|required/i);
    ids.bus = await op("Register verified bus", { "Published route ID": ids.route, "Bus identifier": "TEST-1", "Vehicle independently verified? yes / no": "yes" });
    await op("Assign verified driver", { "Driver account UUID": driver.id, "Verified vehicle UUID": ids.bus, "Driver identity independently verified? yes / no": "no" }, /Verify driver identity/);
    await op("Assign verified driver", { "Driver account UUID": driver.id, "Verified vehicle UUID": ids.bus, "Driver identity independently verified? yes / no": "yes" });
  });
  await check("admin: publishes shared transport guidance", async () => {
    const legs = JSON.stringify([{ kind: "ride", mode: "chingchi", from: "Alpha Stop", to: "Beta Stop", stops: [], farePkr: 30, minutes: 8, sourceUrl: source }]);
    ids.shared = await op("Publish verified shared transport guidance", { "Exact origin": "Alpha Stop", "Exact destination": "Beta Stop", "HTTPS evidence source": source, "Expiry timestamp (ISO 8601; max 90 days)": later(48), "Verified ordered legs JSON": legs });
    assert(ids.shared);
  });
  await check("admin: unpublishing an unknown guidance ID is not reported as saved", async () => {
    await op("Unpublish shared transport guidance", { "Guidance UUID": "00000000-0000-4000-8000-000000000099" }, /unknown guidance/i);
  });
  await check("admin: half-typed form survives switching to another tab and back", async () => {
    await boss.page.getByText("Create stop", { exact: true }).first().click();
    await boss.field("Stop name").fill("Typed before copying the source URL");
    await boss.switchTabAndBack();
    await boss.page.waitForTimeout(700);
    assert.equal(await boss.field("Stop name").inputValue(), "Typed before copying the source URL");
  });
  await boss.shot("admin-desktop");
  await boss.page.setViewportSize({ width: 360, height: 800 });
  await check("admin: no sideways overflow on a 360px phone", async () => assert(!(await boss.overflow())));
  await boss.shot("admin-mobile");

  // ---------- Driver ----------
  const wheel = await open(390);
  await check("driver: assigned bus is shown and web tracking fails closed", async () => {
    await wheel.login("driver@example.test");
    await wheel.see("Verified account role: driver");
    await wheel.home();
    await wheel.button("Verified driver panel").click();
    await wheel.see(/TEST-1/);
    await wheel.see("Tracking needs the HopLane Android app. This page can't track a bus.");
    await wheel.button("Stop tracking").click();
    await wheel.see("Tracking is not running.");
    const consent = wheel.page.getByRole("checkbox");
    assert.equal(await consent.getAttribute("aria-checked"), "false");
    await consent.press("Space");
    assert.equal(await consent.getAttribute("aria-checked"), "true");
    await consent.press("Enter");
    assert.equal(await consent.getAttribute("aria-checked"), "false");
    await consent.click();
    await wheel.button("Start tracking").click();
    await wheel.see("Background tracking requires the installed native app.");
    await wheel.see(/Tracking: not active/);
    assert(!(await wheel.overflow()));
  });
  await wheel.shot("driver-mobile");
  // The native app would start this shift and publish GPS; the browser cannot.
  const shift = (await backend.as(driver.id, "select public.start_bus_shift($1) id", [ids.bus]))[0].id;
  const drive = (lat, lon) => backend.as(driver.id, "select public.publish_vehicle_position($1,$2,$3,8,8,45,now())", [shift, lat, lon]);

  // ---------- Passenger ----------
  const phone = await open(390);
  const plan = async (ui, { budget = "150", minutes = "60" } = {}) => {
    await ui.button("Load verified routes").or(ui.button("Refresh catalogue")).click();
    await ui.see("Origin stop");
    await ui.button("Alpha Stop", false).first().click();
    await ui.button("Gamma Stop", false).last().click();
    await ui.see("Confirmed destination: Gamma Stop");
    await ui.field("Budget in PKR").fill(budget);
    await ui.field("Minutes available").fill(minutes);
    await ui.button("Find matching bus routes").click();
  };
  const cancelElsewhere = () => backend.db.query("update public.trips set status='cancelled' where status='active' and passenger_id=$1", [rider.id]);
  await check("beta: a rider reports a route, the admin sees and closes it, errors are counted", async () => {
    const r = await open(380);
    await r.login("rider@example.test");
    await r.see("Verified account role: passenger");
    await r.page.goto(base + "/plan");
    await r.button("Lee Market to Saddar").click();
    await r.page.getByRole("button", { name: /Unconfirmed route/ }).first().click();
    const ask = r.page.getByRole("button", { name: /^Is .+ wrong\? Tell us$/ }).first();
    await ask.click();
    await r.button("Send report").click();
    await r.see("Choose what is wrong.");
    await r.page.getByRole("radio", { name: "Something else" }).click();
    await r.button("Send report").click();
    await r.see("Write what is wrong.");
    await r.field("What should it say?").fill("It turns at Numaish");
    await r.shot("report-380");
    assert(!(await r.overflow()));
    backend.outage.set("report_route", "error");
    await r.button("Send report").click();
    await r.see(/Not sent/);
    backend.outage.delete("report_route");
    await r.button("Send report").click();
    await r.see(/Shukriya/);
    await r.page.evaluate(() => { setTimeout(() => { throw new Error("synthetic crash for rider@example.test"); }, 0); });
    await r.page.waitForTimeout(500);
    assert.equal(backend.calls.filter((c) => c.name === "log_app_error").length, 1);
    await r.context.close();
    const b = await open(380);
    await b.login("admin@example.test");
    await b.see("Verified account role: admin");
    await b.page.goto(base + "/admin");
    await b.see("Route reports: 1 open");
    await b.see(/It turns at Numaish/);
    await b.see("synthetic crash for [email]");
    assert(!(await b.overflow()));
    await b.shot("admin-overview-380");
    await b.page.getByRole("button", { name: /Close report/ }).click();
    await b.see("Route reports: 0 open");
    await b.context.close();
  });
  await check("bus times: one rider's taps give the next rider a time", async () => {
    const plan = async (who, from) => {
      const r = await open(380);
      await r.login(who);
      await r.see("Verified account role:");
      await r.page.goto(base + "/plan");
      await r.field("From stop").fill(from);
      await r.button(from, false).first().click();
      await r.field("Destination").fill("Keamari");
      await r.button("Keamari", false).first().click();
      await r.button(/W-11/, false).first().click();
      return r;
    };
    const first = await plan("rider@example.test", "Karimabad");
    await first.see("No arrival time for W-11 yet");
    await first.button("Start journey").click();
    await first.button("I'm at Karimabad, waiting").click();
    await first.see(/^Waiting since \d\d:\d\d/);
    await first.shot("waiting-380");
    await first.page.waitForTimeout(400);
    await first.page.reload();
    await first.see(/^Waiting since/);
    await first.button("I'm on W-11").click();
    await first.see("On board");
    await first.page.waitForTimeout(400);
    const { rows } = await backend.db.query("select route,stop,waited,boarded_at is not null b from public.bus_waits");
    assert.deepEqual(rows, [{ route: "bus:W-11", stop: "Karimabad", waited: true, b: true }]);
    await first.button("Cancel journey").click();
    await first.context.close();
    const next = await plan("skew@example.test", "Numaish");
    await next.see(/^W-11 in about \d+ to \d+ minutes$/);
    await next.see(/Estimate: a rider got on at Karimabad just now/);
    assert(!(await next.overflow()));
    await next.shot("bus-coming-380");
    backend.outage.set("bus_times", "error");
    await next.button("Start journey").click();
    await next.see("Couldn't check when it comes");
    backend.outage.delete("bus_times");
    await next.button("Cancel journey").click();
    await next.context.close();
  });
  await check("coin shop: stock, order, refund, sending", async () => {
    const { id } = backend.users.get("skew@example.test");
    await backend.db.query("insert into public.listed_trips(passenger_id,origin,destination,started_at,completed_at,points) select $1,'Tower','Saddar',now()-make_interval(days=>n),now()-make_interval(days=>n)+interval '20 minutes',10 from generate_series(1,260) n", [id]);
    const r = await open(380);
    await r.login("skew@example.test");
    await r.see("2600 HopLane coins");
    await r.page.getByRole("link", { name: "Open the coin shop" }).click();
    await r.see("You have 2,600 coins");
    await r.see("Not in stock yet");
    assert(!(await r.overflow()));
    await r.shot("shop-380");
    const a = await open(380);
    await a.login("admin@example.test");
    await a.see("Verified account role: admin");
    await a.page.goto(base + "/admin");
    await a.field("HopLane shirt stock").fill("2");
    await a.button("Save HopLane shirt").click();
    await a.see("HopLane shirt saved.");
    await r.page.reload();
    await r.button("Choose HopLane shirt").click();
    await r.button("Order for 2,500 coins").click();
    await r.see("Choose a size.");
    await r.page.getByRole("radio", { name: "M", exact: true }).click();
    await r.field("Name").fill("Test Rider");
    await r.field("Phone").fill("0300 1234567");
    await r.field("Address: house, street, area").fill("House 1, Street 2, Saddar");
    await r.shot("shop-order-380");
    await r.button("Order for 2,500 coins").click();
    await r.see(/Shukriya! Your order is in/);
    await r.see("You have 100 coins");
    await r.button("Cancel order").click();
    await r.see("You have 2,600 coins");
    await r.button("Choose HopLane shirt").click();
    await r.page.getByRole("radio", { name: "L", exact: true }).click();
    await r.button("Order for 2,500 coins").click();
    await r.see(/Shukriya! Your order is in/);
    await a.button("Refresh shop").click();
    await a.see("Coin shop: 1 to send, 0 sent");
    await a.see(/Earned from 260 trips on 260 days, 1 different journey\./);
    await a.shot("admin-shop-380");
    await a.button("I've sent it").click();
    await a.see("Coin shop: 0 to send, 1 sent");
    await r.page.reload();
    await r.see("Sent");
    await r.page.setViewportSize({ width: 1366, height: 900 });
    await r.shot("shop-1366");
    await r.context.close();
    await a.context.close();
  });
  await check("admin: a draft route is made, corrected and filled in from the list", async () => {
    const a = await open(380);
    await a.login("admin@example.test");
    await a.see("Verified account role: admin");
    await a.page.goto(base + "/admin");
    await a.field("Route name").fill("Campus shuttle");
    await a.field("Direction").fill("North");
    await a.field("Is demo data? yes / no").fill("yes");
    await a.button("Review operation").click();
    await a.button("Confirm operation").click();
    await a.button("Route Campus shuttle").click();
    await a.field("New route name").fill("Uni shuttle");
    await a.button("Save name").click();
    await a.see("Name saved.");
    const { rows } = await backend.db.query("select r.id route,(select id from public.stops order by name limit 1) stop,(select name from public.stops order by name limit 1) name from public.routes r where r.name='Uni shuttle'");
    await a.field("Find a stop to add").fill(rows[0].name);
    await a.button("Add " + rows[0].name).first().click();
    assert.equal(await a.field("Draft route ID").inputValue(), rows[0].route);
    assert.equal(await a.field("Stop ID").inputValue(), rows[0].stop);
    await a.field("Minutes from previous stop (0 for first)").fill("0");
    await a.button("Review operation").click();
    await a.button("Confirm operation").click();
    await a.see("1. " + rows[0].name);
    await a.shot("admin-fleet-380");
    await a.button("Remove last stop").click();
    await a.button("Yes, Remove last stop").click();
    await a.see("Stop removed.");
    assert(!(await a.overflow()));
    await a.button("Route Synthetic Line 1").click();
    await a.page.getByRole("button", { name: /^Add driver to / }).first().click();
    await a.field("Driver's account name").fill("zz");
    await a.button("Search accounts").click();
    await a.see(/No account has that name/);
    await a.page.getByRole("button", { name: "Take Synthetic Line 1 offline", exact: true }).click();
    await a.button("Yes, Take Synthetic Line 1 offline").waitFor();
    await a.context.close();
    await backend.db.query("delete from public.routes where id=$1", [rows[0].route]);
  });
  await check("passenger: role verified; no admin or driver entry on home", async () => {
    await phone.login("rider@example.test");
    await phone.see("Verified account role: passenger");
    await phone.home();
    assert.equal(await phone.button("Admin operations").count(), 0);
    assert.equal(await phone.button("Verified driver panel").count(), 0);
    await phone.button("Live routes with bus tracking").click();
    await phone.see("Plan a verified bus trip");
  });
  await check("passenger: resume with no active trip explains itself", async () => {
    await phone.button("Resume active trip").click();
    await phone.see("No active trip found.");
  });
  await check("passenger: outage without a download shows an error, no fake route", async () => {
    backend.outage.set("get_route_catalogue", "error");
    try {
      await phone.button("Load verified routes").click();
      await phone.see("Verified routes unavailable. No valid offline snapshot.");
    } finally {
      backend.outage.clear();
    }
  });
  await check("passenger: budget, time and malformed numbers are enforced", async () => {
    await plan(phone, { budget: "40" });
    await phone.see("No verified bus route matches your budget, time and walking limits.");
    await phone.field("Budget in PKR").fill("abc");
    await phone.button("Find matching bus routes").click();
    await phone.page.getByRole("alert").filter({ visible: true }).waitFor();
    await phone.field("Budget in PKR").fill("150");
    await phone.field("Minutes available").fill("5");
    await phone.button("Find matching bus routes").click();
    await phone.see("No verified bus route matches your budget, time and walking limits.");
  });
  await check("passenger: a rejected trip can be retried after the cause is fixed", async () => {
    // Same account already has a trip, for example started on another phone.
    const stop = (i) => ({ lat: [24.86, 24.87, 24.88][i], lon: [67.1, 67.11, 67.12][i] });
    await backend.as(rider.id, "select public.start_transit_trip($1,$2,150,now()+interval '1 hour','balanced',$3)", [stop(0), stop(2), [{ kind: "bus", route_id: ids.route, boarding_stop: ids.stops[0], alighting_stop: ids.stops[2] }]]);
    await plan(phone);
    await phone.button(/^Option 1/, false).click();
    await phone.button("Confirm and start trip").click();
    await phone.page.getByRole("alert").filter({ visible: true }).waitFor();
    await cancelElsewhere();
    await phone.button("Confirm and start trip").click();
    await phone.see("Trip created");
  });
  await check("passenger: an unconfirmed submission still blocks a blind duplicate", async () => {
    await cancelElsewhere();
    const other = await open(390);
    await other.login("rider@example.test");
    await other.see("Verified account role: passenger");
    await other.home();
    await other.button("Live routes with bus tracking").click();
    await plan(other);
    await other.button(/^Option 1/, false).click();
    backend.outage.set("start_transit_trip", "abort");
    await other.button("Confirm and start trip").click();
    await other.see(/could not be confirmed/);
    backend.outage.clear();
    const before = backend.calls.filter((c) => c.name === "start_transit_trip").length;
    await other.button("Confirm and start trip").click();
    await other.see(/unresolved/);
    assert.equal(backend.calls.filter((c) => c.name === "start_transit_trip").length, before);
    await other.context.close();
  });
  // Start the journey used below, in a clean browser.
  const trip = await open(390);
  await check("passenger: plans and starts a trip", async () => {
    await cancelElsewhere();
    await trip.login("rider@example.test");
    await trip.see("Verified account role: passenger");
    await trip.home();
    await trip.button("Live routes with bus tracking").click();
    await plan(trip);
    await trip.see(/Option 1 · \d+ min \(estimated\) · PKR 50 \(estimated\)/);
    await trip.shot("planner-mobile");
    assert(!(await trip.overflow()));
    await trip.button(/^Option 1/, false).click();
    await trip.button("Confirm and start trip").click();
    await trip.see("Trip created");
    await trip.button("Open active trip").click();
    await trip.see("Your live journey");
    await trip.see("SERVER CHECKED");
  });
  let stopGps = driftGps(trip.context, A);
  await check("passenger: waits, driver sees one, boards, count clears", async () => {
    await drive(24.859, 67.099);
    await trip.button("Refresh server").click();
    await trip.button("Enable passenger GPS").click();
    const wait = trip.button("I'm waiting — any matching bus");
    // A short first walk leg, when planned, completes from GPS on its own.
    await wait.waitFor({ timeout: 25000 });
    await trip.page.waitForFunction(() => [...document.querySelectorAll('[role="button"]')].some((b) => b.textContent.startsWith("I'm waiting — any") && b.getAttribute("aria-disabled") !== "true"), null, { timeout: 15000 });
    await wait.click();
    await trip.see("Waiting signal confirmed.");
    const count = async () => Number((await backend.as(driver.id, "select public.driver_waiting_count($1,$2) n", [shift, ids.stops[0]]))[0].n);
    assert.equal(await count(), 1);
    await trip.button(/TEST-1/, false).click();
    await trip.button("I'm on board — selected bus").click();
    await trip.see(/Boarding confirmed\. GPS arrival needs/);
    assert.equal(await count(), 0);
  });
  await trip.shot("active-trip-mobile");
  await check("passenger: active trip survives switching tab and back", async () => {
    await trip.switchTabAndBack();
    await trip.see("SERVER CHECKED");
    await trip.see(/Boarding confirmed\. GPS arrival needs/);
  });
  let familyLink;
  // The app only issues HTTPS links; open the same path on the local server.
  const shareLink = async () => {
    const link = (await trip.text(/family#share=[0-9a-f]{64}/).textContent()).trim();
    assert(link.startsWith("https://family.hoplane.invalid/"));
    return link.replace("https://family.hoplane.invalid", base);
  };
  await check("family: progress link opens signed out, without location or identity", async () => {
    await trip.button("Create private progress link").click();
    familyLink = await shareLink();
    const viewer = await open(390);
    await viewer.page.goto(familyLink);
    await viewer.see("Trip in progress");
    await viewer.see(/of \d journey steps/);
    await viewer.see(/No passenger location available/);
    assert(!viewer.page.url().includes("share="));
    assert(!(await viewer.page.locator("body").innerText()).includes("Test Rider"));
    await viewer.shot("family-mobile");
    assert.deepEqual(viewer.errors, []);
    await viewer.context.close();
  });
  await check("family: a listed trip's link follows each step and ends with the trip", async () => {
    const rider = await open(390);
    await rider.login("rider@example.test");
    await rider.home();
    await rider.field("From stop").fill("Tower");
    await rider.button("Tower", false).first().click();
    await rider.field("Destination").fill("Bahria Town");
    await rider.button("Bahria Town", false).first().click();
    await rider.button("R4, then EV4", false).first().click();
    await rider.button("Start journey").click();
    await rider.button("Create family link").click();
    const shown = async () => (await rider.text(/family#share=[0-9a-f]{64}/).textContent()).trim().replace("https://family.hoplane.invalid", base);
    const link = await shown();
    const viewer = await open(390);
    await viewer.page.goto(link);
    await viewer.see("0 of 4 journey steps complete");
    await rider.button("I'm on R4").click();
    await rider.button("I got off at Sohrab Goth").click();
    await rider.button("I'm on EV4").waitFor();
    await rider.page.waitForTimeout(500);
    await viewer.button("Refresh trip").click();
    await viewer.see("2 of 4 journey steps complete");
    assert(!(await viewer.page.locator("body").innerText()).includes("Tower"));
    await rider.shot("listed-share-mobile");
    assert(!(await rider.overflow()));
    await rider.button("Stop sharing").click();
    await rider.see("Sharing stopped. The link no longer works.");
    await viewer.button("Refresh trip").click();
    await viewer.see(/link expired, revoked, invalid or trip ended/);
    await rider.button("Create family link").click();
    await viewer.page.goto("about:blank");
    await viewer.page.goto(await shown());
    await viewer.see("2 of 4 journey steps complete");
    await rider.button("I'm on EV4").click();
    await rider.button("I've arrived").click();
    await rider.see("You arrived ✓");
    await rider.see(/No coins for this trip/);
    await viewer.button("Refresh trip").click();
    await viewer.see(/link expired, revoked, invalid or trip ended/);
    await viewer.context.close();
    await rider.context.close();
  });
  await check("family: consented location reaches the viewer, revoke ends it", async () => {
    await trip.button("Progress + my passenger GPS — explicit consent").click();
    await trip.button("Create private location link").click();
    await trip.see(/location consent/);
    await trip.button("Enable passenger GPS").or(trip.button("Stop passenger GPS")).waitFor();
    if (await trip.button("Enable passenger GPS").count()) await trip.button("Enable passenger GPS").click();
    await trip.button("Start location publishing").click();
    const link = await shareLink();
    await trip.page.waitForTimeout(3500);
    const viewer = await open(390);
    await viewer.page.goto(link);
    await viewer.see("Recent shared passenger location");
    // A relative whose device clock runs slightly behind sees the same trip.
    const late = await open(390, { clockOffset: -20_000 });
    await late.page.goto(link);
    await late.see("Recent shared passenger location");
    await late.context.close();
    await trip.button("Revoke all family links").click();
    await trip.see("All family links revoked.");
    await viewer.button("Refresh trip").click();
    await viewer.see(/link expired, revoked, invalid or trip ended/);
    await viewer.page.goto("about:blank");
    await viewer.page.goto(base + "/family#share=nonsense");
    await viewer.see("No valid private link was supplied.");
    await viewer.context.close();
  });
  await check("passenger: outage pauses actions, then recovers", async () => {
    backend.outage.set("get_active_trip_context", "error");
    try {
      await trip.button("Refresh server").click();
      await trip.see("NO FRESH SERVICE UPDATE");
      assert(await trip.button("Cancel journey").isDisabled());
    } finally {
      backend.outage.clear();
    }
    await trip.button("Refresh server").click();
    await trip.see("SERVER CHECKED");
  });
  await check("passenger: arrives by GPS and is rewarded once", async () => {
    stopGps();
    stopGps = driftGps(trip.context, C);
    if (await trip.button("Enable passenger GPS").count()) await trip.button("Enable passenger GPS").click();
    await trip.text("You've arrived ✓").waitFor({ timeout: 30000 });
    await trip.see("10 coins earned");
    const { rows } = await backend.db.query("select count(*)::int n,sum(points)::int p from public.reward_ledger where passenger_id=$1", [rider.id]);
    assert.deepEqual(rows[0], { n: 1, p: 10 });
  });
  stopGps();
  await check("passenger: can plan another trip after going back from a finished one", async () => {
    await trip.page.goBack();
    await trip.see("Plan a verified bus trip");
    const again = trip.button("Plan another trip").or(trip.button("Load verified routes")).or(trip.button("Refresh catalogue"));
    await again.first().click({ timeout: 4000 });
    await plan(trip);
    await trip.button(/^Option 1/, false).click();
    await trip.button("Confirm and start trip").click();
    await trip.see("Trip created");
    await trip.button("Open active trip").click();
    await trip.see("SERVER CHECKED");
  });
  await check("passenger: cancel asks first, then cancels", async () => {
    await trip.button("Cancel journey").click();
    await trip.button("Keep journey").click();
    await trip.button("Cancel journey").click();
    await trip.button("Confirm cancel journey").click();
    await trip.see("Journey cancelled. GPS stopped.");
  });
  await check("passenger: another account's trip cannot be read", async () => {
    const { rows } = await backend.db.query("select id from public.trips where passenger_id=$1 limit 1", [rider.id]);
    await assert.rejects(backend.as(admin.id, "select public.get_active_trip_context($1)", [rows[0].id]), /owned trip required/);
  });
  await check("passenger: downloaded routes plan offline but cannot start a trip", async () => {
    const off = await open(390);
    await off.login("rider@example.test");
    await off.see("Verified account role: passenger");
    await off.home();
    await off.button("Live routes with bus tracking").click();
    await plan(off);
    await off.see(/Option 1/);
    backend.outage.set("get_route_catalogue", "abort");
    try {
      await off.button("Find matching bus routes").click();
      await off.see(/OFFLINE SNAPSHOT/);
      await off.button(/^Option 1/, false).click();
      assert(await off.button("Connect to start trip").isDisabled());
    } finally {
      backend.outage.clear();
    }
    await off.context.close();
  });
  for (const [label, offset] of [["10 seconds behind", -10_000], ["40 seconds ahead", 40_000]])
    await check(`passenger: live trip works when the phone clock is ${label}`, async () => {
      const skewed = await open(390, { clockOffset: offset });
      await skewed.login("skew@example.test");
      await skewed.see("Verified account role: passenger");
      await skewed.home();
      await skewed.button("Live routes with bus tracking").click();
      await plan(skewed);
      await skewed.button(/^Option 1/, false).click();
      await skewed.button("Confirm and start trip").click();
      await skewed.see("Trip created");
      await skewed.button("Open active trip").click();
      await skewed.see("SERVER CHECKED");
      const stop = driftGps(skewed.context, A);
      try {
        await skewed.button("Enable passenger GPS").click();
        const wait = skewed.button("I'm waiting — any matching bus");
        await wait.waitFor({ timeout: 25000 });
        await wait.click({ timeout: 15000 });
        await skewed.see("Waiting signal confirmed.");
      } finally {
        stop();
      }
      await skewed.button("Cancel journey").click();
      await skewed.button("Confirm cancel journey").click();
      await skewed.see("Journey cancelled. GPS stopped.");
      await skewed.context.close();
    }).finally(() => backend.db.query("update public.trips set status='cancelled' where status='active'"));

  // ---------- Shared transport ----------
  const shared = await open(390);
  const search = async (from, to) => {
    await shared.field("Shared transport origin").fill(from);
    await shared.field("Shared transport destination").fill(to);
    await shared.button("Confirm places & find verified routes").click();
  };
  await check("shared: verified guidance is found and stepped through", async () => {
    await shared.login("rider@example.test");
    await shared.see("Verified account role: passenger");
    await shared.page.goto(base + "/shared-transport");
    await shared.button("Confirm places & find verified routes").waitFor();
    assert(await shared.button("Confirm places & find verified routes").isDisabled());
    await search("Alpha Stop", "Beta Stop");
    await shared.see("Verified static guidance • not live");
    await shared.button("Start guidance").click();
    await shared.button("Mark step complete").click();
    await shared.see("Guidance completed");
    await shared.button("Back to routes").click();
  });
  await check("shared: a search with no match says so", async () => {
    await search("Alpha Stop", "Nowhere");
    await shared.see("No current verified route found");
  });
  await check("shared: that no-match search does not erase the saved offline route", async () => {
    backend.outage.set("find_shared_guidance", "abort");
    try {
      await search("Alpha Stop", "Beta Stop");
      await shared.see(/Offline cached verified guidance/);
    } finally {
      backend.outage.clear();
    }
  });
  await check("shared: withdrawn guidance is dropped online and offline", async () => {
    await search("Alpha Stop", "Beta Stop");
    await shared.see("Verified static guidance • not live");
    await backend.as(admin.id, "select public.unpublish_shared_guidance($1)", [ids.shared]);
    await search("Alpha Stop", "Beta Stop");
    await shared.see("No current verified route found");
    backend.outage.set("find_shared_guidance", "abort");
    await search("Alpha Stop", "Beta Stop");
    await shared.see("Verified static catalogue unavailable. No directions generated.");
    backend.outage.clear();
  });

  // ---------- Sign-out ----------
  await check("account: sign out closes protected screens", async () => {
    await phone.page.goto(base + "/account");
    await phone.see("Verified account role: passenger"); // still signed in after opening the address again
    await phone.button("Sign out").click();
    await phone.see("Signed out.");
    await phone.page.goto(base + "/passenger-planner");
    await phone.see("Sign in to use HopLane");
  });
  await check("account: the only admin cannot delete themselves", async () => {
    await phone.login("admin@example.test");
    await phone.button("Delete account").click();
    await phone.field("Password to confirm deletion").fill(PASSWORD);
    await phone.button("Permanently delete account").click();
    await phone.see(/You are the only admin/);
    await phone.see("Verified account role: admin");
    await phone.button("Sign out").click();
    await phone.see("Signed out.");
  });
  await check("account: deletion needs the right password and can be abandoned", async () => {
    await phone.login("rider@example.test");
    await phone.button("Delete account").click();
    await phone.button("Permanently delete account").click();
    await phone.see("Enter your password to delete this account.");
    await phone.field("Password to confirm deletion").fill("wrong-password");
    await phone.button("Permanently delete account").click();
    await phone.see("That password is not correct. Nothing was deleted.");
    assert(!(await phone.overflow()));
    await phone.shot("delete-account-mobile");
    await phone.button("Keep my account").click();
    await phone.button("Delete account").waitFor();
    assert.equal(backend.calls.filter((c) => c.name === "delete_my_account").length, 1);
  });
  await check("account: deletion removes the account and its trips, then signs out", async () => {
    await phone.button("Delete account").click();
    await phone.field("Password to confirm deletion").fill(PASSWORD);
    await phone.button("Permanently delete account").click();
    await phone.see("Your account and its data were permanently deleted.");
    await phone.field("Email").waitFor();
    const { rows } = await backend.db.query("select (select count(*)::int from auth.users where id=$1) users,(select count(*)::int from public.trips where passenger_id=$1) trips", [rider.id]);
    assert.deepEqual(rows[0], { users: 0, trips: 0 });
  });
  await check("no page errors and no request to any outside host", async () => {
    for (const ui of [guest, boss, wheel, phone, trip, shared]) {
      assert.deepEqual(ui.errors, []);
      assert.deepEqual(ui.external, []);
    }
  });
} finally {
  await browser.close();
  await backend.close();
  server.close();
}
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exitCode = 1;
