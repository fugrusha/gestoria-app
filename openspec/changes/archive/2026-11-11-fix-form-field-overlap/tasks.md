# Tasks

## 1. Browser tooling

- [x] 1.1 Look up the current `@playwright/mcp` release, add a repo-root `.mcp.json` registering a `playwright` stdio server with that version pinned, then remove the unpinned local-scope entry added on 2026-11-11 (`claude mcp remove playwright -s local`) so it does not shadow the project one. Verify with `claude mcp list` (after approving the project server and restarting or `/mcp`) that `playwright` connects from `.mcp.json`, and that it can open `http://localhost:4200`.
- [x] 1.2 Add a short "Checking the UI in a browser" note to `frontend/DESIGN.md` (what to run, widths 1280 and 390, both colour schemes, both languages, that it complements and does not replace `make test`) and a one-paragraph pointer in `CLAUDE.md`; verify the commands in the note work as written.

## 2. Reproduce and diagnose

- [x] 2.1 Start `make api` and `make web`, register a user and an entity, then use the Playwright MCP to open the gasto, ingreso, bien, contacto and entity dialogs at 1280px and 390px, in Spanish and English, with each field focused, with hints visible and with validation errors showing. Record which dialogs and states overlap (screenshots in the scratchpad, summary in this change's `design.md`).
- [x] 2.2 Using the browser's computed styles / bounding boxes, confirm the actual cause (wrapped subscript vs. floating label vs. container overflow vs. other). Update `design.md` Decisions if the cause is not the hypothesis; verify by naming the element and the rule responsible.

## 3. Fix

- [x] 3.1 Implement the fix in the shared styles (`frontend/src/styles.scss`, and a form-field default provider only if the cause calls for it) plus the contact picker's own style so its form field fills its grid cell (see design Findings), using `--gs-*` tokens and the 4px spacing scale. Verify in the browser that every case recorded in 2.1 no longer overlaps, and that the dialog scrolls with actions visible at 390px.
- [x] 3.2 Check the non-dialog uses of `mat-form-field` (ledger filter, period selector, sign-in and register screens, entity switcher) in the browser for regressions; scope the rule to `.field-grid` if any regress.
- [x] 3.3 If the fix includes a global form-field setting, add a Vitest spec that asserts it is in effect in a dialog; run `make test-frontend` and verify it passes. Run `npm run build` (via `make`) and verify no budget or type errors.
- [x] 3.4 Final pass: repeat the 2.1 matrix after the fix, in light and dark schemes, and attach before/after screenshots to the change notes; verify every scenario in `specs/web-form-layout/spec.md` holds.

## Workflow follow-up

- Archive the change once the fix is reviewed.
