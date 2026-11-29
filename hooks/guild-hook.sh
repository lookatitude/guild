#!/bin/sh
# hooks/guild-hook.sh <Event>
#
# The hook launcher: one process per event. Runs the compiled hook entry under
# Bun when it is on PATH, otherwise Node (KTD6: Bun is optional, never required).
# GUILD_HOOK_RUNTIME=node|bun forces one.
# TRAP: with no runtime at all, a tool call must not read as allowed: PreToolUse
# exits 2 (blocked); every other event exits 0 with a message.

DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ENTRY="$DIR/dist/guild-hook-entry.js"

case "${GUILD_HOOK_RUNTIME:-}" in
  node|bun) RUNTIME="$GUILD_HOOK_RUNTIME" ;;
  *)
    if command -v bun >/dev/null 2>&1; then RUNTIME=bun
    else RUNTIME=node
    fi
    ;;
esac

if ! command -v "$RUNTIME" >/dev/null 2>&1 || [ ! -f "$ENTRY" ]; then
  echo "guild: cannot run hooks: need Node 22.13 or later, or Bun, on PATH and $ENTRY present." >&2
  if [ "${1:-}" = "PreToolUse" ]; then exit 2; fi
  exit 0
fi
exec "$RUNTIME" "$ENTRY" "$@"
