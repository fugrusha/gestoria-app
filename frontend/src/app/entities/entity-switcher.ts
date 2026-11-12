import { Component, inject } from '@angular/core';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { EntityContext } from '../core/entity-context';
import { TranslatePipe } from '../core/translate.pipe';

/**
 * Shows the entity the app is working on (name and NIF, so two similar names are told apart),
 * switches between the user's entities, and links to adding another and to the settings of the active one.
 */
@Component({
  selector: 'app-entity-switcher',
  imports: [MatDividerModule, MatIconModule, MatMenuModule, RouterLink, TranslatePipe],
  template: `
    @if (entities.selected(); as selected) {
      <button
        type="button"
        class="switcher"
        [matMenuTriggerFor]="menu"
        [attr.aria-label]="'entity.switch.aria' | t: { name: selected.name, nif: selected.nif }"
      >
        <mat-icon>domain</mat-icon>
        <span class="text">
          <span class="name">{{ selected.name }}</span>
          <span class="nif mono">{{ selected.nif }}</span>
        </span>
        <mat-icon>unfold_more</mat-icon>
      </button>
      <mat-menu #menu="matMenu">
        @for (entity of entities.entities(); track entity.id) {
          <button
            mat-menu-item
            type="button"
            role="menuitemradio"
            [attr.aria-checked]="entity.id === selected.id"
            (click)="entities.select(entity.id)"
          >
            {{ entity.name }} <span class="mono">{{ entity.nif }}</span>
          </button>
        }
        <mat-divider />
        <a mat-menu-item routerLink="/entities/new"><mat-icon>add</mat-icon>{{ 'entity.add' | t }}</a>
        <a mat-menu-item routerLink="/ajustes"><mat-icon>settings</mat-icon>{{ 'entity.menu.settings' | t }}</a>
      </mat-menu>
    }
  `,
  styles: `
    .switcher {
      appearance: none;
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      min-height: 52px;
      padding: 6px 10px;
      border: 0;
      border-radius: var(--gs-radius-sm);
      background: var(--gs-primary-container);
      color: var(--gs-on-primary-container);
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    .switcher:hover {
      box-shadow: inset 0 0 0 999px color-mix(in srgb, currentColor 8%, transparent);
    }
    .text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .name {
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .nif {
      font-size: 0.75rem;
    }
    mat-icon {
      flex: none;
      font-size: 20px;
      width: 20px;
      height: 20px;
    }
  `,
})
export class EntitySwitcher {
  protected readonly entities = inject(EntityContext);
}
