/** Application error model shared by services, route handlers and the UI. */

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INVALID_STATE_TRANSITION"
  | "INSUFFICIENT_STOCK"
  | "ASSET_UNAVAILABLE"
  | "STAFF_DOUBLE_BOOKED"
  | "DOCUMENT_IMMUTABLE"
  | "RATE_LIMITED"
  | "IDEMPOTENCY_CONFLICT"
  | "INTEGRATION_UNAVAILABLE"
  | "INTERNAL_ERROR";

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 422,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INVALID_STATE_TRANSITION: 409,
  INSUFFICIENT_STOCK: 409,
  ASSET_UNAVAILABLE: 409,
  STAFF_DOUBLE_BOOKED: 409,
  DOCUMENT_IMMUTABLE: 409,
  RATE_LIMITED: 429,
  IDEMPOTENCY_CONFLICT: 409,
  INTEGRATION_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code];
    this.details = details;
  }

  toJSON() {
    return { code: this.code, message: this.message, details: this.details ?? null };
  }
}

export const errors = {
  validation: (message = "Validation failed", details?: unknown) => new AppError("VALIDATION_ERROR", message, details),
  unauthenticated: (message = "Authentication required") => new AppError("UNAUTHENTICATED", message),
  forbidden: (message = "You do not have permission to perform this action", details?: unknown) =>
    new AppError("FORBIDDEN", message, details),
  notFound: (entity = "Resource", id?: string) =>
    new AppError("NOT_FOUND", id ? `${entity} ${id} not found` : `${entity} not found`),
  conflict: (message: string, details?: unknown) => new AppError("CONFLICT", message, details),
  invalidTransition: (from: string, to: string, entity = "record") =>
    new AppError("INVALID_STATE_TRANSITION", `Cannot move ${entity} from ${from} to ${to}`, { from, to }),
  insufficientStock: (details?: unknown) => new AppError("INSUFFICIENT_STOCK", "Insufficient stock for the requested period", details),
  assetUnavailable: (details?: unknown) => new AppError("ASSET_UNAVAILABLE", "Asset is already committed for an overlapping period", details),
  staffDoubleBooked: (details?: unknown) => new AppError("STAFF_DOUBLE_BOOKED", "Staff member already assigned for an overlapping period", details),
  documentImmutable: (message = "Issued financial documents cannot be modified") => new AppError("DOCUMENT_IMMUTABLE", message),
  rateLimited: (retryAfterSeconds?: number) => new AppError("RATE_LIMITED", "Too many requests", { retryAfterSeconds }),
  idempotencyConflict: () => new AppError("IDEMPOTENCY_CONFLICT", "Idempotency key was already used with a different payload"),
  integrationUnavailable: (name: string) => new AppError("INTEGRATION_UNAVAILABLE", `${name} is not configured`),
  internal: (message = "Internal error", details?: unknown) => new AppError("INTERNAL_ERROR", message, details),
};

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError || (typeof e === "object" && e !== null && (e as AppError).name === "AppError");
}

/**
 * Map a PostgreSQL error raised by our SQL functions (RAISE EXCEPTION USING ERRCODE)
 * to an AppError. Custom SQLSTATEs used in migrations:
 *   WE001 insufficient stock · WE002 asset unavailable · WE003 invalid transition
 *   WE004 document immutable · WE005 staff double booked · WE006 forbidden · WE007 not found
 */
export function fromPostgresError(e: { code?: string; message?: string; details?: string; hint?: string }): AppError | null {
  switch (e.code) {
    case "WE001": return errors.insufficientStock({ message: e.message, hint: e.hint });
    case "WE002": return errors.assetUnavailable({ message: e.message, hint: e.hint });
    case "WE003": return new AppError("INVALID_STATE_TRANSITION", e.message ?? "Invalid state transition", { hint: e.hint });
    case "WE004": return errors.documentImmutable(e.message);
    case "WE005": return errors.staffDoubleBooked({ message: e.message });
    case "WE006": return errors.forbidden(e.message);
    case "WE007": return new AppError("NOT_FOUND", e.message ?? "Not found");
    case "23505": return errors.conflict("A record with the same unique value already exists", { detail: e.details });
    case "23503": return errors.conflict("Referenced record does not exist or is still referenced", { detail: e.details });
    case "23514": return errors.validation("Database constraint violated", { detail: e.details, message: e.message });
    case "23P01": return errors.assetUnavailable({ detail: e.details });
    case "42501": return errors.forbidden("Row-level security denied this operation");
    case "P0001": return errors.conflict(e.message ?? "Operation rejected", { hint: e.hint });
    // invalid_parameter_value raised by the workflow functions (over-receipt, missing supplier…): the user can fix it.
    case "22023": return errors.validation(e.message ?? "Invalid value", { message: e.message });
    default: return null;
  }
}
