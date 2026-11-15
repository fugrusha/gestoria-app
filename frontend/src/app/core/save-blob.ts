import { InjectionToken } from '@angular/core';
import { REVOKE_AFTER_MS } from './open-blob';

/**
 * Saves a file under a name through the browser's download, then frees its object URL. The download
 * starts when the link is clicked, so the URL only needs to live a little longer than that. The app
 * fetches the file itself because a plain link would not carry the bearer token.
 */
export function saveBlobAs(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}

/** Injectable so a spec can stand in for the browser's download. */
export const SAVE_BLOB = new InjectionToken<(blob: Blob, name: string) => void>('SAVE_BLOB', {
  factory: () => saveBlobAs,
});
