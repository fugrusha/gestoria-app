# AGENTS.md — gastos

Paths are relative to `frontend/src/app/` unless they start with `openspec/`. The shared form, currency, copying and
**Testing** rules are in `frontend/AGENTS.md`.

**USD service gastos** (`expenses/expense-form`): the separate expense form reuses `ExchangeRates`,
`moneyProblem` and the `currency.*` wording, not a generic ledger-form abstraction. USD input is the
pre-tax service base (not foreign tax or the bank debit); the backend derives EUR. Scope guidance states
ordinary devengo, invoice date as a lookup default, observation-date fallback and user responsibility,
excluding goods/customs, foreign taxes and payment FX differences. Currency changes no IVA/country fields.
Stored edits keep their snapshot when only the expense date changes; copies keep currency/original base
and contact but obtain a fresh ECB rate for today, even when the source was manual, and copy no EUR base
or amortization. Lookup and preview results leave `dirty()` untouched.
`ExchangeRates.preview` uses an `rxResource` with a **primitive** `amount|rate` key; its result carries the
captured key. Display and asset validation require that key to match and status `resolved`. Invalidate on
a pending/failed automatic lookup before clearing its old rate; retained/reloading values are not costs.
Compare annual amortization in EUR against the raw backend decimal string, never its formatted display
or the USD amount. A combined create needs a current preview and blocks Save without it; an ordinary
valid manual snapshot can save despite preview failure. Existing linked-asset rejection stays on the form.
Currency form/page tests must flush both lookup and conversion before stabilization (including the
preview on a stored USD edit). Use one input event under `manualChangeDetection`; match superseded requests,
then verify the latest result. A late lookup need not be cancelled, but must never overwrite manual input.

**Importing a gasto from a PDF** (`expenses/expense-import` panel, `ExpenseForm.applyDraft`, `expense-draft.ts`,
`draft-mark.ts`; the backend's **Expense PDF import**): the create page (a copy included, never the edit page) shows an
"Import from PDF" panel above the form: a visually hidden `<input type=file accept="application/pdf,.pdf">` behind a
button, reset after each pick so the same file can be chosen again, the button disabled while the request runs, and a
`role="status"` live region for the loading text, the "data loaded" line, the recognizer notice and the warning list. `ExpensesData.importPdf`
is a multipart `POST` of part `file`; the frontend checks nothing about the file, the backend decides. The panel's states
are idle, loading, applied, issued, refused and failed. Any 413 is `too_large` whatever its body (a reverse proxy's HTML page
included); a typed refusal (422 `not_a_pdf`, `too_many_pages`, `no_text`, `unreadable`) shows `import.error.<code>` with no
retry; a 422 that is not the typed shape (FastAPI's list), a 404
or a network or 5xx failure is `import.error.failed` with Retry, which re-sends the same file; an unknown error code shows the
backend message. A response is dropped when the panel is gone or `EntityContext.selected()` is no longer the entity it was
sent for. `applyDraft(draft)` returns whether it applied: it does nothing for `document_kind: 'issued_invoice'` (the panel
shows the warning and no field is filled), asks through `ConfirmDialog` first when `hasChanges()` is already true (cancel
changes nothing), then writes **only the non-null values** in one `model.update`, raw like `initial()` and the contacto pick
(`"13.23"`, `"21.00"`, no number) and never writes `base_amount` when the resulting currency is not EUR. A draft that writes
any provider identity field (name, tax id or country) sets the contacto link to its `contact_id` or clears it, so a gasto
never links a contacto to another provider's name (a copy's or a hand-picked contacto's link included); a draft with none of
them leaves the link alone, unless it carries a `contact_id`. A USD draft sets the currency and `original_amount` and the existing effects and `ExchangeRates` do
the rest (the rate date follows the expense date, the lookup and the backend conversion run, the euro figure is the
backend's preview and nothing is sent as `base_amount`; no date means no lookup); a spec that applies one must flush the
lookup and the conversion as the USD specs do. `hasChanges()` also reads a private `draftApplied` signal, so the unsaved-changes
guard asks "Leave without saving?" after an import even though the Signal Form is not `dirty()` from a programmatic write
(the same way `contactPicked` works). The marks live in one signal (`marks()`, field -> `{state, code?, message?}`, a
snapshot of each marked field's value taken at apply time); an effect drops the mark of any field whose value no longer
equals its snapshot, which is how an edit clears it, and a `missing` mark without a code is not kept where the user's own
value or a default (invoice type F1, currency EUR) stands. A mark is an icon plus a word (`DraftMark`: `check_circle`,
`lightbulb`, `edit`, `warning` with `import.mark.<state>`), shown in a `mat-hint align="end"` under each of the 13 fields
(an error on the field replaces the hint), with the reason of a coded mark inside it; `contact_id` has no mark and the
contacto picker stays empty (showing the linked name would change `ContactPicker`). The warning list above the form
translates by code, `import.warning.<code>` (the backend `message` only for an unknown one), and a spec checks that both
catalogues cover the generated `draftWarningCodeValues` and `expensePdfErrorCodeValues`. A warning that carries a `total`
(the backend sets it, with `currency`, on `total_only`, `amounts_do_not_add_up` and a notice's `not_an_invoice`) uses
`import.warningTotal.<code>` with `{{total}}` instead, built by `warningAmount` in `expense-draft.ts`: EUR shows as the euro
sign through `formatMoney`, any other currency as `88.56 USD` (non-breaking space, the figure never through `Number`), and
the same text is the reason under a coded field mark (`FieldMark` copies the warning's `total` and `currency`); never end a
`warningTotal` key in `.one` or `.other`. The recognizer notice names the
provider from `RECOGNIZER_NAMES` (anthropic, openai, apple, digi, expreshub, ucbi, sanitas, tgss; a plain constant, not
translated), says "recognized layout" for any other id (the marketplace layout among them) and that only unambiguous
fields were filled for `generic` or none; an issued-invoice draft shows no notice. Specs choose a file by defining `files` on
the input and dispatching `change`, and press the confirm dialog through the DOM (see **Testing**), never awaiting a harness
while it is open. See `openspec/changes/add-expense-pdf-import/`.
