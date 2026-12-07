/**
 * hooks/update-check.ts — SessionStart update signal (plugin-update-lifecycle
 * G1 AC-1..AC-5, AC-8; channel-aware per G1-CH; Claude-family hosts).
 *
 * Deterministic, offline-fast, fail-open:
 *   - NEVER hits the network in the SessionStart path. It reads the machine
 *     cache (~/.guild/update-check.json) and, when the cache is older than the
 *     configured cadence, spawns ITSELF detached with --refresh to do the one
 *     `git ls-remote` in the background — the signal appears next session.
 *   - Dev installs (working checkout / operator symlink) are silent (AC-5).
 *   - `defaults.update.mode: off` silences everything; `notify` (default)
 *     prints the one-line signal; `auto` additionally stages the headless
 *     marketplace update (effective NEXT session — Claude Code loads plugins
 *     at startup), once per available target (staged-marker dedupe).
 *   - Any error → exit 0 silent. Session start is never blocked or slowed.
 *
 * Wrapper hosts get the same core via `guild-run update` + install.sh --update;
 * this hook is the Claude-family apply adapter (see release-discipline + the
 * initiative's G1-ALL table).
 */

import { defineHook, hookExit, HookExit } from "./lib/hook-io.js";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { spawn, spawnSync } from "child_process";
import {
  cacheIsFresh,
  cachePath,
  computeSignal,
  readCache,
  readNativeHostIdentity,
  refreshCache,
  renderSignalLine,
  resolveInstallState,
  type UpdateMode,
  updateCapsForHost,
  RECEIPT_BASENAME,
  RECEIPT_SCHEMA,
} from "../src/domains/distribution/package/update-check";
import { durableGuildDir } from "../src/domains/state";
import { ensureStorageLayout } from "../scripts/lib/state/ensure-storage-layout";
import { HOOK_HOST_REGISTRY_ID, isHookHost } from "../src/runtime/hooks/hosts";

function readUpdateConfig(cwd: string): { mode: UpdateMode; cadenceHours: number } {
  const defaults = { mode: "notify" as UpdateMode, cadenceHours: 24 };
  try {
    // The REAL config source of truth (AC-6): workspace + local + project
    // layering with deep merge — never a raw single-file read (codex G-lane
    // MAJOR: a workspace-level `defaults.update.mode: off` must be honored).
    const { resolveSettings } = require("../src/domains/config") as {
      resolveSettings: (o: { cwd: string }) => { config: Record<string, unknown> };
    };
    const parsed = resolveSettings({ cwd }).config as {
      defaults?: { update?: { mode?: string; cadence_hours?: number } };
    };
    const u = parsed.defaults?.update ?? {};
    const mode =
      u.mode === "auto" || u.mode === "notify" || u.mode === "off"
        ? (u.mode as UpdateMode)
        : defaults.mode;
    const cadenceHours =
      typeof u.cadence_hours === "number" && u.cadence_hours > 0
        ? u.cadence_hours
        : defaults.cadenceHours;
    return { mode, cadenceHours };
  } catch {
    return defaults;
  }
}

function stagedMarkerPath(): string {
  return path.join(durableGuildDir(os.homedir()), "update-staged.json");
}

/** true when an auto-update for this exact target was already staged. */
function alreadyStaged(target: string): boolean {
  try {
    const m = JSON.parse(fs.readFileSync(stagedMarkerPath(), "utf8")) as {
      target?: string;
    };
    return m.target === target;
  } catch {
    return false;
  }
}

function markStaged(target: string): void {
  try {
    fs.mkdirSync(path.dirname(stagedMarkerPath()), { recursive: true });
    fs.writeFileSync(
      stagedMarkerPath(),
      JSON.stringify({ target, staged_at: new Date().toISOString() }) + "\n",
      "utf8"
    );
  } catch {
    // marker is best-effort; worst case we re-stage the same update
  }
}

/**
 * The file to re-launch for the detached refresh. Compiled, this module lives
 * inside the shared hook bundle, so `__filename` is that bundle, not this hook:
 * the per-hook entry beside it is the one that runs update-check alone.
 */
function selfEntry(): string {
  return /^update-check\.[cm]?[jt]s$/.test(path.basename(__filename)) ? __filename : path.join(path.dirname(__filename), "update-check.js");
}

function spawnDetached(cmd: string, args: string[]): void {
  try {
    const child = spawn(cmd, args, {
      detached: true,
      stdio: "ignore",
    });
    child.unref();
  } catch {
    // fail-open
  }
}

/**
 * An update command as argv steps, or null when it needs a shell. Only plain
 * `a b c && d e f` chains run without one; anything with a pipe, a quote, a
 * redirect or an expansion is left for the operator to run.
 */
