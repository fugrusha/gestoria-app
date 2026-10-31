import { HttpErrorResponse } from '@angular/common/http';
import type { Translate } from './i18n';

interface ValidationDetail {
  loc?: unknown[];
  msg?: unknown;
}

/**
 * A user-facing message for a failed API call, in the language of `t` (pass `I18n.t`).
 * `byStatus` overrides the message for specific statuses (for example 401 on sign-in) with
 * a translation key; otherwise the backend's own `detail` is shown as sent, including
 * FastAPI's 422 field list.
 */
export function httpErrorMessage(error: unknown, t: Translate, byStatus: Record<number, string> = {}): string {
  if (!(error instanceof HttpErrorResponse)) {
    return t('error.generic');
  }
  if (error.status === 0) {
    return t('error.offline');
  }
  const override = byStatus[error.status];
  if (override !== undefined) {
    return t(override);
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
  return t('error.status', { status: error.status });
}
