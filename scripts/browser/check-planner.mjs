// The planner on the real route lists, as a rider without an account uses it.
// Uses the normal no-config export: npm run build:web
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { launchBrowser } from "./runtime.mjs";
const root = path.resolve(process.argv[2] ?? "./dist");
const types = { ".js": "application/javascript", ".mjs": "application/javascript", ".html": "text/html", ".css": "text/css" };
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
const browser = await launchBrowser();
async function run(width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: "block" });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name, exact = true) => page.getByRole("button", { name, exact });
  const see = (value) => page.getByText(value).filter({ visible: true }).first().waitFor();
  const field = (label) => page.getByLabel(label, { exact: true }).filter({ visible: true });
  const pick = async (label, text, stop) => {
    await field(label).fill(text);
    await page.getByRole("button", { name: new RegExp(`^${stop.replace(/[()]/g, "\\$&")}(?![\\w ]*[a-z] )`) }).filter({ visible: true }).first().click();
    assert.equal(await field(label).inputValue(), stop);
  };
  const plan = async (code) => {
    await button(new RegExp(`^${code}`), false).first().click();
    await button("Start journey").click();
    await page.getByRole("heading", { name: "Your journey" }).waitFor();
  };

  await page.goto(base + "/");
  await field("Where are you going?").fill("Saddar");
  await button("Find my bus").click();
  await page.waitForURL(/\/plan/);
  assert.equal(await field("Destination").inputValue(), "Saddar", "the website hands its destination to the planner");

  await page.goto(base + "/plan");
  await field("Destination").fill("Qwxz");
  await see("No listed stop or place sounds like this. Try a bigger place nearby.");
  // An area opens its stops and well-known places; a place leads to its nearest stop.
  await field("Destination").fill("لیاری");
  await button(/^Lyari\s*Area/, false).first().click();
  await see("Now choose a stop in Lyari");
  for (const kind of ["Masjid", "Ground", "Market", "Hospital"]) await see(kind);
  await button(/^Kakri Ground\s*Ground/, false).first().click();
  await see(/is the nearest listed stop to Kakri Ground, about/);
  await pick("From stop", "tower", "Tower");
  await pick("Destination", "tower", "Tower");
  await see("Choose two different stops.");
  assert.equal(await button("Start journey").count(), 0);
  // Enter takes a clear match; an unclear one stays with the rider.
  await field("From stop").fill("lee");
  await field("From stop").press("Enter");
  assert.equal(await field("From stop").inputValue(), "Lee Market");
  await field("From stop").fill("north");
  await field("From stop").press("Enter");
  await see("Pick a stop from the list");
  await field("From stop").fill("lyari");
  await field("From stop").press("Enter");
  await see("Now choose a stop in Lyari");
  const examples = [["Lee Market to Saddar", "51 / 51-A / 55, then Mashriq"], ["Tower to Bahria Town", "R4, then EV4"], ["North Karachi to Tower", "R4"]];
  for (const [trip, bus] of examples) {
    await button(trip).click();
    await button(new RegExp(`^${bus}`), false).first().waitFor();
    // The results title ends up near the top; on a wide screen it is already there.
    await page.waitForFunction((t) => [...document.querySelectorAll("*")].some((e) => {
      const { top, height } = e.getBoundingClientRect();
      return e.childElementCount === 0 && e.textContent === t && height > 0 && top >= 0 && top < 200 && !e.closest("[role=button]");
    }), trip);
  }
  await pick("From stop", "tower", "Tower");
  // Urdu words, as the microphone would deliver them.
  await pick("Destination", "مجھے نارتھ کراچی جانا ہے", "North Karachi");
  await button(/^R4/, false).first().waitFor();
  await see("Rs 80 to 120");
  for (const bad of ["abc", "-1"]) {
    await field("Budget").fill(bad);
    await see("Enter the budget as a number, or leave it empty.");
  }
  await field("Budget").fill("10");
  await see("No listed route fits these choices. Try a higher budget.");
  await button("Buses only").click();
  await see("No listed route fits these choices. Try a higher budget or including chingchi.");
  await field("Budget").fill("");
  for (const order of ["Fewest stops", "Lowest fare", "Fewest changes"]) await button(order).click();
  await button("Buses and chingchi").click();
  for (const hear of await page.getByRole("button", { name: /Hear/ }).all()) await hear.click();
  await button("Voice assistant", false).click();
  await see("Sign in to use AI voice, or type your destination.");

  await pick("Destination", "bahria town", "Bahria Town");
  await plan("R4, then EV4");
  await see("Tower to Bahria Town");
  await button("I'm on R4").click();
  await page.reload();
  await see(/Get off at Sohrab Goth\. That is/);
  await button("I got off at Sohrab Goth").click();
  await button("I'm on EV4").click();
  await button("I've arrived").click();
  await see("You arrived ✓");

  await page.goto(base + "/plan");
  await pick("From stop", "saddar", "Saddar");
  await pick("Destination", "sohrab goth", "Sohrab Goth");
  await see("Unconfirmed route");
  await plan("4-L");
  await see(/Unconfirmed route/);
  await button("Cancel journey").click();
  await see("Journey cancelled.");
  assert.equal(await button(/I'm on/, false).count(), 0, "cancelled trip has no actions");

  await page.goto(base + "/driver");
  await page.waitForURL(/verified-driver/);
  for (const route of ["/plan", "/trip", "/shared-transport", "/account", "/active-trip"]) {
    await page.goto(base + route);
    await page.waitForFunction(() => document.body.innerText.trim().length > 10);
    assert(!/\bdemo\b|simulat|synthetic|sample/i.test(await page.evaluate(() => document.body.innerText)), `${route} still reads like a demo`);
  }

  for (const route of ["/", "/plan", "/for-drivers", "/about", "/privacy", "/terms", "/trip", "/driver", "/shared-transport", "/passenger-planner", "/active-trip", "/verified-driver", "/admin", "/account", "/shop", "/family", "/missing"]) {
    await page.goto(base + route);
    await page.waitForFunction(() => document.body.innerText.trim().length > 10);
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${route} overflows at ${width}px`);
  }
  await see("Page not found");
  await page.getByText("‹ HopLane home").filter({ visible: true }).click();
  await see("Where are you going?");
  assert.deepEqual(errors, []);
  await context.close();
  console.log(`PASS planner at ${width}px: real routes, Urdu search, area and place search, budget, changes, trip kept after reload, cancel, no demo wording, no overflow on 17 addresses, no page errors`);
}
try {
  await Promise.all([360, 1440].map(run));
} finally {
  await browser.close();
  server.close();
}
