import { Component, inject, linkedSignal, signal } from '@angular/core';
import { form, FormField, PathKind, required, SchemaPath, SchemaPathRules, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { EntityContext, LegalEntity, LegalEntityUpdate } from '../core/entity-context';
import { DYNAMIC_SUBSCRIPT } from '../core/form-field-defaults';
import { httpErrorMessage } from '../core/http-error';
import { I18n } from '../core/i18n';
import { TranslatePipe } from '../core/translate.pipe';
import { DeleteEntityDialog, DeleteEntityDialogData } from './delete-entity-dialog';

/** What the form holds: every field as the text typed, empty when the entity has no value. */
function toModel(entity: LegalEntity | undefined) {
  return {
    name: entity?.name ?? '',
    nif: entity?.nif ?? '',
    cnaeCode: entity?.cnae_code ?? '',
    iaeEpigrafe: entity?.iae_epigrafe ?? '',
    activityCode: entity?.activity_code ?? '',
    activityType: entity?.activity_type ?? '',
    address: entity?.address ?? '',
    email: entity?.email ?? '',
    phone: entity?.phone ?? '',
    iban: entity?.iban ?? '',
  };
}

/**
 * `required` accepts spaces, but the text is trimmed before it is sent, so a field of only spaces would arrive
 * empty. The empty case is left to `required`.
 */
function notBlank<K extends PathKind>(path: SchemaPath<string, SchemaPathRules.Supported, K>, message: string): void {
  validate(path, ({ value }) => (value() !== '' && value().trim() === '' ? { kind: 'required', message } : undefined));
}

/**
 * Settings of the selected legal entity: its identity and the details printed on invoices. The IVA and
 * IRPF regimes are stored but nothing reads them, so they are neither shown nor sent. Rendered under
 * `EntityGate`, so an entity is always selected.
 */
@Component({
  selector: 'app-entity-settings',
  imports: [FormField, MatButtonModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  providers: [DYNAMIC_SUBSCRIPT],
  templateUrl: './entity-settings.html',
  styleUrl: './entity-settings.scss',
})
export class EntitySettings {
  protected readonly entities = inject(EntityContext);
  private readonly i18n = inject(I18n);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

  // Refilled whenever the selected entity changes: switching entity, or a save replacing it with the stored values.
  private readonly model = linkedSignal(() => toModel(this.entities.selected()));
  protected readonly settingsForm = form(this.model, (path) => {
    required(path.name, { message: 'entity.error.nameRequired' });
    notBlank(path.name, 'entity.error.nameRequired');
    required(path.nif, { message: 'entity.error.nifRequired' });
    notBlank(path.nif, 'entity.error.nifRequired');
  });

  // The outcome of the last save belongs to one entity: switching to another clears it.
  private readonly entityId = () => this.entities.selected()?.id;
  protected readonly saved = linkedSignal<string | undefined, boolean>({ source: this.entityId, computation: () => false });
  protected readonly error = linkedSignal<string | undefined, string>({ source: this.entityId, computation: () => '' });
  protected readonly submitting = signal(false);

  protected onSubmit(event: Event): void {
    event.preventDefault();
    const id = this.entityId();
    if (id === undefined) {
      return;
    }
    void submit(this.settingsForm, async () => {
      this.error.set('');
      this.saved.set(false);
      this.submitting.set(true);
      try {
        await this.entities.update(id, this.changes());
        this.saved.set(true);
      } catch (failure) {
        // stay as it is, with the user's input intact
        this.error.set(httpErrorMessage(failure, this.i18n.t));
      } finally {
        this.submitting.set(false);
      }
    });
  }

  /**
   * Opens the typed confirmation for the selected entity. Once it is deleted this page has nothing to show:
   * it would otherwise carry on with another entity's settings, so the user is taken to the gastos of the
   * entity that is selected now (or to the create-your-first-entity state, which the gate shows by itself).
   */
  protected async confirmDelete(): Promise<void> {
    const entity = this.entities.selected();
    if (entity === undefined) {
      return;
    }
    const dialog = this.dialog.open<DeleteEntityDialog, DeleteEntityDialogData, boolean>(DeleteEntityDialog, {
      data: { entity },
      width: '480px',
      maxWidth: '95vw',
    });
    if (await firstValueFrom(dialog.afterClosed())) {
      await this.router.navigateByUrl('/gastos');
    }
  }

  /** Every editable field; an emptied optional one is sent as null so it is cleared. No regime fields. */
  private changes(): LegalEntityUpdate {
    const form = this.model();
    return {
      name: form.name.trim(),
      nif: form.nif.trim(),
      cnae_code: form.cnaeCode.trim() || null,
      iae_epigrafe: form.iaeEpigrafe.trim() || null,
      activity_code: form.activityCode.trim() || null,
      activity_type: form.activityType.trim() || null,
      address: form.address.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      iban: form.iban.trim() || null,
    };
  }
}
