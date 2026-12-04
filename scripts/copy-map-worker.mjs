// Copies MapLibre's web worker to public/ (run on postinstall). MapLibre finds its worker next to its own
// module, which a bundler moves, so the map sets the worker URL to this copy. The version in the file
// name lets browsers cache it forever.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync("node_modules/maplibre-gl/package.json", "utf8"));
mkdirSync("public/vendor", { recursive: true });
copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", `public/vendor/maplibre-gl-worker-${version}.mjs`);
