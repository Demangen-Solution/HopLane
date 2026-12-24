// The install banner: shown on Android only, at the top, until it is closed.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { launchBrowser } from "./runtime.mjs";
const root = path.resolve(process.argv[2] ?? "./dist");
const types = { ".js": "application/javascript", ".mjs": "application/javascript", ".html": "text/html", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".apk": "application/vnd.android.package-archive" };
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
const agents = {
  android: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36",
  ios: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
};
async function open(userAgent, route = "/") {
  const phone = userAgent !== undefined;
  const context = await browser.newContext({ serviceWorkers: "block", viewport: phone ? { width: 360, height: 780 } : { width: 1440, height: 900 }, hasTouch: phone, ...(phone && { userAgent }) });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  await page.goto(base + route);
  await page.waitForFunction(() => document.body.innerText.trim().length > 10);
  return { context, page, banner: page.getByRole("region", { name: "Install HopLane" }), install: page.getByRole("link", { name: "Install", exact: true }) };
}
try {
  for (const [name, agent] of [["computer", undefined], ["iPhone", agents.ios]]) {
    const other = await open(agent);
    assert.equal(await other.banner.count(), 0, `no banner on a ${name}`);
    await other.context.close();
  }

  const android = await open(agents.android);
  await android.banner.waitFor();
  assert.equal((await android.banner.boundingBox()).y, 0, "banner is at the top");
  const apk = await readFile(path.join(root, "download/hoplane.apk"));
  assert.equal(apk.subarray(0, 2).toString(), "PK", "the APK is a real package");
  const download = android.page.waitForEvent("download");
  await android.install.click();
  assert.equal((await download).suggestedFilename(), "HopLane.apk");
  await android.page.getByText(/tap Install/).waitFor();
  assert(!(await android.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  if (process.env.HOPLANE_QA_SCREENSHOT_DIR) await android.page.screenshot({ path: path.join(process.env.HOPLANE_QA_SCREENSHOT_DIR, "install-android.png") });
  await android.page.getByRole("button", { name: "Close install banner" }).click();
  await android.page.reload();
  await android.page.getByLabel("Where are you going?").waitFor();
  assert.equal(await android.banner.count(), 0, "stays closed after reload");
  await android.context.close();

  const planner = await open(agents.android, "/plan");
  await planner.banner.waitFor();
  await planner.context.close();
  const family = await open(agents.android, "/family");
  assert.equal(await family.banner.count(), 0, "private family links have no banner");
  await family.context.close();
  console.log("PASS install banner: Android download, closing, no banner on iPhones, computers or family links");
} finally {
  await browser.close();
  server.close();
}
