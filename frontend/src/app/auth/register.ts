import { Component, inject, signal } from '@angular/core';
import { email, form, FormField, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth';
import { httpErrorMessage } from '../core/http-error';

@Component({
  selector: 'app-register',
  imports: [FormField, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule, RouterLink],
  templateUrl: './register.html',
  styleUrl: './auth-card.scss',
})
export class Register {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  private readonly model = signal({ fullName: '', email: '', password: '' });
  protected readonly registerForm = form(this.model, (path) => {
    required(path.email, { message: 'Email is required' });
    email(path.email, { message: 'Enter a valid email address' });
    required(path.password, { message: 'Password is required' });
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
        this.error.set(httpErrorMessage(failure, { 409: 'That email is already registered' }));
      } finally {
        this.submitting.set(false);
      }
    });
  }
}
