import { Component, inject, input, signal } from '@angular/core';
import { form, FormField, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { EntityContext, LegalEntityCreate } from '../core/entity-context';
import { httpErrorMessage } from '../core/http-error';

@Component({
  selector: 'app-create-entity',
  imports: [FormField, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule],
  templateUrl: './create-entity.html',
  styleUrl: './create-entity.scss',
})
export class CreateEntity {
  private readonly entities = inject(EntityContext);
  private readonly router = inject(Router);

  /** True when shown because the user has no entity yet, rather than to add another. */
  readonly first = input(false);

  private readonly model = signal({ name: '', nif: '', cnaeCode: '', iaeEpigrafe: '' });
  protected readonly entityForm = form(this.model, (path) => {
    required(path.name, { message: 'Name is required' });
    required(path.nif, { message: 'NIF is required' });
  });

  protected readonly error = signal('');
  protected readonly submitting = signal(false);

  protected onSubmit(event: Event): void {
    event.preventDefault();
    void submit(this.entityForm, async () => {
      this.error.set('');
      this.submitting.set(true);
      try {
        await this.entities.create(this.payload());
        await this.router.navigateByUrl('/');
      } catch (failure) {
        this.error.set(httpErrorMessage(failure));
      } finally {
        this.submitting.set(false);
      }
    });
  }

  /** Only what the user filled in: the backend supplies the IVA and IRPF regime defaults. */
  private payload(): LegalEntityCreate {
    const { name, nif, cnaeCode, iaeEpigrafe } = this.model();
    return {
      name: name.trim(),
      nif: nif.trim(),
      ...(cnaeCode.trim() && { cnae_code: cnaeCode.trim() }),
      ...(iaeEpigrafe.trim() && { iae_epigrafe: iaeEpigrafe.trim() }),
    };
  }
}
