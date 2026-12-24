import { resolve } from 'node:path';
import { launchBrowser } from './runtime.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const root = resolve(process.argv[2] ?? './dist');
let apiHits = 0;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/private') {
    apiHits++;
    res.setHeader('Content-Type', 'application/json');
    return res.end('{"synthetic":"not cached"}');
  }
  try {
    const file = path.resolve(root, url.pathname === '/' || !url.pathname.includes('.') ? 'index.html' : '.'+url.pathname);
    if (!file.startsWith(root+path.sep)) throw Error('invalid static path');
    const ext = path.extname(file);
    res.setHeader('Content-Type', ({'.js':'application/javascript','.mjs':'application/javascript','.html':'text/html','.png':'image/png','.css':'text/css','.ico':'image/x-icon'})[ext] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch {
    res.statusCode = 404; res.end('not found');
  }
});
await new Promise(resolve => server.listen(8789, '127.0.0.1', resolve));
const browser = await launchBrowser(process.argv[3]);
try {
  const context = await browser.newContext({viewport:{width:390,height:844}, serviceWorkers:'allow'});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:8789/plan');
  await page.getByRole('heading',{name:'HopLane'}).waitFor({timeout:20000});
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, {timeout:20000});
  const keys = await page.evaluate(async () => (await caches.keys()));
  assert.equal(keys.filter(name => name.startsWith('hoplane-static-shell-')).length, 1);
  assert.equal(await page.evaluate(() => fetch('/api/private').then(r=>r.json()).then(d=>d.synthetic)), 'not cached');
  assert.equal(apiHits, 1);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('heading',{name:'HopLane'}).waitFor({timeout:20000});
  await page.getByLabel('From stop').fill('Tower');
  await page.getByRole('button',{name:/^Tower/}).first().click();
  await page.getByLabel('Destination',{exact:true}).fill('Keamari');
  await page.getByRole('button',{name:/^Keamari/}).first().click();
  await page.getByRole('button',{name:/^R4/}).first().click();
  await page.getByRole('button',{name:'Start journey'}).waitFor();
  assert(await page.getByRole('button',{name:'Start journey'}).isVisible());
  assert.equal(await page.evaluate(() => fetch('/api/private').then(()=>false,()=>true)), true);
  assert.equal(await page.evaluate(async () => !!(await caches.match('/api/private'))), false);
  assert.equal(apiHits, 1);
  // A previously primed app can reopen any public SPA shell, not merely Home.
  // The verified screens still fail closed without a live service.
  await page.goto('http://127.0.0.1:8789/shared-transport');
  await page.getByRole('heading', {name:'Shared transport'}).waitFor();
  await page.goto('http://127.0.0.1:8789/passenger-planner');
  await page.getByText('Service is not configured. Real trip creation is disabled.').waitFor();
  await page.goto('http://127.0.0.1:8789/active-trip?tripId=00000000-0000-0000-0000-000000000001');
  await page.getByText(/Live service not configured/).waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS first online load, installed worker, real offline reload, route planner usable, all three additional public shell entries, API uncached and unavailable offline, no page errors');
} finally {
  await browser.close(); server.close();
}
