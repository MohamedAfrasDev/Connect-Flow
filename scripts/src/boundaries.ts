export type Layer = "pure" | "service";

export interface Violation {
  readonly file: string;
  readonly message: string;
}

export const PURE_PACKAGES = [
  "graph-model",
  "ir",
  "expressions",
  "compiler",
  "reducer",
  "policy",
  "observability",
  "persistence",
] as const;

const PURE_FORBIDDEN = [/^@aws-sdk\//, /^@smithy\//, /^aws-lambda$/, /^aws-cdk-lib(\/|$)/, /^node:/];
const SERVICE_FORBIDDEN = [/^@aws-sdk\//, /^@smithy\//, /^aws-lambda$/, /^@trpc\/server(\/|$)/, /^(node:)?https?$/];

const IMPORT_RE =
  /(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)/g;

export function importsOf(source: string): string[] {
  const found: string[] = [];
  for (const m of source.matchAll(IMPORT_RE)) {
    const spec = m[1] ?? m[2] ?? m[3];
    if (spec) found.push(spec);
  }
  return found;
}

export function checkSource(file: string, source: string, layer: Layer): Violation[] {
  const forbidden = layer === "pure" ? PURE_FORBIDDEN : SERVICE_FORBIDDEN;
  return importsOf(source)
    .filter((spec) => forbidden.some((re) => re.test(spec)))
    .map((spec) => ({ file, message: `${layer} code must not import "${spec}"` }));
}

export function checkPackageJson(file: string, json: string, layer: Layer): Violation[] {
  const pkg = JSON.parse(json) as { dependencies?: Record<string, string> };
  const forbidden = layer === "pure" ? PURE_FORBIDDEN : SERVICE_FORBIDDEN;
  return Object.keys(pkg.dependencies ?? {})
    .filter((dep) => forbidden.some((re) => re.test(dep)))
    .map((dep) => ({ file, message: `${layer} package must not depend on "${dep}"` }));
}
