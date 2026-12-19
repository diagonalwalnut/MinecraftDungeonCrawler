// Bundles the TypeScript script into the behavior pack.
import { build } from "esbuild";

await build({
  entryPoints: ["src/main.ts"],
  outfile: "packs/DungeonCrawlerBP/scripts/main.js",
  bundle: true,
  format: "esm",
  target: "es2022",
  external: ["@minecraft/server", "@minecraft/server-ui"],
  sourcemap: false,
  logLevel: "info",
});
