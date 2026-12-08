---
description: Apply an OpenSpec feature in backend, API-contract, frontend and independent-review stages
---

Apply the OpenSpec change named in `$ARGUMENTS` using the staged workflow below.
If the name is absent and multiple changes are active, ask which change. This
project command is the cross-stack alternative to the generated `/opsx-apply`;
use this workflow rather than invoking `/opsx-apply` or its pause-on-any-error
skill as a second, conflicting set of instructions.

1. **Establish scope.** If the change lives in a registered OpenSpec store,
   discover its ID with `openspec store list --json` and keep `--store <id>`
   on all applicable OpenSpec commands. Otherwise check the repo-local root
   using `openspec list --json`; if `root` is null, stop before writing.
   Run `openspec status --change "<name>" --json` and
   `openspec instructions apply --change "<name>" --json` (with the selected
   `--store` where required). Honor `blocked` and `all_done` states. Read *all*
   returned `contextFiles`, required `context`, applicable
   `operationGuidance`, and the root `AGENTS.md`. Announce progress. Inspect
   `git status --short` and preserve pre-existing user work. If the change is
   backend-only or frontend-only, omit inapplicable stages.
2. **Plan handoffs.** Group pending tasks into independently verifiable
   milestones: prerequisite research/contract decisions; backend persistence,
   API and reporting; regenerated API schema; frontend behavior; integration.
   The parent owns research decisions, shared docs, generated types, task
   checkboxes, and integration. Supply each child the change name, relevant
   artifact paths and task IDs, acceptance criteria, allowed paths, and
   existing dirty files it may encounter. Never send both implementers to edit
   the same files or work against an unsettled API contract.
3. **Backend gate.** Launch `feature-backend` for the assigned backend slice,
   then inspect its diff, contract and test evidence. Resolve any issues before
   marking tasks. For each completed task, confirm its current `sourcePath`
   and `line` still contain the expected unchecked task; update only that
   checkbox, rerun `openspec instructions apply`, and confirm progress.
4. **Schema gate.** If the backend changed a request/response schema or enum,
   run the project's API generation procedure with the backend running,
   inspect the diff to `frontend/src/app/api/schema.ts`, and confirm that it
   matches the backend contract. The parent owns this file. Hand the settled
   schema and backend contract to `feature-frontend`.
5. **Frontend gate.** Launch `feature-frontend` for the assigned UI slice.
   Inspect its changes, focused and full frontend test results, and the API
   integration. Confirm and mark each finished task using the same OpenSpec
   checkbox procedure. Run the full frontend suite *before* browser work.
6. **Independent review.** Launch `feature-reviewer` only after the backend
   and frontend slices are stable. Give it the delta specs, design, changed
   paths, and declared limitations. Address findings with the owning agent or
   parent, then rerun the affected tests.
7. **Final gate.** The parent runs `make test`, the frontend production build,
   applicable migration checks, strict OpenSpec validation, and browser
   checks from `frontend/DESIGN.md` when UI changed. Review the final diff
   against every delta spec and existing dirty files. Mark integration tasks
   only after their checks actually pass. Report counts, remaining warnings,
   limitations, and the next step; do not archive automatically.

**Failure policy:** A failing test is diagnostic evidence, not automatically a
pause. Identify the first causal failure, reproduce it narrowly, compare
isolated and full-suite runs, check leaked localStorage/HTTP requests, fix
routine in-scope test or implementation defects, and rerun the affected suite.
Pause and ask if OpenSpec is blocked, tax/accounting evidence conflicts with
the design, the API contract or scope must change, an unrelated user's change
would be overwritten, or the failure cannot be resolved within the assigned
scope. Do not silently narrow specified behavior or mark a partial task done.

**Context budget:** Keep detailed investigation in child sessions. Pass short
contracts and test results, not full tool logs, to the parent. At each gate,
summarize the settled contract, changed files, completed tasks and outstanding
risks so a new session can continue from OpenSpec and the repository if needed.
After a pilot feature, compare child token usage, elapsed time and correction
rounds with the prior Sol-only workflow before treating Luna as cheaper overall.
