const SENSITIVE_KEY =
  /authorization|auth[-_]?token|token|secret|password|passwd|credential|api[-_]?key|cookie|private[-_]?key|signature|callback[-_]?token|taskToken/i;

export const REDACTED = "[REDACTED]";

export interface RedactOptions {
  /** Extra exact secret values (for example a decrypted credential) to scrub from strings. */
  readonly secrets?: readonly string[];
  readonly maxDepth?: number;
}

/**
 * Deep-copies `value`, replacing the value of any sensitive key and any
 * registered secret string. Safe on cycles. Never throws.
 */
export function redact(value: unknown, options: RedactOptions = {}): unknown {
  const secrets = (options.secrets ?? []).filter((s) => s.length >= 4);
  const maxDepth = options.maxDepth ?? 8;
  const seen = new WeakSet<object>();

  const scrubString = (s: string): string => {
    let out = s;
    for (const secret of secrets) out = out.split(secret).join(REDACTED);
    return out;
  };

  const walk = (v: unknown, depth: number): unknown => {
    if (typeof v === "string") return scrubString(v);
    if (v === null || typeof v !== "object") return v;
    if (seen.has(v)) return "[Circular]";
    if (depth >= maxDepth) return "[MaxDepth]";
    seen.add(v);
    if (v instanceof Error) {
      return { name: v.name, message: scrubString(v.message), stack: v.stack ? scrubString(v.stack) : undefined };
    }
    if (Array.isArray(v)) return v.map((item) => walk(item, depth + 1));
    const out: Record<string, unknown> = {};
    for (const [k, item] of Object.entries(v)) {
      out[k] = SENSITIVE_KEY.test(k) ? REDACTED : walk(item, depth + 1);
    }
    return out;
  };

  return walk(value, 0);
}
