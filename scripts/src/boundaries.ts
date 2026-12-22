import { isBuiltin } from "node:module";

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

/** Code that must never ship in a Lambda bundle: tooling, test helpers, local mode, other presets. */
const BUNDLE_FORBIDDEN = [
  /node_modules\/(\.pnpm\/)?(aws-cdk|aws-cdk-lib|vitest|fast-check|react|next)[@/]/,
  /(^|\/)packages\/(testkit|backend-native)\//,
  /(^|\/)src\/local\//,
];

/** Checks an esbuild metafile: what went into the bundle and what it expects at run time. */
export function checkBundle(file: string, metafileJson: string): Violation[] {
  const meta = JSON.parse(metafileJson) as {
    inputs: Record<string, unknown>;
    outputs: Record<string, { imports?: Array<{ path: string; external?: boolean }> }>;
  };
  const bundled = Object.keys(meta.inputs)
    .filter((input) => BUNDLE_FORBIDDEN.some((re) => re.test(input)))
    .map((input) => ({ file, message: `bundle must not include "${input}"` }));
  // Only the AWS SDK (provided by the Lambda runtime) and Node built-ins may stay external.
  const external = Object.values(meta.outputs)
    .flatMap((o) => o.imports ?? [])
    .filter((i) => i.external && !i.path.startsWith("@aws-sdk/") && !isBuiltin(i.path))
    .map((i) => ({ file, message: `bundle expects "${i.path}" at run time` }));
  return [...bundled, ...external];
}
