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
# Outside a Guild root a hook writes nothing, and Bun's transpile cache is a
# write (to the user's cache folder). Look for the root here and turn it off.
if [ "$RUNTIME" = bun ]; then
  d="${GUILD_CWD:-$PWD}"; found=0
  while :; do
    if [ -d "$d/.guild" ]; then found=1; break; fi
    up=$(dirname -- "$d"); [ "$up" = "$d" ] && break; d="$up"
  done
  [ "$found" = 1 ] || export BUN_RUNTIME_TRANSPILER_CACHE_PATH=0
fi
exec "$RUNTIME" "$ENTRY" "$@"
