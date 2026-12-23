import { mkdir, copyFile } from "node:fs/promises";
const dest = new URL("../public/maplibre/", import.meta.url);
await mkdir(dest, { recursive: true });
for (const file of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"])
  await copyFile(
    new URL("../node_modules/maplibre-gl/dist/" + file, import.meta.url),
    new URL(file, dest),
  );
