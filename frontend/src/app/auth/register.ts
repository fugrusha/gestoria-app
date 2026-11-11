import { Component, inject, signal } from '@angular/core';
import { email, form, FormField, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { DYNAMIC_SUBSCRIPT } from '../core/form-field-defaults';
import { AuthService } from '../core/auth';
import { httpErrorMessage } from '../core/http-error';
import { I18n } from '../core/i18n';
import { TranslatePipe } from '../core/translate.pipe';

@Component({
  selector: 'app-register',
  imports: [FormField, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule, RouterLink, TranslatePipe],
  providers: [DYNAMIC_SUBSCRIPT],
  templateUrl: './register.html',
  styleUrl: './auth-card.scss',
})
export class Register {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18n);

  private readonly model = signal({ fullName: '', email: '', password: '' });
  protected readonly registerForm = form(this.model, (path) => {
    required(path.email, { message: 'auth.error.emailRequired' });
    email(path.email, { message: 'auth.error.emailInvalid' });
    required(path.password, { message: 'auth.error.passwordRequired' });
  });

  protected readonly error = signal('');
  protected readonly submitting = signal(false);

  protected onSubmit(event: Event): void {
    event.preventDefault();
    void submit(this.registerForm, async () => {
      this.error.set('');
      this.submitting.set(true);
      try {
        const { fullName, email, password } = this.model();
        await this.auth.register({ email, password, full_name: fullName.trim() || undefined });
        await this.router.navigateByUrl('/');
      } catch (failure) {
        this.error.set(httpErrorMessage(failure, this.i18n.t, { 409: 'auth.register.taken' }));
      } finally {
        this.submitting.set(false);
      }
    });
  }
}
