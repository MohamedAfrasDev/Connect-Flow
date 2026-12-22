/** Structured error body returned by every plain HTTP handler (spec section 08 API standards). */
export interface ErrorBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly correlationId: string;
  };
}

export function errorBody(code: string, message: string, correlationId: string): ErrorBody {
  return { error: { code, message, correlationId } };
}

export const CORRELATION_HEADER = "x-correlation-id";
