import { ApiError } from '../api/client';

/** Returns true when an ApiError represents a network timeout/offline or 5xx response. */
export function isTransientApiError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 0 || err.status === 408 || err.status >= 500);
}

/** Returns true for offline queue retries: transient ApiError or non-ApiError transport failures. */
export function isTransientError(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status === 0 || err.status === 408 || err.status >= 500;
  }
  return true;
}
