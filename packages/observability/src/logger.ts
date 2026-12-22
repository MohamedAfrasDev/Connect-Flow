import { redact, type RedactOptions } from "./redact.js";

export type LogLevel = "debug" | "info" | "warn" | "error";
const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export interface LoggerOptions {
  readonly sink: (line: string) => void;
  readonly level?: LogLevel;
  /** Fields attached to every line (service, correlationId, traceId, ...). */
  readonly base?: Readonly<Record<string, unknown>>;
  readonly redact?: RedactOptions;
  readonly now?: () => Date;
}

export interface Logger {
  debug(message: string, fields?: Record<string, unknown>): void;
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
  child(fields: Record<string, unknown>): Logger;
}

/** Structured JSON logger. Everything passes through `redact` before it is written. */
export function createLogger(options: LoggerOptions): Logger {
  const min = ORDER[options.level ?? "info"];
  const now = options.now ?? (() => new Date());

  const make = (base: Readonly<Record<string, unknown>>): Logger => {
    const write = (level: LogLevel, message: string, fields?: Record<string, unknown>) => {
      if (ORDER[level] < min) return;
      const record = redact({ ...base, ...fields }, options.redact) as Record<string, unknown>;
      options.sink(
        JSON.stringify({ time: now().toISOString(), level, message: redact(message, options.redact), ...record }),
      );
    };
    return {
      debug: (m, f) => write("debug", m, f),
      info: (m, f) => write("info", m, f),
      warn: (m, f) => write("warn", m, f),
      error: (m, f) => write("error", m, f),
      child: (fields) => make({ ...base, ...fields }),
    };
  };
  return make(options.base ?? {});
}
