import { InjectionToken } from '@angular/core';

/** How long a blob URL stays valid after its tab opens; the tab has long finished loading it by then. */
export const REVOKE_AFTER_MS = 60_000;

/**
 * Shows a document in a new browser tab and frees its object URL afterwards. Returns false when the
 * browser refused to open the tab (a blocked pop-up), so the caller can say so. A plain link cannot do
 * this for the PDF: it would not carry the bearer token, so the app fetches the file itself.
 */
export function openBlobInNewTab(blob: Blob): boolean {
  const url = URL.createObjectURL(blob);
  const tab = window.open(url, '_blank');
  if (tab === null) {
    URL.revokeObjectURL(url);
    return false;
  }
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
  return true;
}

/** Injectable so a spec can stand in for the browser's tab. */
export const OPEN_BLOB = new InjectionToken<(blob: Blob) => boolean>('OPEN_BLOB', { factory: () => openBlobInNewTab });
