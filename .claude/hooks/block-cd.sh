#!/usr/bin/env bash
# PreToolUse hook for Bash: reject commands that use `cd`.
# `cd` followed by relative paths cannot be checked by the permission parser
# (permissions.blockReadsOutsideWorkingDirectories), so it triggers prompts.
# Exit 2 blocks the call and sends stderr back to the model.

command=$(jq -r '.tool_input.command // empty')

if printf '%s\n' "$command" | grep -Eq '(^|[;&|(])[[:space:]]*cd([[:space:]]|$)'; then
  echo "Do not use cd in Bash commands. Run from the repo root with repo-root-relative paths (e.g. frontend/src/app/core/i18n.ts), use 'git -C <path>' for git, or read files with the Read tool instead of cat/sed/head." >&2
  exit 2
fi

exit 0
