import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { generateOfflineShell } from '../scripts/prepare-offline-shell.mjs';

test('only public exported shell files are included, deterministic versions change with app content', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'hoplane-shell-'));
  try {
    for (const sub of ['_expo/static/js', 'assets', 'api', 'maplibre']) await mkdir(path.join(dir, sub), { recursive: true });
    const put = (name, content) => writeFile(path.join(dir, name), content);
    await put('index.html', '<html><head></head><body>public</body></html>');
    await put('_expo/static/js/entry.js', 'demo route fixture');
    await put('_expo/static/js/entry.js.map', 'source map');
    await put('assets/icon.png', 'image');
    await put('api/profile.json', 'synthetic private');
    await put('maplibre/maplibre-gl-worker.mjs', 'worker');
    await put('maplibre/tiles.png', 'not worker');
    const first = await generateOfflineShell(dir, 'register()');
    assert.deepEqual(first.assets, ['/_expo/static/js/entry.js', '/assets/icon.png', '/hoplane-offline-register.js', '/index.html', '/maplibre/maplibre-gl-worker.mjs']);
    assert.equal((await generateOfflineShell(dir, 'register()')).version, first.version);
    const html = await readFile(path.join(dir, 'index.html'), 'utf8');
    assert.equal(html.match(/hoplane-offline-register\.js/g).length, 1);
    await put('_expo/static/js/entry.js', 'changed route fixture');
    assert.notEqual((await generateOfflineShell(dir, 'register()')).version, first.version);
    const worker = await readFile(path.join(dir, 'hoplane-sw.js'), 'utf8');
    assert(!worker.includes('/api/profile.json'));
    assert(!worker.includes('/maplibre/tiles.png'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
