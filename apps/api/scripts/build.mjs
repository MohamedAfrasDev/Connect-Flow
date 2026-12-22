// Bundles each Lambda handler into dist/<name>/index.mjs and prints a size report.
import { build } from "esbuild";
import { mkdirSync, statSync, writeFileSync } from "node:fs";

const handlers = { "control-api": "src/handlers/control-api.ts", http: "src/handlers/http.ts" };
const report = {};

for (const [name, entry] of Object.entries(handlers)) {
  const outfile = `dist/${name}/index.mjs`;
  const result = await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: "node",
    target: "node22",
    format: "esm",
    minify: true,
    treeShaking: true,
    sourcemap: false,
    banner: { js: "import{createRequire as __cr}from'module';const require=__cr(import.meta.url);" },
    external: ["@aws-sdk/*"],
    logLevel: "warning",
    metafile: true,
  });
  // Read by `check-imports --bundles` to verify what each handler actually ships.
  writeFileSync(`dist/${name}/meta.json`, JSON.stringify(result.metafile));
  report[name] = { bytes: statSync(outfile).size };
}
mkdirSync("dist", { recursive: true });
writeFileSync("dist/bundle-report.json", JSON.stringify(report, null, 2));
console.log("bundle sizes (bytes):", report);
