/**
 * The tool sandbox: one interface, one provider per platform.
 *
 * A provider wraps a tool's command so that it can read only the system runtime,
 * its own tool folder and its declared read paths, write only its declared write
 * paths, and reach the network only when its policy allows it. Providers:
 *
 *   host        the host's own sandbox, where the host registry records a
 *               verified launcher for it (none is verified today)
 *   bubblewrap  Linux, when `bwrap` is installed and can create its namespaces
 *   seatbelt    macOS, through /usr/bin/sandbox-exec
 *
 * Where no provider is available the tool does not run unless its approval
 * carries the unconfined line for this platform. Adding a platform is one more
 * provider in SANDBOX_PROVIDERS; tool code does not change.
 */

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { envVar } from "../../state";
import { UNCONFINED_LINE, type ToolApproval } from "./tool-approval";

export interface ConfinementSpec {
  /** The command to run: interpreter, script, fixed and call arguments. */
  argv: readonly string[];
  cwd: string;
  /** Absolute paths the tool may read (its folder and its declared read paths). */
  readPaths: readonly string[];
  /** Absolute paths the tool may write (and read). */
  writePaths: readonly string[];
  network: "none" | "allow";
}

export interface WrappedCommand {
  argv: string[];
}

export interface SandboxProvider {
  readonly id: string;
  available(): boolean;
  wrap(spec: ConfinementSpec): WrappedCommand;
}

/** Resolve symlinks where the path exists (macOS /tmp is /private/tmp). */
export function realAbsolute(p: string): string {
  const abs = path.resolve(p);
  try {
    return fs.realpathSync(abs);
  } catch {
    const parent = path.dirname(abs);
    return parent === abs ? abs : path.join(realAbsolute(parent), path.basename(abs));
  }
}

/** The install prefix of the interpreter (two levels above its binary), so its libraries load. */
function interpreterPrefix(argv: readonly string[]): string | null {
  const first = argv[0];
  if (first === undefined || !path.isAbsolute(first)) return null;
  return path.dirname(path.dirname(realAbsolute(first)));
}

// ── macOS: seatbelt ─────────────────────────────────────────────────────────

const SEATBELT_BIN = "/usr/bin/sandbox-exec";
const DARWIN_RUNTIME_READ = ["/usr", "/bin", "/sbin", "/System", "/Library", "/private/etc", "/dev", "/opt/homebrew"];

