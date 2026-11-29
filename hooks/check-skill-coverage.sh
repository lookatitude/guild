#!/usr/bin/env bash
# hooks/check-skill-coverage.sh
#
# Event:   UserPromptSubmit
# Purpose: Kept for callers that name this path. The lifecycle gate and the
#          domain-coverage nudge it used to implement in shell now live in
#          hooks/prompt-gate.ts; this file only runs the compiled copy.
#
# Stdin/Stdout/Exit: exactly those of hooks/prompt-gate.ts (always exit 0).
# TRAP: degrades to silence when node or the compiled hook is missing (a
# source-only checkout). A missing runtime must never wedge every prompt.

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENTRY="${SCRIPT_DIR}/dist/prompt-gate.js"

if ! command -v node &>/dev/null || [[ ! -f "${ENTRY}" ]]; then
  exit 0
fi
exec node "${ENTRY}"
