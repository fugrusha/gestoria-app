# Design

## Context

All create / edit dialogs (gastos, ingresos, bienes, contactos, entity creation) put `mat-form-field appearance="outline"` elements in the shared `.field-grid` (`frontend/src/styles.scss`): two columns, `column-gap: 16px`, no row gap, `padding-top: 8px`. Material's outline field reserves one line of "subscript" space under the control for the `mat-hint` / `mat-error`. Several dialogs show a hint in that space (`field.ivaRate.default`, `contactPicker.hint`, `expenses.amortize.hint`) and show errors once a field is touched. The Spanish and English copy for these is often longer than a half-width column, so it wraps.

Observed so far: the symptom is as reported (fields overlay each other when active); I have not yet reproduced it. The wrapped-subscript explanation above is a hypothesis taken from reading the templates and styles, not a confirmed cause. Other candidates: the floating label of a focused/filled outline field clipped by `padding-top: 8px` on the grid, `mat-dialog-content` scrolling/overflow, and a Material version-specific subscript rule (Angular Material 22).

Unit tests run in jsdom and cannot detect any of this. This repo has no `.mcp.json`. On 2026-11-11 a Playwright server was added to this machine's local-scope config for this project (`claude mcp add playwright -- npx @playwright/mcp@latest`, stored in `~/.claude.json`, unpinned, not shared with the repo); it connects and is enough to start diagnosing, but it is not reproducible for anyone else.

## Goals / Non-Goals

**Goals:**
- Reproduce the overlap in a real browser, find its cause, and fix it in one shared place.
- Give the repo a Playwright MCP server so the fix, and later UI changes, can be checked visually.

**Non-Goals:**
- A committed Playwright test suite or CI job. The MCP server is for interactive verification.
- Per-dialog layout rewrites, new components, or abstracting the dialogs (CLAUDE.md says they are deliberately not abstracted).
- Changing translations, field order or the Material version.

## Decisions

**1. Reproduce first, then fix.** The first group of tasks starts the app, opens each dialog through the browser tool at 1280px and 390px, in Spanish and English, with a field focused and with errors showing, and records which cases overlap. The fix targets the confirmed cause. *Alternative: apply the likely CSS fix blind* — rejected, the cause is unconfirmed and a wrong fix would only hide the symptom in the cases tried.

