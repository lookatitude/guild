#!/usr/bin/env bash
# hooks/bootstrap.sh
#
# Event:   SessionStart
# Purpose: Kept for callers that name this path. The install check, the
#          host-capability manifest, the storage-layout check and the banner it
#          used to implement in shell now live in hooks/session-banner.ts; this
#          file only runs the compiled copy.
#
# KTD10/KTD11: plain `node` on committed compile outputs — never `npx tsx`.
# Stdout/Stderr/Exit: exactly those of hooks/session-banner.ts.
# TRAP: a missing node or compile output fails CLOSED (exit 1) unless
# GUILD_BOOTSTRAP_ALLOW_DEGRADED=1: a Guild session must not start half-wired.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENTRY="${SCRIPT_DIR}/dist/session-banner.js"

_guild_fail_closed() {
  printf '%s\n' "$1" >&2
  if [[ "${GUILD_BOOTSTRAP_ALLOW_DEGRADED:-}" == "1" ]]; then
    printf 'guild: continuing degraded (GUILD_BOOTSTRAP_ALLOW_DEGRADED=1).\n' >&2
    exit 0
  fi
  exit 1
}

if ! command -v node &>/dev/null; then
  _guild_fail_closed "guild: node is required on PATH and was not found. Install Node 22.13 or later and restart the session."
fi
if [[ ! -f "${ENTRY}" ]]; then
  _guild_fail_closed "guild: missing compile output ${ENTRY}. Re-install Guild, or run \`bun run compile\` in the plugin repo."
fi
exec node "${ENTRY}"
