#!/usr/bin/env bash
#
# Guild installer (macOS, Linux, WSL)
#
#   curl -fsSL https://guildstack.dev/install.sh | bash
#
# or, if the domain is unavailable, the same script served from the repo:
#
#   curl -fsSL https://raw.githubusercontent.com/lookatitude/guild/main/install.sh | bash
#
# Native Windows: install.ps1 is the same bootstrap for PowerShell.
#
# This script holds no install logic. It finds a runtime (Bun on PATH, else
# Node 22.13 or later) before anything is written, finds the Guild source (this
# checkout, or a shallow clone of the channel's branch), and runs the compiled
# installer core, installer/dist/guild-installer.js, with every argument passed
# through. `--help` lists the options; the core owns detection, consent,
# rendering, install, receipts, update and uninstall.
#
# Exit codes (from the core): 0 done · 1 usage, runtime or no host ·
# 2 unknown host or unsupported scope · 3 consent required · 4 refused surface ·
# 5 some hosts failed.
#
# Environment:
#   GUILD_SOURCE_REPO      source repo for the no-checkout clone
#   GUILD_CHANNEL          stable | beta (same as --channel)
#   GUILD_SOURCE_REF       exact git ref for the clone (overrides the channel)
#   GUILD_INSTALLER_RUNTIME  node | bun — force one runtime
#
set -euo pipefail

SCRIPT_PATH="${BASH_SOURCE[0]:-$0}"
if [ -n "$SCRIPT_PATH" ] && [ -f "$SCRIPT_PATH" ]; then
  SCRIPT_DIR="$(cd "$(dirname "$SCRIPT_PATH")" && pwd -P)"
else
  SCRIPT_DIR=""
fi

fail() { printf 'guild-install: %s\n' "$*" >&2; exit 1; }

# ── Runtime: Bun, else Node 22.13 or later — checked before anything is written ─
node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' 2>/dev/null
}
case "${GUILD_INSTALLER_RUNTIME:-}" in
  bun) command -v bun >/dev/null 2>&1 || fail "GUILD_INSTALLER_RUNTIME=bun but bun is not on PATH"; RUNTIME=bun ;;
  node) node_ok || fail "GUILD_INSTALLER_RUNTIME=node but Node 22.13 or later is not on PATH"; RUNTIME=node ;;
  *)
    if command -v bun >/dev/null 2>&1; then RUNTIME=bun
    elif node_ok; then RUNTIME=node
    else
      fail "Guild needs Bun, or Node 22.13 or later, on PATH. Install one (https://nodejs.org or https://bun.sh) and re-run. Nothing was written."
    fi
    ;;
esac

# ── Source: this checkout, or a shallow clone of the channel's branch ────────
if [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/installer/dist/guild-installer.js" ]; then
  exec "$RUNTIME" "$SCRIPT_DIR/installer/dist/guild-installer.js" "$@"
fi

CHANNEL="${GUILD_CHANNEL:-stable}"
prev=""
for arg in "$@"; do
  case "$arg" in
    --channel=*) CHANNEL="${arg#--channel=}" ;;
  esac
  [ "$prev" = "--channel" ] && CHANNEL="$arg"
  prev="$arg"
done
case "$CHANNEL" in
  stable) REF="${GUILD_SOURCE_REF:-main}" ;;
  beta|next) REF="${GUILD_SOURCE_REF:-next}" ;;
  *) fail "unknown --channel: $CHANNEL (expected stable|beta)" ;;
esac

command -v git >/dev/null 2>&1 || fail "git is needed to fetch Guild (channel $CHANNEL). Nothing was written."
REPO="${GUILD_SOURCE_REPO:-https://github.com/lookatitude/guild.git}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
printf '[guild] fetching %s (%s) from %s\n' "$REF" "$CHANNEL" "$REPO"
git clone --quiet --depth 1 --branch "$REF" "$REPO" "$TMP/guild"
if [ ! -f "$TMP/guild/installer/dist/guild-installer.js" ]; then
  # A ref released before the compiled installer: run that ref's own install.sh
  # exactly as `curl | bash` would, so older channels keep installing.
  [ -f "$TMP/guild/install.sh" ] || fail "$REF has neither installer/dist/guild-installer.js nor install.sh."
  set +e
  GUILD_SOURCE_REF="$REF" bash -s -- "$@" < "$TMP/guild/install.sh"
  status=$?
  set -e
  exit "$status"
fi
set +e
"$RUNTIME" "$TMP/guild/installer/dist/guild-installer.js" --source-clone --source-ref "$REF" "$@"
status=$?
set -e
exit "$status"
