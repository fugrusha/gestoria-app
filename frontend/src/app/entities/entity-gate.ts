import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterOutlet } from '@angular/router';
import { EntityContext } from '../core/entity-context';
import { TranslatePipe } from '../core/translate.pipe';
import { CreateEntity } from './create-entity';

/**
 * Parent of every entity-scoped screen. Its children are only created once the
 * entity list has loaded and is non-empty, so no gasto or report request can be
 * issued before the user's entity is known, and the "create your first entity"
 * state appears only after a successful empty response, never while loading.
 */
@Component({
  selector: 'app-entity-gate',
  imports: [CreateEntity, MatButtonModule, MatProgressSpinnerModule, RouterOutlet, TranslatePipe],
  template: `
    @switch (entities.state()) {
      @case ('ready') {
        <router-outlet />
      }
      @case ('empty') {
        <app-create-entity [first]="true" />
      }
      @case ('error') {
        <div class="state">
          <p role="alert">{{ 'entity.loadError' | t }}</p>
          <button mat-flat-button type="button" (click)="entities.reload()">{{ 'common.retry' | t }}</button>
        </div>
      }
      @default {
        <div class="state"><mat-spinner diameter="40" /></div>
      }
    }
  `,
})
export class EntityGate {
  protected readonly entities = inject(EntityContext);
}
