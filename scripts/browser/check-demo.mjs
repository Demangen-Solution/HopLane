// Demo-only screens: invalid input, empty states, cancel, wallet and layout.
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
  const choose = async () => {
    await field("Destination").fill("Landhi landmark");
    await button("Confirm destination").click();
    await button("Find my journey").click();
    await button(/Demo Bus/, false).first().click();
    await button("Start journey").click();
    await page.getByRole("heading", { name: "Your journey" }).waitFor();
  };

  await page.goto(base + "/");
  await field("Where are you going?").fill("Saddar");
  await button("Find my bus").click();
  await button("Confirm destination").waitFor();
  assert.equal(await field("Destination").inputValue(), "Saddar", "the website hands its destination to the planner");

  await page.goto(base + "/plan");
  await field("Destination").fill("   ");
  assert.equal(await button("Confirm destination").count(), 0, "blank destination cannot be confirmed");
  await field("Destination").fill("Landhi");
  await button("Confirm destination").click();
  for (const [budget, minutes] of [["-1", "60"], ["", "60"], ["abc", "60"], ["150", "0"]]) {
    await field("Budget").fill(budget);
    await field("Minutes available").fill(minutes);
    await see("Enter a non-negative budget and a positive travel time.");
    assert(await button("Find my journey").isDisabled());
  }
  await field("Budget").fill("150");
  await field("Minutes available").fill("60");
  for (const preference of ["cheapest", "fastest", "balanced"]) await button(preference).click();
  await button("Find my journey").click();
  assert.equal(await page.getByText("Coming soon", { exact: true }).count(), 2, "bike and car stay unavailable");
  await field("Destination").fill("Changed");
  assert.equal(await page.getByText(/Choose your transport/).count(), 0, "editing clears old options");
  for (const hear of await page.getByRole("button", { name: /Hear/ }).all()) await hear.click();

  await choose();
  await button("Simulate connection loss").click();
  await see("SIMULATED OFFLINE");
  await button("Reconnect").click();
  await see("SIMULATED ONLINE");
  await button("Cancel journey").click();
  await see("Journey cancelled.");
  assert.equal(await button("Simulate GPS arrival").count(), 0, "cancelled trip has no actions");

  await page.goto(base + "/trip");
  await see("No selected journey");
  await page.goto(base + "/driver");
  await see("No upcoming bus leg");
  assert(await button("Simulate vehicle moving").isDisabled());
  await button("‹ Passenger journey").click();
  await see("No selected journey");

  for (const route of ["/", "/plan", "/for-drivers", "/about", "/trip", "/driver", "/shared-transport", "/passenger-planner", "/active-trip", "/verified-driver", "/admin", "/account", "/family", "/missing"]) {
    await page.goto(base + route);
    await page.waitForFunction(() => document.body.innerText.trim().length > 10);
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${route} overflows at ${width}px`);
  }
  await see("Page not found");
  await page.getByText("‹ HopLane home").filter({ visible: true }).click();
  await see("Where are you going?");
  assert.deepEqual(errors, []);
  await context.close();
  console.log(`PASS demo screens at ${width}px: invalid input, empty states, cancel, offline toggle, no overflow on 14 addresses, not-found page, no page errors`);
}
try {
  await Promise.all([360, 1440].map(run));
} finally {
  await browser.close();
  server.close();
}
