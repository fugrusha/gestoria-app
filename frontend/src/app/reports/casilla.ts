import { Component, input } from '@angular/core';
import { TranslatePipe } from '../core/translate.pipe';
import { Box, Boxes } from './casillas';

/**
 * The casilla(s) of a figure, as visible text: `[01]` in the monospace `.casilla` style, with a
 * visually hidden "Casilla 01" before it so a screen reader says the word, not the brackets. Plain
 * text (no tooltip, no colour alone), so it is selectable, works on touch and needs no hover.
 * Nothing renders for an empty or missing list.
 */
@Component({
  selector: 'app-casilla',
  imports: [TranslatePipe],
  template: `@for (box of list(); track box) {<span class="casilla mono"
      ><span class="visually-hidden">{{ 'report.casilla' | t: { box } }} </span
      ><span aria-hidden="true">[{{ box }}]</span></span
    >}`,
  styles: `
    :host {
      display: inline-flex;
      gap: 6px;
    }

    .casilla {
      color: var(--gs-text-2);
      font-weight: 400;
    }
  `,
})
export class Casilla {
  readonly boxes = input<Box | Boxes | undefined>(undefined);

  protected list(): readonly Box[] {
    const boxes = this.boxes();
    if (boxes === undefined) {
      return [];
    }
    return typeof boxes === 'object' ? boxes : [boxes];
  }
}
