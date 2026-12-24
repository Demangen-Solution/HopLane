import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir, lstat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const registrationUrl = '/hoplane-offline-register.js';
const registrationTag = '<script defer src="' + registrationUrl + '"></script>';
const staticExtension = /\.(?:js|mjs|css|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|wasm)$/i;

async function listBuiltFiles(root, relative) {
  const dir = path.join(root, relative);
  const entries = await readdir(dir, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const files = [];
  for (const entry of entries) {
    const name = relative + '/' + entry.name;
    if (entry.isDirectory()) files.push(...await listBuiltFiles(root, name));
    else if (entry.isFile() && staticExtension.test(entry.name)) files.push('/' + name);
  }
  return files;
}

export async function generateOfflineShell(dist, registration) {
  const index = path.join(dist, 'index.html');
  const original = await readFile(index, 'utf8');
  if (!original.includes('</head>')) throw new Error('Exported index.html is missing </head>');
  const html = original.includes(registrationTag) ? original : original.replace('</head>', registrationTag + '</head>');
  await writeFile(index, html);
  await writeFile(path.join(dist, registrationUrl.slice(1)), registration);

  const urls = new Set(['/index.html', registrationUrl]);
  for (const prefix of ['_expo/static', 'assets']) {
    for (const url of await listBuiltFiles(dist, prefix)) urls.add(url);
  }
  // Only explicitly named map worker files and favicon, not map tiles/remote URLs.
  for (const url of ['/favicon.ico', '/maplibre/maplibre-gl-worker.mjs', '/maplibre/maplibre-gl-shared.mjs', '/brand/tape.svg', '/brand/app.webmanifest', '/brand/icon-192.png']) {
    try {
      if ((await lstat(path.join(dist, url.slice(1)))).isFile()) urls.add(url);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  const assets = [...urls].sort();
  const hash = createHash('sha256');
  for (const url of assets) hash.update(url).update('\0').update(await readFile(path.join(dist, url.slice(1))));
  // Include worker logic in version: worker-only changes also get a fresh cache.
  const workerTemplate = await readFile(new URL('./offline-worker.template.js', import.meta.url), 'utf8');
  const version = hash.update(workerTemplate).digest('hex').slice(0, 20);
  const source = workerTemplate.replace('__SHELL_VERSION__', JSON.stringify(version))
    .replace('__SHELL_ASSETS__', JSON.stringify(assets));
  await writeFile(path.join(dist, 'hoplane-sw.js'), source);
  return { version, assets };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = path.resolve(process.argv[2] ?? 'dist');
  const registration = await readFile(new URL('./register-offline-shell.js', import.meta.url), 'utf8');
  const result = await generateOfflineShell(dist, registration);
  console.log('Offline shell', result.version, 'prepared:', result.assets.length, 'static files');
}
