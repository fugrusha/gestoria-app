import { HttpErrorResponse } from '@angular/common/http';

interface ValidationDetail {
  loc?: unknown[];
  msg?: unknown;
}

/**
 * A user-facing message for a failed API call. `byStatus` overrides the message
 * for specific statuses (for example 401 on sign-in); otherwise the backend's
 * own `detail` is shown, including FastAPI's 422 field list.
 */
export function httpErrorMessage(error: unknown, byStatus: Record<number, string> = {}): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Something went wrong. Please try again.';
  }
  if (error.status === 0) {
    return 'Cannot reach the server. Check your connection and try again.';
  }
  const override = byStatus[error.status];
  if (override !== undefined) {
    return override;
  }

  const detail: unknown = error.error?.detail;
  if (typeof detail === 'string') {
    return detail;
  }
  if (Array.isArray(detail)) {
    const messages = (detail as ValidationDetail[])
      .filter((item) => typeof item.msg === 'string')
      .map((item) => {
        const field = item.loc?.filter((part) => typeof part === 'string' && part !== 'body').at(-1);
        return typeof field === 'string' ? `${field}: ${item.msg}` : String(item.msg);
      });
    if (messages.length > 0) {
      return messages.join('; ');
    }
  }
  return `The server returned an error (${error.status}).`;
}
