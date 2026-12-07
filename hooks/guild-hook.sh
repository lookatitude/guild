#!/bin/sh
# hooks/guild-hook.sh <Event>
#
# The hook launcher: one process per event. Runs the compiled hook entry under
# Bun when it is on PATH, otherwise Node (KTD6: Bun is optional, never required).
# The root's .guild/settings.json runtime.bun picks: auto (default) as above,
# always (Bun), never (Node). GUILD_HOOK_RUNTIME=node|bun overrides both.
# TRAP: with no runtime at all, a tool call must not read as allowed: PreToolUse
# exits 2 (blocked); every other event exits 0 with a message.

DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ENTRY="$DIR/dist/guild-hook-entry.js"

# The nearest Guild root above the working directory, if any.
ROOT=""
d="${GUILD_CWD:-$PWD}"
while :; do
  if [ -d "$d/.guild" ]; then ROOT="$d"; break; fi
  up=$(dirname -- "$d"); [ "$up" = "$d" ] && break; d="$up"
done

# runtime.bun from settings.json; anything else reads as auto.
BUN_MODE=auto
if [ -n "$ROOT" ] && [ -f "$ROOT/.guild/settings.json" ]; then
  m=$(tr -d ' \t\r\n' < "$ROOT/.guild/settings.json" | sed -n 's/.*"runtime":{[^}]*"bun":"\([a-z]*\)".*/\1/p')
  case "$m" in always|never) BUN_MODE="$m" ;; esac
fi

case "${GUILD_HOOK_RUNTIME:-}" in
  node|bun) RUNTIME="$GUILD_HOOK_RUNTIME" ;;
  *)
    case "$BUN_MODE" in
      always) RUNTIME=bun ;;
      never) RUNTIME=node ;;
      *)
        if command -v bun >/dev/null 2>&1; then RUNTIME=bun
        else RUNTIME=node
        fi
        ;;
    esac
    ;;
esac

if ! command -v "$RUNTIME" >/dev/null 2>&1 || [ ! -f "$ENTRY" ]; then
  echo "guild: cannot run hooks: need Node 22.13 or later, or Bun, on PATH and $ENTRY present." >&2
  if [ "${1:-}" = "PreToolUse" ]; then exit 2; fi
  exit 0
fi
# Outside a Guild root a hook writes nothing, and Bun's transpile cache is a
# write (to the user's cache folder), so it is turned off there.
if [ "$RUNTIME" = bun ] && [ -z "$ROOT" ]; then export BUN_RUNTIME_TRANSPILER_CACHE_PATH=0; fi
exec "$RUNTIME" "$ENTRY" "$@"
