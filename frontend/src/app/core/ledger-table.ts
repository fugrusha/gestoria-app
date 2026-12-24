import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, ParamMap, Params, Router } from '@angular/router';
import { ConfirmDialog } from './confirm-dialog';
import { formatDate } from './dates';
import { EntityContext } from './entity-context';
import { httpErrorMessage } from './http-error';
import { I18n, LOCALE_TAGS } from './i18n';
import { compareMoney } from './money';
import { MoneyPipe } from './money.pipe';
import { TranslatePipe } from './translate.pipe';

/**
 * One column of a ledger table. `header` is a translation key and `value` the text shown
 * (translate it there if it is a label). A `money` column is formatted to the cent from the
 * backend string, end-aligned and sorted exactly; a `date` column takes an ISO date, shows it
 * as DD/MM/YYYY and sorts chronologically. An empty value is a blank cell, read as "no data".
 */
export interface LedgerColumn<T> {
  key: string;
  header: string;
  value: (row: T) => string;
  kind?: 'money' | 'date';
}

type View = 'loading' | 'error' | 'not-found' | 'empty' | 'table';

/** How a cleared sort (the third click on a header) is written in the URL. */
const NO_DIRECTION = 'none';

/**
 * The list screen every ledger shares: page header with an add button, the loading /
 * error / not-found / empty / table states, a text filter, sortable columns, and edit
 * and delete buttons per row (and a copy button when `copyable`). A ledger supplies its rows, columns and
 * wording; opening its create / edit form (and reloading after a save) is up to the page, via `add`,
 * `edit` and `copy`. Deleting is handled here: confirm, `remove`, reload, and a snackbar on failure.
 */
