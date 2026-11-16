import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { computed, effect, inject, linkedSignal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { EntityContext } from './entity-context';
import { UnsavedChangesPage } from './unsaved-changes';

/** What a form page shows: the row loading, gone, failing to load, or the form itself. */
export type LedgerFormView = 'loading' | 'not-found' | 'error' | 'ready';

/**
 * The part of an ingreso or gasto form page that does not depend on the ledger: the optional `:id` of the
 * route, the entity it belongs to, which of loading / not found / error / form to show, going back to the
 * list (with the list's filter and sort still in the address), the guard against losing typed input, and
 * leaving when the selected legal entity changes. A ledger's page supplies the row's resource, the list's
 * path and whether its form holds changes.
 *
 * Every field here is read lazily by the subclass or by an effect, so a subclass may declare its own
 * fields after calling `super()`.
 */
export abstract class LedgerFormPage<Read extends { id: string }> implements UnsavedChangesPage {
  protected readonly entities = inject(EntityContext);
  protected readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** The ledger's list, e.g. `/ingresos`: where a save, a cancel and an entity switch go. */
  protected abstract readonly listPath: string;
  /** The stored row of the edit page, idle on the create page. Made by the ledger from `CrudData.item`. */
  protected abstract readonly item: HttpResourceRef<Read | undefined>;
  /** Whether the form holds something the user did and would lose. */
  protected abstract hasChanges(): boolean;

  /** Absent on the create page (`/nuevo`). */
  protected readonly id = toSignal(this.route.paramMap.pipe(map((params) => params.get('id') ?? undefined)), {
    initialValue: this.route.snapshot.paramMap.get('id') ?? undefined,
  });
  private readonly selectedId = computed(() => this.entities.selected()?.id);
  /**
   * The entity the page was opened under, and the one its row is loaded from and saved to. A switch of the
   * selected entity does not move the page to the other one: it leaves (see the constructor).
   */
  protected readonly entityId = linkedSignal<string | undefined, string | undefined>({
    source: this.selectedId,
    computation: (selected, previous) => previous?.value ?? selected,
  });
  protected readonly editing = computed(() => this.id() !== undefined);

  /** The stored row, once loaded. */
  protected readonly row = computed(() => (this.editing() && this.item.hasValue() ? this.item.value() : undefined));

  protected readonly view = computed<LedgerFormView>(() => {
    if (this.entityId() === undefined) {
      return 'loading';
    }
    if (!this.editing()) {
      return 'ready';
    }
    switch (this.item.status()) {
      case 'idle':
      case 'loading':
        return 'loading';
      case 'error':
        // a row of another entity answers 404 and a malformed id 422; neither is something to retry
        return notFound(this.item.error()) ? 'not-found' : 'error';
      default:
        // 'reloading' after a failed load has no row yet; only a row makes the form
        return this.item.hasValue() ? 'ready' : 'loading';
    }
  });

  /** Set before every deliberate way out (a save, an entity switch), so the guard lets it through. */
  private leaving = false;

  constructor() {
    // The row belongs to the entity it was opened under, and the backend answers 404 for it under another.
    // Typed input cannot be saved under the new entity either, so the page goes back to the list without asking.
    effect(() => {
      const selected = this.selectedId();
      untracked(() => {
        const openedUnder = this.entityId();
        if (openedUnder !== undefined && selected !== undefined && selected !== openedUnder) {
          this.leaving = true;
          void this.router.navigate([this.listPath], { replaceUrl: true });
        }
      });
    });
  }

  canLeave(): boolean {
    return this.leaving || !this.hasChanges();
  }

  /** After a save: back to the list, which fetches its rows afresh, with the filter and sort it had. */
  protected onSaved(): void {
    this.leaving = true;
    void this.router.navigate([this.listPath], { queryParamsHandling: 'preserve' });
  }

  /** Cancel is a navigation like any other, so the guard asks first when there is something to lose. */
  protected onCancelled(): void {
    void this.router.navigate([this.listPath], { queryParamsHandling: 'preserve' });
  }

  protected retry(): void {
    this.item.reload();
  }
}

function notFound(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 404 || error.status === 422);
}
