// Dependency-boundary check (spec section 25 dependency rule, amendment A2). A second line of
// defence behind the ESLint rules: also inspects package.json dependency declarations.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { checkBundle, checkSource, checkPackageJson, PURE_PACKAGES, type Violation } from "./src/boundaries.js";

const root = process.cwd();
const violations: Violation[] = [];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name === ".next") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

for (const pkg of PURE_PACKAGES) {
  const dir = join(root, "packages", pkg);
  violations.push(
    ...checkPackageJson(
      relative(root, join(dir, "package.json")),
      readFileSync(join(dir, "package.json"), "utf8"),
      "pure",
    ),
  );
  for (const file of walk(join(dir, "src"))) {
    violations.push(...checkSource(relative(root, file), readFileSync(file, "utf8"), "pure"));
  }
}
for (const file of walk(join(root, "apps", "api", "src", "services"))) {
  violations.push(...checkSource(relative(root, file), readFileSync(file, "utf8"), "service"));
}

// After a build: `--bundles` also inspects what each Lambda handler ships, and fails if none was built.
if (process.argv.includes("--bundles")) {
  const dist = join(root, "apps", "api", "dist");
  const metas = readdirSync(dist, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("meta.json"));
  if (metas.length === 0) violations.push({ file: relative(root, dist), message: "no bundle metafile; build first" });
  for (const meta of metas) {
    violations.push(...checkBundle(relative(root, join(dist, meta)), readFileSync(join(dist, meta), "utf8")));
  }
}

if (violations.length > 0) {
  for (const v of violations) console.error(`${v.file}: ${v.message}`);
  console.error(`\n${violations.length} boundary violation(s).`);
  process.exit(1);
}
console.log("Import boundaries OK.");
