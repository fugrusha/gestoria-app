#!/usr/bin/env python3
"""PreToolUse guard for the feature-backend and feature-frontend subagents.

Usage (from the agent's frontmatter): feature-agent-guard.py <backend|frontend>

Reads the hook JSON on stdin. Exit 2 blocks the tool call and sends stderr to the
agent; exit 0 lets the normal permission flow continue.

What it enforces:
  * Edit / Write / MultiEdit / NotebookEdit may only touch files inside
    <repo>/<area>/, and never a parent-owned file (AGENTS.md, README.md, DESIGN.md,
    frontend/src/app/api/schema.ts).
  * Bash may not run git commands that rewrite history, the index or the working
    tree (stash, checkout, restore, reset, clean, switch, rebase, merge, commit,
    push, add, rm, mv, apply, cherry-pick, revert), because the repo holds the
    user's uncommitted work.

What it cannot enforce: a Bash command can still write anywhere (`sed -i`,
redirects, `npm`/`make` scripts, `python script.py`). That is a best-effort
check on the obvious spellings, not a sandbox. The agent prompts carry the rule
and the parent's diff review is the backstop.

Compatible with the system Python 3.9 (no new-style type unions).
"""
import json
import os
import re
import sys

PARENT_OWNED_NAMES = {"AGENTS.md", "README.md", "DESIGN.md"}
PARENT_OWNED_PATHS = {"frontend/src/app/api/schema.ts"}
FILE_TOOLS = {"Edit", "Write", "MultiEdit", "NotebookEdit"}
# Optional "-C <dir>" / "-c k=v" style options may sit between `git` and the verb.
GIT_WRITE_VERB = re.compile(
    r"(^|[;&|(`]\s*|\$\(\s*|\bxargs\s+|\bsudo\s+)git\b(\s+-[-\w]+(=\S+|\s+\S+)?)*\s+"
    r"(stash|checkout|restore|reset|clean|switch|rebase|merge|commit|push|add|rm|mv|"
    r"apply|am|cherry-pick|revert|pull|fetch\s+--prune)\b"
)


def deny(message):
    sys.stderr.write("Blocked by feature-agent-guard: " + message + "\n")
    sys.exit(2)


def repo_root():
    root = os.environ.get("CLAUDE_PROJECT_DIR")
    if root:
        return os.path.realpath(root)
    return os.path.realpath(os.getcwd())


def check_file(area, root, tool_input):
    raw = tool_input.get("file_path") or tool_input.get("notebook_path")
    if not raw:
        deny("the call has no file_path, so its target cannot be checked")
    path = raw if os.path.isabs(raw) else os.path.join(root, raw)
    # realpath resolves "..", and symlinks that point out of the area.
    resolved = os.path.realpath(path)
    area_dir = os.path.join(root, area)
    if resolved != area_dir and not resolved.startswith(area_dir + os.sep):
        deny(
            "feature-%s may edit only files under %s/ (tried %s). Report the change you "
            "need to the parent instead." % (area, area, raw)
        )
    relative = os.path.relpath(resolved, root)
    if os.path.basename(resolved) in PARENT_OWNED_NAMES or relative in PARENT_OWNED_PATHS:
        deny(
            "%s is parent-owned (shared docs, generated API types). Put the fact to record "
            "in your report and the parent will write it." % relative
        )


def check_bash(tool_input):
    command = tool_input.get("command") or ""
    if GIT_WRITE_VERB.search(command):
        deny(
            "this git command can change the index, the working tree or history, and the "
            "repo holds the user's uncommitted work. Read-only git (status, diff, log, show) "
            "is allowed; ask the parent for anything else."
        )


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in ("backend", "frontend"):
        # A misconfigured guard must not silently allow everything.
        deny("usage: feature-agent-guard.py <backend|frontend>")
    area = sys.argv[1]
    try:
        payload = json.load(sys.stdin)
    except ValueError:
        deny("could not read the hook input, so the call was not checked")
    tool = payload.get("tool_name", "")
    tool_input = payload.get("tool_input") or {}
    if tool in FILE_TOOLS:
        check_file(area, repo_root(), tool_input)
    elif tool == "Bash":
        check_bash(tool_input)
    sys.exit(0)


if __name__ == "__main__":
    main()