export function commandSteps(command: string): string[][] | null {
  if (/[|;<>$`"'\\(){}*?~#]/.test(command.replace(/&&/g, ""))) return null;
  const steps = command.split("&&").map((step) => step.trim().split(/\s+/).filter((t) => t.length > 0));
  return steps.length > 0 && steps.every((s) => s.length > 0) ? steps : null;
}

/** Detached worker: run the host's staged update, one step at a time, stopping at the first failure. */
function applyUpdate(hostId: string): void {
  const command = updateCapsForHost(hostId)?.command ?? null;
  const steps = command === null ? null : commandSteps(command);
  if (steps === null) return;
  for (const [file, ...args] of steps) {
    const r = spawnSync(file as string, args, { stdio: "ignore" });
    if (r.error || r.status !== 0) return;
  }
}

function main(): void {
  // Detached worker mode: the single networked call, then exit.
  if (process.argv.includes("--refresh")) {
    refreshCache({});
    return;
  }
  const applyAt = process.argv.indexOf("--apply");
  if (applyAt >= 0) {
    applyUpdate(process.argv[applyAt + 1] ?? "");
    return;
  }

  const pluginRoot =
    process.env["GUILD_PLUGIN_ROOT"] ?? process.env["CLAUDE_PLUGIN_ROOT"];
  if (!pluginRoot) return;
  // KTD23: detect only; a future project layout is not read or written here.
  try {
    ensureStorageLayout(process.cwd(), { detectOnly: true });
  } catch {
    return;
  }

  const { mode, cadenceHours } = readUpdateConfig(process.cwd());
  if (mode === "off") return;

  // Which host is this signal for? The per-host package's hook manifest names
  // its own host (`--host codex-cli`), so no detection is needed and no receipt
  // is required — a host-native install that never wrote one still gets the
  // right command. Absent the flag we stay on the Claude default, which is what
  // hooks/hooks.json has always meant.
  const hostArg = process.argv.indexOf("--host");
  let hostId = "claude-code-cli";
  if (hostArg !== -1) {
    const raw = process.argv[hostArg + 1];
    // A trailing `--host`, or `--host --refresh`, must NOT collapse to
    // undefined: computeSignal treats an undefined hostId as permission to use
    // the coarse hostKind fallback, which would name the agents-file installer
    // command on a host we cannot identify. Keep it a defined-but-unknown
    // string so the AC-7 row lookup fails and the command comes back null.
    hostId = raw === undefined || raw.startsWith("-") || raw === "" ? "unknown-host" : raw;
    // Under the one hook entry the flag names a hook host (`--host codex`), not a registry id.
    if (isHookHost(hostId)) hostId = HOOK_HOST_REGISTRY_ID[hostId];
  }
  const caps = updateCapsForHost(hostId);
  // AC-7 honesty: an unknown id yields caps === null, computeSignal then emits
  // command: null, and renderSignalLine degrades rather than naming a wrong one.
  const hostKind: "claude" | "wrapper" | "agents-file" =
    caps?.apply === "marketplace_cli" ? "claude" : caps?.apply === "self_update" ? "wrapper" : "agents-file";

  const nativeIdentity = readNativeHostIdentity(hostId, pluginRoot);
  let state = resolveInstallState(pluginRoot, { nativeIdentity });
  if (state.channel === "dev") return; // AC-5: dev installs are silent

  const cacheFile = cachePath();
  const cache = readCache(cacheFile);

  // RECEIPT MINTING for host-native installs (xhrd-wi-05 / G5). A `codex
  // plugin add` (or any host-native install path) runs no Guild code at
  // install time, so the package has no guild-install-receipt.json and
  // the receipt-consuming tools have nothing to read. The first session start
  // IS the earliest Guild code that runs — mint a receipt here only when the
  // channel is unambiguous, PACKAGE-LOCAL ONLY:
  //   - version from the package's own manifest (state.version — the per-host
  //     probe order landed in readInstalledVersion);
  //   - Claude/Codex host registries are consulted before this fallback and
  //     supply channel + commit without requiring `.git` in the package cache;
  //   - when no host identity exists, a canonical `-beta.N` version is
  //     ambiguous because short-path main and next can carry identical bytes;
  //     do not mint a permanent channel-bearing receipt from that guess unless
  //     the launcher declares GUILD_ACTIVATION_CHANNEL=beta (the conformance
  //     capture does, from the attested release identity).
  //   - NEVER written to ~/.guild/receipts. The machine registry is the
  //     installer's ledger: a minted machine receipt would make
  //     `install.sh --update` re-render and RE-REGISTER the marketplace,
  //     silently converting a user's git registration into a frozen local one.
  //     --update's contract for native installs is detect-and-advise, and this
  //     deliberately keeps it that way.
  // Fail-open: an unwritable package root (or an existing receipt) skips.
  const versionDerivedBeta =
    state.version !== null && /^\d+\.\d+\.\d+-beta\.(?:0|[1-9]\d*)$/.test(state.version);
  const launcherDeclaredBeta = versionDerivedBeta && process.env["GUILD_ACTIVATION_CHANNEL"] === "beta";

  // CHANNEL-UNDETERMINED (C-UPDATE): a candidate-shaped version with no host
  // identity and no launcher declaration cannot establish a channel. Mint
  // nothing, claim nothing — version shape never establishes a channel, and a
  // stable-tag comparison here would assert an installed channel we do not
  // know. Emit the honest informational loss and keep the cache warm so the
  // signal returns the moment identity is known. Startup is never blocked.
  if (state.source === "default" && versionDerivedBeta && !launcherDeclaredBeta) {
    if (!cacheIsFresh(cache, cadenceHours, new Date())) {
      spawnDetached(process.execPath, [selfEntry(), "--refresh"]);
    }
    process.stdout.write(
      `[guild-update] channel undetermined: installed version ${state.version} is candidate-shaped but no host registry identity was found — update checks are paused for this install until its channel is known.\n`
    );
    return;
  }

  if (state.source === "default" && state.version && (!versionDerivedBeta || launcherDeclaredBeta)) {
    try {
      const receiptPath = path.join(pluginRoot, RECEIPT_BASENAME);
      const receiptChannel = launcherDeclaredBeta ? "beta" : state.channel;
      const descriptor = fs.openSync(
        receiptPath,
        fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW,
        0o600,
      );
      try {
        if (!fs.fstatSync(descriptor).isFile()) throw new Error("receipt target is not a regular file");
        fs.writeFileSync(
          descriptor,
          JSON.stringify(
            {
              schema_version: RECEIPT_SCHEMA,
              host: hostId,
              channel: receiptChannel,
              ref: receiptChannel === "beta" ? "next" : "main",
              commit: null,
              version: state.version,
              installed_at: new Date().toISOString(),
              minted_by: "update-check-session-start",
              // Honesty marker: only an unambiguous stable/main DEFAULT or a
              // launcher-declared beta reaches this branch. Other
              // candidate-shaped packages without host identity mint nothing.
              // Nothing may clone from this receipt: codex-cli's capability
              // row is reinstall_command (never self_update), so the receipt
              // is identification-only.
              managed_by: "host-native",
              channel_confidence: launcherDeclaredBeta ? "launcher-declared" : "assumed-default",
            },
            null,
            2
          ) + "\n"
        );
        fs.fsyncSync(descriptor);
      } finally {
        fs.closeSync(descriptor);
      }
    } catch {
      // fail-open — the signal below still works without a receipt
    }
  }

  // Launcher authority binds this session's channel INDEPENDENTLY of receipt
  // persistence: an unwritable package root must not leave the pre-mint
  // "default stable" state announcing a stable update for a declared beta
  // (codex G-lane F02 rounds 1+2).
  if (launcherDeclaredBeta && state.source === "default") {
    state = { ...state, channel: "beta" };
  }

  // Background refresh when stale — the signal from a fresh check lands next
  // session; THIS session never waits on the network (AC-4).
  if (!cacheIsFresh(cache, cadenceHours, new Date())) {
    spawnDetached(process.execPath, [selfEntry(), "--refresh"]);
  }

  const signal = computeSignal({ state, cache, hostKind, hostId });
  const line = renderSignalLine(signal);
  if (!line) return;

  // AUTO MODE IS GATED ON auto_capable, not merely on having a command.
  // Every non-Claude host declares `auto_capable: false`: their commands
  // either need machine state a native install lacks (a receipt) or hand
  // control to the HOST's own manager (codex, option A: install.sh --update).
  // Spawning such a command headlessly and then marking the target staged
  // would report success for an update that never applied. A host that cannot
  // auto-apply degrades to notify-only, which is the honest signal.
  if (mode === "auto" && caps?.auto_capable !== true) {
    // Only point at "the command above" when the signal actually carries one:
    // a fail-closed unknown host has command: null, so that instruction would
    // reference something that was never printed.
    const followUp = signal.command
      ? "run the command above."
      : "and no update command is known for this host — see the Guild docs.";
    process.stdout.write(`${line}\n[guild-update] auto mode: ${hostId} cannot auto-apply — ${followUp}\n`);
    return;
  }

  if (mode === "auto" && caps !== null && caps.command !== null) {
    // Stage per host: the marker keyed on target alone meant Claude staging
    // version X made every other host report "already staged" for X.
    const target = `${hostId}@${signal.available ?? ""}`;
    if (!alreadyStaged(target)) {
      // Headless staged update (OQ-2 resolved: non-TTY-safe CLI; takes effect
      // next session). The command comes from the AC-7 capability row, NOT a
      // hardcoded Claude chain — auto-mode on a non-Claude host used to run
      // `claude …`, which is simply the wrong binary. A host with no declared
      // apply command stages nothing and falls through to notify-only.
      // No shell: a detached copy of this hook runs the host's update steps
      // directly, taking the command from the capability row, never from argv.
      spawnDetached(process.execPath, [selfEntry(), "--apply", hostId]);
      markStaged(target);
      process.stdout.write(
        `${line}\n[guild-update] auto mode: update staged — it takes effect next session.\n`
      );
      return;
    }
    process.stdout.write(
      `${line}\n[guild-update] auto mode: already staged — restart to apply.\n`
    );
    return;
  }

  process.stdout.write(`${line}\n`);
}

export const hook = defineHook({
  name: "update-check",
  main: () => {
    try {
      main();
    } catch (err) {
      // AC-4: never block or noise session start on an error path.
      if (err instanceof HookExit) throw err;
    }
    hookExit(0);
  },
  fatal: () => hookExit(0),
});
