import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterOutlet } from '@angular/router';
import { EntityContext } from '../core/entity-context';
import { CreateEntity } from './create-entity';

/**
 * Parent of every entity-scoped screen. Its children are only created once the
 * entity list has loaded and is non-empty, so no gasto or report request can be
 * issued before the user's entity is known, and the "create your first entity"
 * state appears only after a successful empty response, never while loading.
 */
@Component({
  selector: 'app-entity-gate',
  imports: [CreateEntity, MatButtonModule, MatProgressSpinnerModule, RouterOutlet],
  template: `
    @switch (entities.state()) {
      @case ('ready') {
        <router-outlet />
      }
      @case ('empty') {
        <app-create-entity [first]="true" />
      }
      @case ('error') {
        <div class="gate-message">
          <p role="alert">Your legal entities could not be loaded.</p>
          <button mat-flat-button type="button" (click)="entities.reload()">Retry</button>
        </div>
      }
      @default {
        <div class="gate-message"><mat-spinner diameter="40" /></div>
      }
    }
  `,
  styles: `
    .gate-message {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      padding: 48px 0;
    }
  `,
})
export class EntityGate {
  protected readonly entities = inject(EntityContext);
}