function sbString(p: string): string {
  return `"${p.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** The seatbelt profile for one spec. Exported so a test can read it. */
export function seatbeltProfile(spec: ConfinementSpec): string {
  const prefix = interpreterPrefix(spec.argv);
  const reads = [...DARWIN_RUNTIME_READ, ...(prefix ? [prefix] : []), ...spec.readPaths, ...spec.writePaths].map(realAbsolute);
  const writes = spec.writePaths.map(realAbsolute);
  const rules = [
    "(version 1)",
    "(allow default)",
    // Reads: nothing but the runtime and what was declared. Metadata (stat) stays
    // open so path resolution works; file contents do not.
    "(deny file-read* (subpath \"/\"))",
    "(allow file-read-metadata)",
    `(allow file-read* (literal "/") ${reads.map((p) => `(subpath ${sbString(p)})`).join(" ")})`,
    "(deny file-write* (subpath \"/\"))",
    `(allow file-write* (literal "/dev/null") (literal "/dev/tty") ${writes.map((p) => `(subpath ${sbString(p)})`).join(" ")})`,
  ];
  if (spec.network === "none") rules.push("(deny network*)");
  return rules.join("\n");
}

export const seatbeltProvider: SandboxProvider = Object.freeze({
  id: "seatbelt",
  available: () => process.platform === "darwin" && fs.existsSync(SEATBELT_BIN),
  wrap: (spec: ConfinementSpec): WrappedCommand => ({ argv: [SEATBELT_BIN, "-p", seatbeltProfile(spec), ...spec.argv] }),
});

// ── Linux: bubblewrap ───────────────────────────────────────────────────────

const LINUX_RUNTIME_READ = ["/usr", "/bin", "/sbin", "/lib", "/lib32", "/lib64", "/etc"];

function findOnPath(name: string): string | null {
  for (const dir of (envVar("PATH") ?? "").split(path.delimiter).filter(Boolean)) {
    const p = path.join(dir, name);
    try {
      if ((fs.statSync(p).mode & 0o111) !== 0) return p;
    } catch {
      /* next */
    }
  }
  return null;
}

let bwrapUsable: boolean | undefined;

/** bwrap is installed AND can create its namespaces here (some kernels forbid it). */
function bubblewrapUsable(): boolean {
  if (bwrapUsable !== undefined) return bwrapUsable;
  const bin = process.platform === "linux" ? findOnPath("bwrap") : null;
  bwrapUsable =
    bin !== null &&
    spawnSync(bin, ["--unshare-all", "--die-with-parent", "--ro-bind", "/", "/", "true"], { stdio: "ignore", timeout: 10_000 }).status === 0;
  return bwrapUsable;
}

/** The bwrap argument list for one spec. Exported so a test can read it. */
export function bubblewrapArgs(spec: ConfinementSpec): string[] {
  const args = ["--unshare-all", "--die-with-parent", "--new-session"];
  if (spec.network === "allow") args.push("--share-net");
  for (const p of LINUX_RUNTIME_READ) args.push("--ro-bind-try", p, p);
  // No host /tmp: TMPDIR points the tool at its scratch dir, a declared write path.
  args.push("--proc", "/proc", "--dev", "/dev");
  const prefix = interpreterPrefix(spec.argv);
  if (prefix) args.push("--ro-bind-try", prefix, prefix);
  for (const p of spec.readPaths.map(realAbsolute)) args.push("--ro-bind-try", p, p);
  for (const p of spec.writePaths.map(realAbsolute)) args.push("--bind-try", p, p);
  const cwd = realAbsolute(spec.cwd);
  // The sandbox root is a tmpfs; --dir makes cwd in it. Remount that root read-only
  // so a write outside the declared binds fails instead of landing in the tmpfs.
  // Non-recursive: the --bind write paths, /proc and /dev keep their own flags.
  args.push("--dir", cwd, "--remount-ro", "/", "--chdir", cwd, "--");
  return args;
}

export const bubblewrapProvider: SandboxProvider = Object.freeze({
  id: "bubblewrap",
  available: bubblewrapUsable,
  wrap: (spec: ConfinementSpec): WrappedCommand => ({ argv: [findOnPath("bwrap") ?? "bwrap", ...bubblewrapArgs(spec), ...spec.argv] }),
});

// ── The host's own sandbox ──────────────────────────────────────────────────

/**
 * A host's sandbox launcher. `argv` is the launcher; `{policy}` in it is replaced
 * by the spec as JSON and the command follows `--`. Only a launcher recorded as
 * verified for the session's host is used (KTD5).
 */
export interface HostSandboxLauncher {
  host: string;
  argv: readonly string[];
  verified: boolean;
}

/** Hosts whose own sandbox enforces Guild's declared paths. None is verified today. */
export const HOST_SANDBOX_LAUNCHERS: readonly HostSandboxLauncher[] = Object.freeze([]);

export function hostSandboxProvider(hostId: string | null, launchers: readonly HostSandboxLauncher[] = HOST_SANDBOX_LAUNCHERS): SandboxProvider {
  const launcher = launchers.find((l) => l.host === hostId && l.verified);
  return Object.freeze({
    id: "host",
    available: () => launcher !== undefined,
    wrap: (spec: ConfinementSpec): WrappedCommand => {
      if (launcher === undefined) throw new Error("no verified host sandbox for this session");
      const policy = JSON.stringify({
        read_paths: spec.readPaths.map(realAbsolute),
        write_paths: spec.writePaths.map(realAbsolute),
        network: spec.network,
        cwd: realAbsolute(spec.cwd),
      });
      return { argv: [...launcher.argv.map((a) => (a === "{policy}" ? policy : a)), "--", ...spec.argv] };
    },
  });
}

// ── Selection ───────────────────────────────────────────────────────────────

/** The platform providers, in preference order after the host's own. */
export const SANDBOX_PROVIDERS: readonly SandboxProvider[] = Object.freeze([bubblewrapProvider, seatbeltProvider]);

/** The first available provider: the host's own, then the platform's. */
export function selectSandboxProvider(
  hostId: string | null,
  providers: readonly SandboxProvider[] = SANDBOX_PROVIDERS,
  launchers: readonly HostSandboxLauncher[] = HOST_SANDBOX_LAUNCHERS,
): SandboxProvider | null {
  for (const p of [hostSandboxProvider(hostId, launchers), ...providers]) if (p.available()) return p;
  return null;
}

export type ConfinementPlan =
  | { mode: "sandboxed"; provider: SandboxProvider }
  | { mode: "unconfined"; line: typeof UNCONFINED_LINE }
  | { mode: "refused"; reason: string };

/**
 * Sandboxed when a provider exists. With none, unconfined only when the approval
 * carries the unconfined line for this platform; otherwise refused.
 */
export function planConfinement(
  provider: SandboxProvider | null,
  approval: Pick<ToolApproval, "unconfined"> | null,
  platform: string = process.platform,
): ConfinementPlan {
  if (provider !== null) return { mode: "sandboxed", provider };
  if (approval !== null && approval.unconfined.includes(platform)) return { mode: "unconfined", line: UNCONFINED_LINE };
  return {
    mode: "refused",
    reason: `no tool sandbox is available on ${platform}, and the approval does not carry "${UNCONFINED_LINE}" for it`,
  };
}
