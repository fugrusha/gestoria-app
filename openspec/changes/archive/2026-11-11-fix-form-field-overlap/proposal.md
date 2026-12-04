# Proposal

## Why

In the create / edit dialogs, a form field that becomes active (focused, touched, or showing a hint or validation message) is drawn over the field next to or below it. The user can no longer read or click what is underneath. The unit tests run in jsdom, which has no layout, so nothing in the suite can catch this class of bug. There is also no way for an agent to look at the real app in a browser and check a fix.

## What Changes

- Find the exact cause by reproducing it in a real browser (leading hypothesis: Material's outline form field reserves a single line of space under the control for the hint or error, so a hint or error that wraps, or a label that floats, spills onto the next row of the two-column `.field-grid`).
- Fix the layout once, globally, in the shared dialog grid and form-field styling (`frontend/src/styles.scss`), so every create / edit dialog benefits without per-dialog patches. No template or behaviour change per dialog unless the cause turns out to be local to one of them.
- Add the Playwright MCP server to the project (`.mcp.json`, version pinned, replacing the unpinned local-scope install already on the author's machine) so Claude Code can drive the running app, reproduce the overlap and verify the fix at desktop and phone widths, in both colour schemes and both languages.
- Document how to use it in `frontend/DESIGN.md` / `AGENTS.md` (run `make api` and `make web`, then drive `http://localhost:4200`), including that the browser tool checks layout and is not a replacement for the Vitest suite.

## Capabilities

### New Capabilities
- `web-form-layout`: how the form fields of the create / edit dialogs are laid out — a field in any state never covers another field, its hint or message, or the dialog actions.

### Modified Capabilities

(none — the ledger specs describe what the dialogs collect, not how they are laid out.)

## Impact

- `frontend/src/styles.scss` (and possibly a dialog's own `.scss`): field-grid and Material form-field spacing.
- New `.mcp.json` at the repo root; short doc additions in `frontend/DESIGN.md` and `AGENTS.md`.
- No backend, API, schema, translation key or dependency change in `package.json`. Playwright runs through `npx @playwright/mcp` and is not a project dependency.
- Out of scope: a committed Playwright test suite / CI e2e job (a possible follow-up), redesigning the dialogs, changing field order or copy.
