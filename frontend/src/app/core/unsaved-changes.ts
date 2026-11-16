import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CanDeactivateFn } from '@angular/router';
import { map } from 'rxjs';
import { ConfirmDialog, ConfirmDialogData } from './confirm-dialog';
import { I18n } from './i18n';

/** A routed page that can lose the user's input by being left. */
export interface UnsavedChangesPage {
  /** True when leaving costs nothing: nothing was changed, or the page is leaving on purpose (a save, an entity switch). */
  canLeave(): boolean;
}

/**
 * `canDeactivate` guard for form pages. Leaves at once when the page has nothing to lose and
 * otherwise asks through the shared confirmation (Cancel is focused, the confirm button says
 * "Leave"). Declining keeps the page, and the input, where it is.
 */
export const unsavedChangesGuard: CanDeactivateFn<UnsavedChangesPage> = (page) => {
  if (page.canLeave()) {
    return true;
  }
  const i18n = inject(I18n);
  return inject(MatDialog)
    .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        title: i18n.t('ledger.form.leave.title'),
        message: i18n.t('ledger.form.leave.message'),
        confirmLabel: i18n.t('ledger.form.leave.confirm'),
      },
    })
    .afterClosed()
    .pipe(map((confirmed) => confirmed === true));
};
