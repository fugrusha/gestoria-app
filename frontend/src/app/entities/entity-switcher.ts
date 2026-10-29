import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { EntityContext } from '../core/entity-context';

/** Lists the user's legal entities, switches between them, and links to adding another. */
@Component({
  selector: 'app-entity-switcher',
  imports: [MatButtonModule, MatDividerModule, MatMenuModule, RouterLink],
  template: `
    @if (entities.selected(); as selected) {
      <button mat-button type="button" class="switcher" [matMenuTriggerFor]="menu" aria-label="Switch legal entity">
        {{ selected.name }} <span aria-hidden="true">&#9662;</span>
      </button>
      <mat-menu #menu="matMenu">
        @for (entity of entities.entities(); track entity.id) {
          <button mat-menu-item type="button" (click)="entities.select(entity.id)" [attr.aria-current]="entity.id === selected.id">
            {{ entity.name }}
          </button>
        }
        <mat-divider />
        <a mat-menu-item routerLink="/entities/new">Add legal entity</a>
      </mat-menu>
    }
  `,
})
export class EntitySwitcher {
  protected readonly entities = inject(EntityContext);
}