@Component({
  selector: 'app-ledger-table',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSortModule,
    MatTableModule,
    MatTooltipModule,
    MoneyPipe,
    TranslatePipe,
  ],
  templateUrl: './ledger-table.html',
  styleUrl: './ledger-table.scss',
})
export class LedgerTable<T extends { id: string }> {
  private readonly entities = inject(EntityContext);
  private readonly i18n = inject(I18n);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  // Only a list that keeps its state in the address needs the router; the others are used (and tested) without one.
  private readonly router = inject(Router, { optional: true });
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly query = this.route
    ? toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap })
    : undefined;

  /** The rows' resource; this component reads its state and reloads it, but never creates it. */
  readonly list = input.required<HttpResourceRef<T[] | undefined>>();
  readonly columns = input.required<LedgerColumn<T>[]>();
  /** The fields the filter box matches against. */
  readonly searchText = input.required<(row: T) => string[]>();
  readonly defaultSort = input.required<Sort>();
  /** Performs the deletion once the user has confirmed. */
  readonly remove = input.required<(row: T) => Promise<void>>();

  /** Page heading, e.g. "Gastos". This and the other wording inputs arrive translated. */
  readonly title = input.required<string>();
  /** The ledger's noun, e.g. "gasto" / "gastos"; used in every message. */
  readonly singular = input.required<string>();
  readonly plural = input.required<string>();
  readonly filterPlaceholder = input.required<string>();
  /** Names a row for assistive tech, e.g. "gasto from Landlord SL" (read after "Edit" / "Delete"). */
  readonly rowLabel = input.required<(row: T) => string>();
  /** Shown under the heading, e.g. the official name of the book. */
  readonly lede = input('');
  readonly deleteMessage = input.required<(row: T) => string>();
  /** Translation keys that replace the backend's own message when deleting fails with these HTTP statuses. */
  readonly deleteErrors = input<Record<number, string>>({});

  /**
   * Keep the filter and the sort in the page's query (`q`, `sort`, `dir`), so a screen reached from
   * a row (and left again with Back, Cancel or a save) shows the list as it was left, and a link
   * carries the view. Off by default: a ledger whose forms are dialogs has nothing to come back to.
   */
  readonly urlState = input(false);

  /**
   * The ledger's noun is feminine in Spanish ("cuenta bancaria"), so the two messages that agree with it
   * ("primer" / "Ningún") use their feminine wording. English is the same either way.
   */
  readonly feminine = input(false);

  /** Offer a Copy button on each row (between edit and delete). Only ingresos and gastos use it. */
  readonly copyable = input(false);

  /** Rows that may be deleted; the others get no delete button (an issued invoice is kept). */
  readonly deletable = input<(row: T) => boolean>(() => true);

  readonly add = output<void>();
  readonly edit = output<T>();
  // eslint-disable-next-line @angular-eslint/no-output-native -- renaming it would change the component's interface
  readonly copy = output<T>();

  protected readonly filter = signal('');
  private readonly chosenSort = signal<Sort | undefined>(undefined);
  protected readonly sort = computed(() => this.chosenSort() ?? this.defaultSort());

  constructor() {
    // The URL is read when the list opens and whenever it changes from outside (the back button, a link);
    // typing and sorting write it back with `replaceUrl`, so they never fill the history. Each side only acts
    // when the other differs, which is what stops the two effects from chasing each other.
    effect(() => {
      const params = this.urlState() ? this.query?.() : undefined;
      if (!params) {
        return;
      }
      const q = params.get('q') ?? '';
      const sort = this.sortFromQuery(params);
      untracked(() => {
        if (this.filter() !== q) {
          this.filter.set(q);
        }
        if (!this.sameSort(this.chosenSort(), sort)) {
          this.chosenSort.set(sort);
        }
      });
    });
    effect(() => {
      if (!this.urlState() || !this.router || !this.route || !this.query) {
        return;
      }
      const { router, route, query } = { router: this.router, route: this.route, query: this.query };
      const wanted = this.queryFromState(this.filter(), this.sort());
      untracked(() => {
        const current = query();
        if (['q', 'sort', 'dir'].every((key) => (wanted[key] ?? null) === current.get(key))) {
          return;
        }
        void router.navigate([], { relativeTo: route, queryParams: wanted, queryParamsHandling: 'merge', replaceUrl: true });
      });
    });
  }

  protected readonly displayedColumns = computed(() => [...this.columns().map((column) => column.key), 'actions']);

  private readonly all = computed<T[]>(() => {
    const list = this.list();
    return list.hasValue() ? list.value() : [];
  });

  /** What the screen shows. Loading and failure are never presented as an empty list. */
  protected readonly view = computed<View>(() => {
    const list = this.list();
    switch (list.status()) {
      case 'idle':
      case 'loading':
        return 'loading';
      case 'error':
        return this.isNotFound(list.error()) ? 'not-found' : 'error';
      default:
        return this.all().length === 0 ? 'empty' : 'table';
    }
  });

  protected readonly rows = computed(() => {
    const needle = this.filter().trim().toLowerCase();
    const search = this.searchText();
    const matching = needle ? this.all().filter((row) => search(row).join(' ').toLowerCase().includes(needle)) : this.all();
    return this.sorted(matching, this.sort());
  });

  protected onFilter(event: Event): void {
    this.filter.set((event.target as HTMLInputElement).value);
  }

  protected onSort(sort: Sort): void {
    this.chosenSort.set(sort);
  }

  /** The sort the query asks for; undefined (the default sort) for no sort, an unknown column or an unknown direction. */
  private sortFromQuery(params: ParamMap): Sort | undefined {
    const active = params.get('sort');
    if (active === null || !this.columns().some((column) => column.key === active)) {
      return undefined;
    }
    const dir = params.get('dir') ?? 'asc';
    if (dir !== 'asc' && dir !== 'desc' && dir !== NO_DIRECTION) {
      return undefined;
    }
    const direction = dir === NO_DIRECTION ? '' : dir;
    const sort: Sort = { active, direction };
    return this.sameSort(sort, this.defaultSort()) ? undefined : sort;
  }

  /** The query for a state: a null value removes the parameter, and the default sort writes nothing. */
  private queryFromState(filter: string, sort: Sort): Params {
    const isDefault = this.sameSort(sort, this.defaultSort());
    return {
      q: filter === '' ? null : filter,
      sort: isDefault ? null : sort.active,
      dir: isDefault ? null : sort.direction === '' ? NO_DIRECTION : sort.direction,
    };
  }

  private sameSort(a: Sort | undefined, b: Sort | undefined): boolean {
    return a === b || (a !== undefined && b !== undefined && a.active === b.active && a.direction === b.direction);
  }

  private sorted(rows: T[], { active, direction }: Sort): T[] {
    const column = this.columns().find((candidate) => candidate.key === active);
    if (!column || direction === '') {
      return rows;
    }
    const sign = direction === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => sign * this.compare(column, a, b));
  }

  /**
   * Ordering only: amounts are compared exactly as cents, never summed or rounded, so the figures
   * stay the backend's. ISO dates order as text; labels in the current language's collation.
   */
  private compare(column: LedgerColumn<T>, a: T, b: T): number {
    const left = column.value(a);
    const right = column.value(b);
    if (column.kind === 'money') {
      return compareMoney(left, right) ?? 0;
    }
    return column.kind === 'date' ? left.localeCompare(right) : left.localeCompare(right, LOCALE_TAGS[this.i18n.locale()]);
  }

  protected readonly formatDate = formatDate;

  private isNotFound(error: unknown): boolean {
    return error instanceof HttpErrorResponse && error.status === 404;
  }

  protected confirmDelete(row: T): void {
    this.dialog
      .open<ConfirmDialog, unknown, boolean>(ConfirmDialog, {
        data: {
          title: this.i18n.t('ledger.deleteTitle', { singular: this.singular() }),
          message: this.deleteMessage()(row),
          confirmLabel: this.i18n.t('ledger.deleteConfirm'),
          danger: true,
        },
      })
      .afterClosed()
      .subscribe(async (confirmed) => {
        if (!confirmed) {
          return;
        }
        try {
          await this.remove()(row);
          this.list().reload();
        } catch (failure) {
          this.snackBar.open(httpErrorMessage(failure, this.i18n.t, this.deleteErrors()), this.i18n.t('common.dismiss'), {
            duration: 8000,
          });
        }
      });
  }

  protected retry(): void {
    this.list().reload();
  }

  protected reloadEntities(): void {
    this.entities.reload();
  }
}