**2. Fix in the shared styles, not per dialog.** The same grid and Material field are used everywhere, so the rule belongs in `styles.scss` next to `.field-grid`. The likely shape: a row gap on `.field-grid`, and letting the subscript area grow with its text (Material's `subscript-sizing: dynamic` on the form field, via a global default or the `MAT_FORM_FIELD_DEFAULT_OPTIONS` provider) instead of a fixed one-line reserve. Colours stay `--gs-*` tokens and spacing stays on the 4px scale, per `frontend/DESIGN.md`. *Alternatives:* per-dialog `min-height` / `margin-bottom` hacks (fragile, drift between dialogs); shortening the hint copy (hides the problem, still breaks for longer error text and translations).

**3. Playwright MCP is project-scoped in `.mcp.json`.** `{"mcpServers": {"playwright": {"command": "npx", "args": ["@playwright/mcp@<pinned version>"]}}}`, version pinned like the rest of the repo rather than `@latest`. It is not added to `package.json`: it is a developer tool, and the repo's frontend dependencies are pinned and audited. Browser binaries are installed on first use by the MCP server. *Alternative:* the existing local-scope `@latest` entry in `~/.claude.json` — rejected as the long-term setup, it is not shared with the repo and is unpinned. Claude Code resolves a same-named server local > project > user, so the local entry would shadow `.mcp.json` and the pinned version would never be used; applying this change therefore removes it (`claude mcp remove playwright -s local`) once `.mcp.json` is in place.

**4. Document the verification recipe once**, in `frontend/DESIGN.md` (what "no overlap" means and which widths / schemes / languages to check) and a short pointer in `CLAUDE.md` (the MCP exists; needs `make api` + `make web`; sign-in needs a registered user, so create one through the register screen on the dev database).

**5. Regression protection stays at the level jsdom allows.** One Vitest spec (`core/form-field-defaults.spec.ts`) asserts the setting is in effect: every field of the create gasto dialog (contact picker included) and of the sign-in form renders with dynamic subscript sizing. Layout itself is verified by the browser tool, and the spec/tasks say so rather than pretending jsdom proves it.

## Findings (tasks 2.1 and 2.2, 2026-11-11)

Reproduced in Chromium through the Playwright MCP, signed in as a freshly registered user with one entity and no contacts. A script opened the create dialog of gastos, ingresos, bienes and contactos in es and en at 1280px and 390px, focused each field in turn, then submitted empty to show errors, and compared the bounding boxes of fields, hints / errors, checkboxes and action buttons (fields below the fold of the scrolling `mat-dialog-content` are clipped, so a box under the actions is not an overlap).

- **Overlap found:** only the contact picker's hint. In the gasto and ingreso create dialogs, in both languages and at both widths, "Aún no tienes contactos. Créalos en Contactos." / "You have no contacts yet. …" wraps to two lines and its second line is drawn over the next row (Categoría in gastos, Número de factura in ingresos), 168 x 16 px. It is present at rest, so it does not depend on which field is focused. Bienes and contactos dialogs: none. Validation errors (all dialogs) did not overlap anything, but they sit in the same one-line reserve.
- **Cause, two parts:**
  1. *Local trigger.* `ContactPicker` is a grid item of `.field-grid` (host class `wide`, 577px, `grid-column: 1 / -1`), but the `mat-form-field` inside it is not a grid item, so it stays `display: inline-flex` and shrinks to 212px. The hint is therefore wrapped at 168px. Every other field is a direct grid item, is blockified and fills its 281px column (or both, with `.wide`).
  2. *Shared amplifier, as hypothesised.* Material's subscript wrapper is a fixed one line (19.5px, `overflow: visible`) with the default fixed subscript sizing, and `.field-grid` has `row-gap: normal` (0), so any hint or error that wraps spills 16px onto the next row.
- **Not causes:** the floating label (clipped by neither the grid's `padding-top: 8px` nor the dialog), and `mat-dialog-content` overflow (it scrolls, `overflow-y: auto`).
- Decision 2 stands (shared fix in `styles.scss`), with one addition: the picker's form field is made to fill its cell in the picker itself, which removes the wrap in the cases seen; the shared dynamic subscript sizing and row gap stay as protection for any other hint or error that wraps (long Spanish copy, narrow phones).
- **Applied fix (3.1) and the regressions it caused (3.2, 3.3):** `subscriptSizing: 'dynamic'` through `MAT_FORM_FIELD_DEFAULT_OPTIONS`, `row-gap: 16px` on `.field-grid`, and `mat-form-field { display: flex }` in the picker. The first version put the provider in the root `app.config.ts`; the production build then grew from 589.49 kB to 722.56 kB initial (budget warning at 600 kB), because importing the token statically pulls Material's form field into the initial bundle. Removing only that import returned it to 589.49 kB. A route-level provider would not reach the dialogs (`MatDialog` creates them from the root injector). So the provider is a shared constant, `DYNAMIC_SUBSCRIPT` in `core/form-field-defaults.ts`, listed in `providers` of the seven components that own form fields (login, register, create-entity, and the gasto, ingreso, bien and contacto dialogs; the contact picker inherits it from the gasto / ingreso dialog). Every one is already lazy-loaded, so the initial bundle is unchanged (589.49 kB, no warning). A new screen with form fields adds the constant too; the doc comment says so. Dynamic sizing removed the reserved line under every field, so the three stacked (non-grid) forms (sign-in, register, first / new entity) went from about 28px between fields to 8px. They are not covered by `.field-grid`; their `form { gap }` in `auth-card.scss` and `create-entity.scss` went from 8px to 16px, the same rhythm as the dialog grid. The ledger filter and the period selector already set `subscriptSizing="dynamic"` and are unchanged. After the change: no overlap in any of 16 dialog / language / width combinations (focus, rest and error states), 16px between fields in the stacked forms with and without errors, and the dialog still scrolls with its actions visible at 390px.
- **Final pass (3.4), against the final code:** 32 combinations (light and dark, es and en, 1280px and 390px, the gasto, ingreso, bien and contacto dialogs), each at rest, with every field focused and with errors showing: 0 overlaps. A wrapped contact hint takes two lines and the next field starts 16px below it (390px, es). Opening a select moves nothing; picking a value, or closing with a value kept, moves nothing. Closing an empty *required* select touches it and shows its error ("Elige una categoría"), which makes room for itself by pushing the fields below down about 19px: this is the accepted dynamic-height trade-off, not an overlap, and the spec scenario "Open select or autocomplete" should say "without covering any field" rather than "without leaving any field displaced". The contact autocomplete's option panel could not be exercised with options, because the test entity has no contacts.
- Before / after screenshots (local, not committed): before `.playwright-mcp/gasto-1280-rest-es.png`; after `.playwright-mcp/after-gasto-1280-es.png`, `.playwright-mcp/after-gasto-390-es.png`, `.playwright-mcp/final-gasto-1280-dark-es.png`, `.playwright-mcp/final-gasto-390-dark-es.png`, plus `after-register-390-errors.png` and `after-entities-new-*.png` for the stacked forms.
- The `ledger-table.spec.ts` suite fails intermittently (a 5 s timeout on its first test, then a cascade) on the committed code too (3 of 6 runs with this change stashed), so a red `make test-frontend` is not necessarily this change.
- Screenshots are under `.playwright-mcp/` in the repo, not in the scratchpad: the MCP server only writes inside the repo.

## Risks / Trade-offs

- [Cause differs from the hypothesis] → Task 1 is explicit that the cause is confirmed before any style change; the design is updated if it differs.
- [Dynamic subscript height makes dialog rows jump when an error appears] → Accepted; a shifted field is better than a covered one. Check that the dialog still scrolls and the actions stay visible at 390px.
- [Global form-field change affects non-dialog fields (filter search, period selector, sign-in)] → Check those screens in the browser too; scope the rule to `.field-grid` if they regress.
- [Playwright MCP needs network / browser download on first run] → Documented; not part of `make test`, so tests and CI are unaffected.
- [`.mcp.json` prompts for approval on first use] → Expected Claude Code behaviour for project MCP servers; approve it, then restart or `/mcp` to reconnect.
- [Local `@latest` entry left in place shadows the pinned project entry] → Task 1.1 removes it and verifies with `claude mcp list` that the server running is the project one.

## Open Questions

- Which pinned `@playwright/mcp` version to use is decided when applying (look up the current release then).
