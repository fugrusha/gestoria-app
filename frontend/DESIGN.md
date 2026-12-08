# Gestorito design system

The rules the frontend follows. The full visual reference (boards for colour, type, components,
patterns, content and the a11y/i18n checklist) is the "Gestorito design system" canvas on claude.ai.

## Foundations

All tokens live in `src/styles.scss` as `--gs-*` custom properties on `:root`, written with
`light-dark()` so they follow the OS colour scheme. Angular Material's `--mat-sys-*` system tokens
are mapped onto them in the same file (`mat.theme(..., $overrides)`), so Material components and
our own markup share one palette. Never hard-code a colour in a component: use a `--gs-*` token.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--gs-bg` | #F6F7F8 | #0F1215 | Page background |
| `--gs-surface` / `-2` / `-3` | #FFFFFF / #F0F2F4 / #E6E9ED | #161A1E / #1C2126 / #242A30 | Cards, table headers, hover |
| `--gs-text` / `-2` / `-3` | #15191E / #46505A / #5F6872 | #E6E9EC / #B9C1C9 / #9AA3AC | Body, secondary, captions |
| `--gs-outline` / `-variant` | #7A848E / #D5DAE0 | #7D8791 / #343B42 | Control borders / dividers |
| `--gs-primary` (+ `on-`, `-container`) | #1D4F7A | #9CC3EA | Actions, current nav item |
| `--gs-focus` | #2F6FB3 | #8AB8F0 | 2px focus ring, everywhere |
| `--gs-inflow` / `--gs-outflow` | #0A6151 / #A8401A | #6CCFBA / #F4A27A | Money in / out (never the only cue) |
| `--gs-warning`, `--gs-error`, `--gs-success`, `--gs-info` (+ `-container`) | | | Notices and states |

- Radius: `--gs-radius-xs` 4, `-sm` 8, `-md` 12, `-lg` 16, `-full`. Spacing is a 4px scale.
- Motion: 100 / 200 / 250 ms, `--gs-easing`; all motion is cut under `prefers-reduced-motion`.
- Type: IBM Plex Sans for everything; IBM Plex Mono (`.mono`) for identifiers read character by
  character (NIF, invoice numbers, casillas). Amounts, dates and counts use `.num` (tabular figures).
- Icons: Material Symbols Outlined through `<mat-icon>`; decorative icons stay `aria-hidden`.

Global utilities in `styles.scss`: `.num`, `.mono`, `.visually-hidden`, `.page-header`, `.state`,
`.notice` (`info` / `warning` / `error`), `.form-error`, `.field-grid`, `.figures`, `.danger`.

## Languages

- Spanish is the default; English is the alternative. The choice is stored per browser
  (`gestoria.locale`) and sets `<html lang>`.
- Every UI string is a key in `src/app/core/i18n-es.ts` (the reference) and `i18n-en.ts`. The English
  catalogue is typed against the Spanish one, so a missing key fails the build.
- Templates use the `t` pipe: `{{ 'ledger.add' | t: { singular } }}`. Code uses `I18n.t`.
  Placeholders are `{{name}}`; plural forms are `key.one` / `key.other`, picked by a numeric `count`.
- Validation messages are keys and are translated where they are shown (`errors()[0].message | t`).
- The catalogues are flat key/value maps with Transloco-style placeholders, so they can move to
  Transloco unchanged if runtime loading or lazy catalogues are ever needed.
- Register: tú in Spanish. Fiscal terms stay in Spanish in both languages (IVA, IRPF, Modelo,
  casilla, autónomo, the Modelo figure names), glossed in English where a reader needs it.

## Numbers and dates

- Money is a decimal string end to end: format by string, never through `Number`/`parseFloat`.
  `formatMoney` / the `money` pipe group thousands in both languages, four-digit amounts included:
  es `1.234,56`, en `1,234.56`. `| money: true` adds the euro sign: es `1.234,56 €`, en `€1,234.56`.
- Negative amounts use a true minus sign (U+2212). A negative zero shows as zero.
- Percentages: es `21 %` (non-breaking space), en `21%` (`formatPercent`).
- Dates: DD/MM/YYYY in both languages (`formatDate`, by string, no time-zone shift). Ranges are
  written in words: "Del 01/07/2026 al 30/09/2026", "01/07/2026 to 30/09/2026".
- Amounts copied for the Sede Electrónica use `formatAeat`: `1618,51` (no grouping).
- Table columns carry the unit in the header ("Base imponible (€)") and plain figures in the cells;
  totals carry the euro sign. An empty value is a blank cell with a hidden "sin datos".

## Shell

- From 1024px: a side navigation that is always open, with the entity switcher (name and NIF) on
  top, five groups of links, each under its own flat heading: Libros (Gastos, Ingresos, Bienes de
  inversión, Contactos), then the modelos by tax: IRPF (130), IVA (303, 390) and Operaciones
  intracomunitarias (349), and last Exportar (Libro registro and Importar libro registro). A group keeps its heading when it has a single link. The language and
  sign-out sit at the bottom.
- Below 1024px: a top bar with a menu button that opens the same navigation as a drawer.
- Signed out: a top bar with the name and the language switcher only.
- A "Saltar al contenido" skip link is the first focusable element.

## Components and patterns

- **Ledger list** (`LedgerTable`): page heading with the primary "Añadir …" button, search field
  with a live count, sortable columns (headers never wrap; amount headers align with their figures),
  icon buttons for edit, copy (ingresos and gastos only: `copyable`, `content_copy`, between edit and delete) and
  delete with the row named in their label. Loading, error, not-found and
  empty states are never shown as an empty list. Below 600px each row becomes a labelled card.
- **Create / edit dialog**: two-column `.field-grid` (one column on phones); fields left empty for a
  backend default say so in a hint; the submission error stays in the dialog with the input intact.
- **Create / edit form page** (ingresos and gastos, whose forms outgrew a dialog): a single column up to about
  880px (`LedgerFormFrame`) holding the same two-column `.field-grid`, one column below 600px; a back link to the
  list above the `h1`, then the form, then the invoice actions and the submission error, then Save and Cancel at the
  end of the form, right-aligned and not sticky (a sticky bar would be a new way to cover a field, so the page
  scrolls). A copy (`/nuevo?copy=<id>`) is the same page with the title "Copiar ingreso" / "Copiar gasto". The edit page
  has a Copy button, a secondary `mat-stroked-button` with the `content_copy` icon: beside the PDF button in an
  ingreso's invoice actions, and alone in a section of its own above the error in a gasto; it is never disabled, since it
  copies what is stored and leaving with typed changes asks first. The error stays on the page with the input intact. Loading, not-found and error replace the form and are
  never shown as an empty form. Leaving with unsaved changes asks through the confirmation (Cancel focused, confirm
  "Leave"); a change of legal entity returns to the list without asking.
- **Confirmation**: Cancel is focused; a destructive confirm uses `.danger`.
- **Period selector**: tax year as a select, quarter as four toggles (1T to 4T / Q1 to Q4).
- **Tax report**: scope and "draft" notice first; the Modelo 303 result comes first, once, in a card
  with its outcome (A ingresar / A compensar / Sin importe), the casilla [71], the amount with the
  euro sign and a "Copiar importe" button; the IVA table follows without repeating the resultado.
- **Import report** (`libro-registro-import-view`): the destination entity and the new-entity advice first, then
  the file choice, the counts per sheet, errors, warnings and the reconciliation per quarter; Import is disabled while
  errors are listed, with the reason beside it. A table wider than the screen sits in a `.scroll` region (focusable, with
  a label) instead of being clipped, and below 600px an issues table (errors, warnings) becomes cards of where, entry and
  reason.
- **Casilla**: the AEAT box a figure goes into, as visible text `[NN]` (monospace, `--gs-text-2`) before the amount
  (a narrow column in the 130, inside the cell in the IVA tables), with a visually hidden "Casilla NN" so a screen
  reader says it; never a tooltip or colour alone. Show one only where `ai-docs/casilla-research.md` verifies it
  for exactly that figure; the numbers live in `reports/casillas.ts`.
- Snackbars only for failures and effects the user cannot see (a failed delete, a failed copy).
  A successful copy is announced inline through a status region.

## Accessibility (WCAG 2.2 AA)

- Text contrast at least 4.5:1, controls and focus rings at least 3:1, in both colour schemes.
- Every focused control shows the 2px `--gs-focus` ring (`mat.strong-focus-indicators` for Material).
- Targets are at least 44px high in the navigation and 40px elsewhere.
- Colour is never the only signal: outcomes and states are also written out.
- Icon-only buttons have an accessible name; errors use `role="alert"`, live counts and copy
  feedback use polite live regions.

## Checking the UI in a browser

The Vitest suite runs in jsdom, which has no layout, so overlap, clipping and scrolling are only
visible in a real browser. The repo registers the Playwright MCP server in `.mcp.json` (approve it
the first time Claude Code asks), so an agent can drive the running app.

- Start `make db`, `make api` and `make web`, then open `http://localhost:4200`. Google sign-in
  requires `GOOGLE_CLIENT_ID`, the exact dev origin (`http://localhost:4200`) authorized in the
  Google OAuth web client, and an approved test email configured by the owner. There is no
  registration flow.
- Manual auth smoke checks (not automatable without owner-provided OAuth config and Google
  accounts): approved sign-in, unapproved denial, reload, expired app-JWT 401 redirect, sign-out,
  and two-user ownership isolation.
- Check at 1280px and 390px wide, in both colour schemes (emulate `prefers-color-scheme`) and both
  languages (`gestoria.locale` in `localStorage`).
- For a dialog or a form page, check every field focused, with its hint visible and with its validation error
  showing: no field, label, hint, error or action button covers another, and at 390px the dialog or the page
  scrolls with its actions still reachable. On a page also open the selects and the contact picker, and
  check the edit page of a row (`/ingresos/<id>`, `/gastos/<id>`) as well as `/nuevo`.
- This complements `make test` and does not replace it: behaviour stays covered by Vitest.
- Screenshots and snapshots land in `.playwright-mcp/` at the repo root; do not commit them.
