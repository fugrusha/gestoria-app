---
description: Apply an OpenSpec change in staged backend, API-schema, frontend and independent-review steps
argument-hint: <change-name>
disable-model-invocation: true
allowed-tools: Bash(openspec status *) Bash(openspec instructions *) Bash(openspec list *) Bash(openspec store list *) Bash(openspec validate *) Bash(make test*) Bash(npm --prefix frontend run build)
---

Apply the OpenSpec change named in `$ARGUMENTS` with the staged workflow below.
You are the **parent**: you own research and accounting decisions, shared docs,
the generated API types, task checkboxes, integration and the final report. The
three project subagents do bounded work and report back:

- `feature-backend` (`sonnet`) implements the backend slice, only under `backend/`.
- `feature-frontend` (`sonnet`) implements the frontend slice, only under `frontend/`.
- `feature-reviewer` (`opus`) reviews the finished feature, read-only.

This is the cross-stack alternative to the generated `/opsx:apply`. Do not invoke
`/opsx:apply` or the `openspec-apply-change` skill: its pause-on-any-error rule
conflicts with the failure policy here. If `$ARGUMENTS` is empty, run
`openspec list --json`; if one change is active, confirm it with the user, and if
several are, ask which. Never archive, and never edit the delta specs or design to
fit the code.

Subagents do not see this conversation. Each handoff must be self-contained: the
change name, the artifact paths, the task IDs, the acceptance criteria, the paths
the agent may touch, the settled contract (for the frontend), and the dirty files it
may meet. Launch them with the Agent tool and wait for the report before you
continue: a gate never opens on a background launch that has not returned. Never
write a subagent's report yourself. Keep investigation in the subagents and take
back short contracts and test results, not tool logs.

## Steps

1. **Establish scope.**
   - If the change lives in a registered OpenSpec store, find its ID with
     `openspec store list --json` and add `--store <id>` to every OpenSpec command
     that takes it. Otherwise run `openspec list --json`; if `root` is null, stop
     before writing anything and tell the user.
   - Run `openspec status --change "<name>" --json` and
     `openspec instructions apply --change "<name>" --json`. Honor `blocked` (stop and
     say what is missing) and `all_done` (report it and stop).
   - Read **every** file in `contextFiles`, the required `context`, any
     `operationGuidance`, and the root `AGENTS.md`; read `backend/AGENTS.md` and
     `frontend/AGENTS.md` for the folders the change touches.
   - Run `git status --short` and keep it as the **baseline**. The tree usually holds
     the user's uncommitted work, possibly for this very change. Preserve it:
     do not stash, reset, checkout or reformat it. If a task would overwrite
     it, pause and ask.
   - Announce the plan. A backend-only or frontend-only change skips the stages
     that do not apply.

2. **Plan handoffs.** Group the pending tasks into milestones that can be
   verified on their own: prerequisite research or contract decisions; backend
   persistence, API and reporting; regenerated API schema; frontend behaviour;
   integration. Decide anything that needs a research or accounting judgement
   yourself, before delegating. Write acceptance criteria for each milestone.
   The two implementers never edit the same file and never work against an
   unsettled contract.

3. **Backend gate.** Launch `feature-backend` with its slice. When it returns,
   read its diff, its contract summary and its test evidence, and resolve any
   issue before you mark tasks. For each task it fully satisfied: re-read the
   `sourcePath` and `line` that `openspec instructions apply` gave, confirm that line
   still holds the expected unchecked task, change only that `- [ ]` to `- [x]` with
   the Edit tool, rerun `openspec instructions apply`, and confirm the progress count.
   Only you tick checkboxes. Record any fact the agent flagged in `backend/AGENTS.md`
   (or `README.md`) yourself.

4. **Schema gate.** If the backend changed a request or response schema or an enum,
   regenerate the types: the backend must be running (check
   `http://localhost:8000/openapi.json`; if it is not, `make db` and then `make api` in
   the background, and stop what you started afterwards), then run
   `npm --prefix frontend run gen:api`. Read the diff of
   `frontend/src/app/api/schema.ts` and confirm it matches the backend contract the
   agent reported (fields, optionality, enums, status codes). A mismatch goes back to
   `feature-backend`, or to the user if the contract itself is in question. You own this
   file; the generated output is committed. Then write the settled contract for the
   frontend handoff.

5. **Frontend gate.** Only now launch `feature-frontend`, with the settled contract and
   the regenerated schema named in the handoff. When it returns, read its diff, its
   focused and full-suite results and how it uses the API. Run `make test-frontend`
   yourself. Mark finished tasks with the checkbox procedure from step 3, and
   record flagged facts in `frontend/AGENTS.md`. The full frontend suite must pass
   **before** any browser work.

6. **Independent review.** Launch `feature-reviewer` only after both slices are stable.
   Give it the change name, the paths of the proposal, design, delta specs and
   `tasks.md`, the changed paths with the relevant diffs (it has no `git`), the settled
   contract, and the limitations already declared. It cannot run anything, so its
   findings come from reading. Verify each finding yourself before acting. Send
   a verified defect to the agent that owns the file, or fix it yourself in a
   parent-owned file, and rerun the affected tests. If the same finding is still open
   after two rounds, or a finding needs a contract, scope or accounting change,
   pause and ask the user.

7. **Final gate (parent only).** Run:
   - `make test` (backend, then frontend) and `npm --prefix frontend run build`;
   - the migration check, when `backend/alembic/versions/` changed: `make db` if needed,
     then `make migrate`, and any downgrade/upgrade check the change's design or
     `backend/README.md` calls for (back up first if the database holds data the
     user cares about, and say what you ran);
   - when the UI changed, the browser checks in `frontend/DESIGN.md`, "Checking the UI
     in a browser" (Playwright MCP, 1280px and 390px, both colour schemes, both
     languages; needs `make db`, `make api`, `make web` running and a registered user);
   - `openspec validate "<name>" --strict` (with `--store` where needed);
   - a final diff review against every delta spec and against the baseline from step 1:
     nothing outside the change, nothing of the user's reverted, no
     `.playwright-mcp/` screenshots staged.

   Tick integration tasks only after the check that proves them passes. Report:
   task counts, tests and build results, what the browser and migration checks showed
   or why they did not run, remaining warnings and limitations, files changed, and the
   next step for the user (review, commit, then `/opsx:archive`). Do not archive.

## Failure policy

A failing test is evidence, not an automatic stop. Find the **first causal failure**
(later ones are often consequences), reproduce it narrowly, compare the isolated run
with the full-suite run, look for leaked `localStorage` and unanswered HTTP requests,
and fix a routine defect that is in scope, in the test or in the implementation. Then
rerun the affected suite, and the whole one before you move on. Fix the code rather
than loosen an assertion, unless the spec says the assertion is obsolete.

**Pause and ask the user** when: OpenSpec is `blocked`; tax or accounting evidence
conflicts with the design or an `ai-docs/` research note; the API contract or scope
has to change; a change would overwrite someone's uncommitted work; or a failure
cannot be resolved inside the assigned scope. Do not silently narrow specified behaviour
or mark a partly done task as done.

## Trial notes

The `sonnet` implementers and the `opus` reviewer are a **trial** to see whether bounded
work on a lower-cost model is worth it; it is not a proven saving. For the pilot, keep a
short log per subagent run: the model used (`resolvedModel`), `totalTokens` (the final
request only, not the whole run), `totalDurationMs`, tool-use count and the number of
correction rounds. Report them in the final summary and compare with the previous
single-model workflow before concluding anything.
