/**
 * scripts/lib/update-check.ts
 *
 * Channel-aware update detection (plugin-update-lifecycle G1 + G1-CH + G1-ALL).
 *
 * Core model — host-neutral:
 *   channel      = dev | stable (main) | beta (next), resolved from the install
 *                  itself (never guessed): a dev checkout/symlink wins; a Claude
 *                  marketplace clone's .git HEAD names the pinned branch; a
 *                  wrapper/agents-file install carries a guild.install_receipt.v1.
 *   staleness    = stable: installed semver < latest v* tag
 *                  beta:   installed commit SHA ≠ remote heads/next SHA
 *   remote state = ONE `git ls-remote` (tags + heads) against the source repo,
 *                  cached machine-level with a TTL. Session start NEVER hits the
 *                  network: the hook reads the cache and spawns a detached
 *                  refresh when the cache is stale (AC-4 fail-open).
 *
 * Every network/filesystem seam is injectable for tests.
 */

import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { execFileSync } from "child_process";
import {
  claudeConfigRoots,
  codexConfigHome,
  HOST_REGISTRY_ROWS,
  selectCodexMarketplaceIdentity,
  type HostId,
} from "../../src/domains/config";
import type { UpdateCaps } from "../../src/domains/config/index";
import { durableGuildDir } from "../../src/domains/state";

export const SOURCE_REPO_DEFAULT = "https://github.com/lookatitude/guild.git";
export const CACHE_SCHEMA = "guild.update_check_cache.v1";
export const RECEIPT_SCHEMA = "guild.install_receipt.v1";
export const RECEIPT_BASENAME = "guild-install-receipt.json";

export type Channel = "dev" | "stable" | "beta";
export type UpdateMode = "auto" | "notify" | "off";

// ── Semver ──────────────────────────────────────────────────────────────────

/**
 * Parse a FULL RELEASE "v2.1.0" / "2.1.0". Returns null for anything carrying a
 * prerelease suffix — that rejection is load-bearing: `latestStableTag` uses this
 * as its "is this a stable tag" predicate, so stable installs never target an rc.
 * To ORDER two versions (either of which may be a prerelease) use `semverLt`.
 */
export function parseSemver(v: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  if (!m) return null;
  return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
}

interface ComparableVersion {
  triple: [number, number, number];
  /** Dot-separated prerelease identifiers; empty ⇒ a full release. */
  prerelease: string[];
}

/**
 * Parse for COMPARISON — accepts an optional prerelease suffix.
 *
 * The installed version is NOT always a full release: the beta channel carries a
 * prerelease identifier (`2.5.0-beta.1`) precisely so a user can tell the channels
 * apart. `parseSemver` rejects those, and `semverLt` returning false on an
 * unparseable input meant every prerelease install reported "up-to-date" forever —
 * the exact silent-staleness failure the Codex update-check work exists to prevent.
 */
function parseComparable(v: string): ComparableVersion | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(v.trim());
  if (!m) return null;
  return {
    triple: [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)],
    prerelease: m[4] ? m[4].split(".") : [],
  };
}

/** SemVer §11 identifier comparison: numerics compare numerically and rank below alphanumerics. */
function comparePrereleaseIds(a: string, b: string): number {
  const aNum = /^\d+$/.test(a);
  const bNum = /^\d+$/.test(b);
  if (aNum && bNum) return Number(a) - Number(b);
  if (aNum) return -1;
  if (bNum) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * `a < b` under SemVer §11 precedence — including the prerelease rules a bare
 * triple compare gets wrong: equal triples make a version WITH a prerelease LOWER
 * than one without (2.5.0-beta.1 < 2.5.0), and two prereleases compare
 * identifier-by-identifier. Unparseable input still yields false (never claim an
 * update we cannot justify).
 */
export function semverLt(a: string, b: string): boolean {
  const pa = parseComparable(a);
  const pb = parseComparable(b);
  if (!pa || !pb) return false;
  for (let i = 0; i < 3; i++) {
    if (pa.triple[i] !== pb.triple[i]) return pa.triple[i] < pb.triple[i];
  }
  // Equal triples: a prerelease precedes its own release.
  if (pa.prerelease.length === 0 || pb.prerelease.length === 0) {
    return pa.prerelease.length > 0 && pb.prerelease.length === 0;
  }
  const shared = Math.min(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < shared; i++) {
    const cmp = comparePrereleaseIds(pa.prerelease[i], pb.prerelease[i]);
    if (cmp !== 0) return cmp < 0;
  }
  // A larger set of identifiers has higher precedence when all preceding ones are equal.
  return pa.prerelease.length < pb.prerelease.length;
}

/** Highest full-release v* tag (prereleases excluded — stable never targets an rc). */
export function latestStableTag(tags: string[]): string | null {
  let best: string | null = null;
  for (const t of tags) {
    if (!parseSemver(t)) continue;
    if (best === null || semverLt(best, t)) best = t;
  }
  return best;
}

// ── ls-remote parsing ───────────────────────────────────────────────────────

export interface RemoteState {
  latest_tag: string | null;
  next_head_sha: string | null;
  main_head_sha: string | null;
}

/** Parse `git ls-remote --tags --heads <repo>` output. */
export function parseLsRemote(raw: string): RemoteState {
  const tags: string[] = [];
  let next: string | null = null;
  let main: string | null = null;
  for (const line of raw.split("\n")) {
    const m = /^([0-9a-f]{40})\s+(\S+)$/.exec(line.trim());
    if (!m) continue;
    const [, sha, ref] = m;
    if (ref === "refs/heads/next") next = sha;
    else if (ref === "refs/heads/main") main = sha;
    else if (ref.startsWith("refs/tags/v") && !ref.endsWith("^{}")) {
      tags.push(ref.slice("refs/tags/".length));
    }
  }
  return { latest_tag: latestStableTag(tags), next_head_sha: next, main_head_sha: main };
}

// ── Channel resolution ──────────────────────────────────────────────────────

export interface InstallReceipt {
  schema_version: string;
  host: string;
  channel: "stable" | "beta";
  ref: string;
  commit: string | null;
  version: string;
  installed_at: string;
}

export interface InstallState {
  channel: Channel;
  /** Installed plugin.json version. */
  version: string | null;
  /** Installed commit SHA when known (marketplace clone HEAD or receipt). */
  commit: string | null;
  /** How the channel was determined — for the signal line + telemetry. */
  source: "dev-checkout" | "marketplace-clone" | "receipt" | "host-registry" | "default";
}

export interface NativeHostIdentity {
  channel: "stable" | "beta";
  commit: string;
}

/**
 * Recover channel + commit from host-owned registries for package caches that
 * intentionally omit `.git`. This is the external identity needed when main
 * and next publish byte-identical candidate manifests during the short release
 * path; version shape alone cannot distinguish their source channel.
 */
export function readNativeHostIdentity(
  hostId: string,
  pluginRoot: string,
  opts: {
    homedir?: string;
    codexHome?: string;
    claudeConfigDir?: string;
    fsi?: typeof fs;
  } = {}
): NativeHostIdentity | null {
  const fsi = opts.fsi ?? fs;
  const home = opts.homedir ?? os.homedir();
  const realPath = (value: string): string => {
    try {
      return fsi.realpathSync(value);
    } catch {
      return value;
    }
  };
  const isSha = (value: unknown): value is string =>
    typeof value === "string" && /^[0-9a-f]{40}$/.test(value);

  if (hostId === "claude-code-cli" || hostId === "claude-code-app" || hostId === "claude-code-web") {
    const roots = claudeConfigRoots({
      homedir: home,
      claudeConfigDir: opts.claudeConfigDir ?? process.env.CLAUDE_CONFIG_DIR,
      joiner: path.join,
    });
    for (const configRoot of roots) {
      try {
        const installed = JSON.parse(
          fsi.readFileSync(path.join(configRoot, "plugins", "installed_plugins.json"), "utf8")
        ) as { plugins?: Record<string, unknown> };
        const plugins = installed.plugins ?? {};

        // Enumerate EVERY registered plugin alias and select by PHYSICAL install
        // identity (realpath match against this package root) — never by a
        // guessed "guild@guild" spelling (C-UPDATE identity.selection).
        const matches: Array<{ marketplace: string; commit: string }> = [];
        let malformedMatch = false;
        for (const aliasKey of Object.keys(plugins)) {
          const rawEntries = plugins[aliasKey];
          const entries = Array.isArray(rawEntries) ? rawEntries : rawEntries ? [rawEntries] : [];
          for (const candidate of entries) {
            if (typeof candidate !== "object" || candidate === null) continue;
            const { installPath, gitCommitSha } = candidate as Record<string, unknown>;
            if (typeof installPath !== "string" || realPath(installPath) !== realPath(pluginRoot)) continue;
            // This registration NAMES our physical install. A malformed commit
            // on it is ambiguity about this very package, not noise to skip
            // (codex G-lane F4): record it so the identity refuses below.
            if (!isSha(gitCommitSha)) {
              malformedMatch = true;
              continue;
            }
            const at = aliasKey.lastIndexOf("@");
            matches.push({
              marketplace: at > 0 ? aliasKey.slice(at + 1) : aliasKey,
              commit: gitCommitSha,
            });
          }
        }
        if (malformedMatch) return null;
        if (matches.length === 0) continue;
        // Conflicting registrations of the SAME physical install refuse: an
        // ambiguous identity never establishes a channel (F01-AC3).
        const first = matches[0];
        if (matches.some((m) => m.commit !== first.commit || m.marketplace !== first.marketplace)) {
          return null;
        }

        const known = JSON.parse(
          fsi.readFileSync(path.join(configRoot, "plugins", "known_marketplaces.json"), "utf8")
        ) as Record<string, { installLocation?: unknown } | undefined>;
        const installLocation = known[first.marketplace]?.installLocation;
        if (typeof installLocation !== "string") continue;
        const gitDir = resolveGitDir(path.join(realPath(installLocation), ".git"), fsi);
        if (!gitDir) continue;
        const branch = readGitHead(gitDir, fsi).branch;
        // Only the known channel branches establish identity; anything else
        // refuses rather than deriving a channel from version shape.
        if (branch !== "main" && branch !== "next") return null;
        return { channel: branch === "next" ? "beta" : "stable", commit: first.commit };
      } catch {
        // Try the next supported Claude config root.
      }
    }
    return null;
  }

  if (hostId === "codex-cli" || hostId === "codex-app") {
    try {
      const configuredCodexHome = codexConfigHome({
        homedir: home,
        codexHome: opts.codexHome ?? process.env.CODEX_HOME,
        joiner: path.join,
      });
      // PHYSICAL binding (codex G-lane F1): the Codex registry describes the
      // packages Codex manages under its own home. A package root OUTSIDE
      // CODEX_HOME is not the install the registry names, so its entries must
      // not establish this package's identity.
      const realCodexHome = realPath(configuredCodexHome);
      const realRoot = realPath(pluginRoot);
      if (realRoot !== realCodexHome && !realRoot.startsWith(realCodexHome + path.sep)) {
        return null;
      }
      const raw = fsi.readFileSync(path.join(configuredCodexHome, "config.toml"), "utf8");
      // Shared fail-closed parser (config domain): duplicate/unsafe keys,
      // malformed documents, unknown refs, non-SHA revisions, and alias
      // conflicts all refuse (status !== "selected") instead of guessing.
      const selection = selectCodexMarketplaceIdentity(raw);
      if (selection.status !== "selected") return null;
      // Per-alias physical binding, tightened to what is OBSERVABLE and
      // order-independent across AGREEING aliases: when any agreeing alias's
      // conventional marketplace directory exists on disk, the package root
      // must sit inside one of them — a sibling package under CODEX_HOME is
      // not the install those registrations name. When no such directory is
      // observable we do not guess a layout (C-UPDATE: roots/aliases are never
      // guessed) and CODEX_HOME containment stands.
      let sawAliasDir = false;
      for (const alias of selection.aliases) {
        // An alias participates in path binding only as a SINGLE directory
        // name: "..", ".", or separator-bearing aliases would traverse out of
        // the marketplaces root and bind unrelated packages (codex G-lane R4).
        if (alias === "." || alias === ".." || /[/\\]/.test(alias)) continue;
        const aliasDir = path.join(configuredCodexHome, "marketplaces", alias);
        try {
          if (!fsi.statSync(aliasDir).isDirectory()) continue;
        } catch {
          continue; // this alias's layout is not observable
        }
        sawAliasDir = true;
        const realAliasDir = realPath(aliasDir);
        if (realRoot === realAliasDir || realRoot.startsWith(realAliasDir + path.sep)) {
          return selection.identity;
        }
      }
      return sawAliasDir ? null : selection.identity;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Resolve a `.git` PATH to the real git directory: a normal clone has a `.git`
 * DIR; a git worktree (and some marketplace layouts) has a `.git` FILE whose
 * content is `gitdir: <path>` — follow it (one level; relative paths resolve
 * against the file's parent). Returns null when neither shape matches.
 */
export function resolveGitDir(
  gitPath: string,
  fsi: Pick<typeof fs, "existsSync" | "readFileSync" | "statSync"> = fs
): string | null {
  try {
    const st = fsi.statSync(gitPath);
    if (st.isDirectory()) return gitPath;
    if (st.isFile()) {
      const m = /^gitdir:\s*(.+)\s*$/m.exec(fsi.readFileSync(gitPath, "utf8"));
      if (!m) return null;
      const target = m[1].trim();
      return path.isAbsolute(target) ? target : path.resolve(path.dirname(gitPath), target);
    }
  } catch {
    // fall through
  }
  return null;
}

/** Read `.git/HEAD` (+ resolve the ref) with plain fs — no git exec. */
export function readGitHead(gitDir: string, fsi: Pick<typeof fs, "existsSync" | "readFileSync"> = fs): {
  branch: string | null;
  sha: string | null;
} {
  const headPath = path.join(gitDir, "HEAD");
  if (!fsi.existsSync(headPath)) return { branch: null, sha: null };
  const head = fsi.readFileSync(headPath, "utf8").trim();
  const refMatch = /^ref:\s*refs\/heads\/(\S+)$/.exec(head);
  if (!refMatch) {
    // Detached HEAD — the content is the SHA itself.
    return { branch: null, sha: /^[0-9a-f]{40}$/.test(head) ? head : null };
  }
  const branch = refMatch[1];
  // A worktree gitdir keeps HEAD locally but shares refs via `commondir`.
  const refRoots = [gitDir];
  const commondirFile = path.join(gitDir, "commondir");
  if (fsi.existsSync(commondirFile)) {
    const common = fsi.readFileSync(commondirFile, "utf8").trim();
    refRoots.push(path.isAbsolute(common) ? common : path.resolve(gitDir, common));
  }
  for (const root of refRoots) {
    const looseRef = path.join(root, "refs", "heads", branch);
    if (fsi.existsSync(looseRef)) {
      const sha = fsi.readFileSync(looseRef, "utf8").trim();
      return { branch, sha: /^[0-9a-f]{40}$/.test(sha) ? sha : null };
    }
    const packed = path.join(root, "packed-refs");
    if (fsi.existsSync(packed)) {
      for (const line of fsi.readFileSync(packed, "utf8").split("\n")) {
        const m = /^([0-9a-f]{40})\s+refs\/heads\/(\S+)$/.exec(line.trim());
        if (m && m[2] === branch) return { branch, sha: m[1] };
      }
    }
  }
  return { branch, sha: null };
}

export function branchToChannel(branch: string | null): Channel {
  if (branch === "next") return "beta";
  return "stable";
}

/**
 * Resolve the install's channel + identity from the plugin root.
 *
 * Order (most-specific wins):
 *  1. DEV — the root (or a symlink target) is a working checkout OUTSIDE the
 *     host's managed plugin area (e.g. the operator's live symlink into
 *     plugin/). Never checked, never auto-updated (AC-5).
 *  2. MARKETPLACE CLONE — the root sits under a managed plugin area AND has a
 *     .git dir: read HEAD branch/SHA (Claude Code; the @next pin is not
 *     exposed, but the clone's checked-out branch IS the channel).
 *  3. RECEIPT — guild-install-receipt.json at the package root (wrapper +
 *     agents-file hosts; written by install.sh).
 *  4. DEFAULT — stable, version-only compare.
 */
export function resolveInstallState(
  pluginRoot: string,
  opts: {
    homedir?: string;
    fsi?: typeof fs;
    nativeIdentity?: NativeHostIdentity | null;
    claudeConfigDir?: string;
  } = {}
): InstallState {
  const fsi = opts.fsi ?? fs;
  const home = opts.homedir ?? os.homedir();
  const real = (() => {
    try {
      return fsi.realpathSync(pluginRoot);
    } catch {
      return pluginRoot;
    }
  })();

  const version = readInstalledVersion(pluginRoot, fsi);
  // Compare in REAL path space on both sides — on macOS the tmp/home tree is
  // symlinked (/var → /private/var), so an unresolved prefix never matches a
  // realpath'd root. The managed area under an explicit CLAUDE_CONFIG_DIR is
  // honored too: a valid custom-root install must never be classified as a dev
  // checkout just because it sits outside ~/.claude (F01-AC2).
  const managedRoots = claudeConfigRoots({
    homedir: home,
    claudeConfigDir: opts.claudeConfigDir ?? process.env.CLAUDE_CONFIG_DIR,
    joiner: path.join,
  }).map((root) => path.join(root, "plugins")).map((m) => {
    try {
      return fsi.realpathSync(m);
    } catch {
      return m;
    }
  });
  const isManaged = managedRoots.some(
    (m) => real === m || real.startsWith(m + path.sep)
  );

  // Handles both clone shape (.git dir) and worktree shape (.git FILE with a
  // gitdir: pointer) — a worktree misread as no-git would silently fall to the
  // stable default and defeat beta SHA staleness (codex G-lane MAJOR).
  const gitDir = resolveGitDir(path.join(real, ".git"), fsi);
  if (gitDir) {
    const { branch, sha } = readGitHead(gitDir, fsi);
    if (!isManaged) {
      return { channel: "dev", version, commit: sha, source: "dev-checkout" };
    }
    return {
      channel: branchToChannel(branch),
      version,
      commit: sha,
      source: "marketplace-clone",
    };
  }

  const receiptPath = path.join(real, RECEIPT_BASENAME);
  if (fsi.existsSync(receiptPath)) {
    try {
      const r = JSON.parse(fsi.readFileSync(receiptPath, "utf8")) as InstallReceipt;
      if (r.schema_version === RECEIPT_SCHEMA) {
        return {
          channel: r.channel === "beta" ? "beta" : "stable",
          version: r.version ?? version,
          commit: r.commit ?? null,
          source: "receipt",
        };
      }
    } catch {
      // fall through to default
    }
  }

  if (opts.nativeIdentity) {
    return {
      channel: opts.nativeIdentity.channel,
      version,
      commit: opts.nativeIdentity.commit,
      source: "host-registry",
    };
  }

  return { channel: "stable", version, commit: null, source: "default" };
}

/**
 * Per-host plugin manifests, in probe order.
 *
 * Reading ONLY `.claude-plugin/plugin.json` silently broke every non-Claude
 * host: a rendered Codex package ships `.codex-plugin/plugin.json`, so version
 * resolution returned null, `computeSignal` saw no installed version, the
 * stable comparison short-circuited to "up-to-date", and the staleness signal
 * emitted NOTHING. The hook fired into silence — which is indistinguishable
 * from being up to date, and is why a Codex install could sit three releases
 * behind without a word (xhrd-wi-04 / G4).
 */
const PLUGIN_MANIFEST_CANDIDATES: ReadonlyArray<readonly [string, string]> = [
  [".claude-plugin", "plugin.json"],
  [".codex-plugin", "plugin.json"],
];

export function readInstalledVersion(pluginRoot: string, fsi: typeof fs = fs): string | null {
  for (const [dir, file] of PLUGIN_MANIFEST_CANDIDATES) {
    try {
      const manifest = JSON.parse(fsi.readFileSync(path.join(pluginRoot, dir, file), "utf8")) as {
        version?: string;
      };
      // Truthy, not merely present: an empty string must fall through to the
      // next candidate rather than masquerade as a resolved version.
      if (typeof manifest.version === "string" && manifest.version.length > 0) return manifest.version;
    } catch {
      // try the next candidate — an absent manifest is not an error here
    }
  }
  return null;
}

// ── Cache ───────────────────────────────────────────────────────────────────

export interface UpdateCache {
  schema_version: string;
  checked_at: string; // ISO
  source_repo: string;
  remote: RemoteState;
}

export function cachePath(homedir: string = os.homedir()): string {
  return path.join(durableGuildDir(homedir), "update-check.json");
}

export function readCache(file: string, fsi: typeof fs = fs): UpdateCache | null {
  try {
    const c = JSON.parse(fsi.readFileSync(file, "utf8")) as UpdateCache;
    return c.schema_version === CACHE_SCHEMA ? c : null;
  } catch {
    return null;
  }
}

export function cacheIsFresh(cache: UpdateCache | null, ttlHours: number, now: Date): boolean {
  if (!cache) return false;
  const age = now.getTime() - Date.parse(cache.checked_at);
  return Number.isFinite(age) && age >= 0 && age < ttlHours * 3600_000;
}

/** Network refresh — the ONLY networked call in the mechanism. Fail-open. */
export function refreshCache(opts: {
  repo?: string;
  file?: string;
  now?: Date;
  runner?: (cmd: string, args: string[]) => string;
  fsi?: typeof fs;
}): UpdateCache | null {
  const repo = opts.repo ?? SOURCE_REPO_DEFAULT;
  const file = opts.file ?? cachePath();
  const fsi = opts.fsi ?? fs;
  const run =
    opts.runner ??
    ((cmd: string, args: string[]) =>
      execFileSync(cmd, args, { encoding: "utf8", timeout: 15_000 }));
  try {
    const raw = run("git", ["ls-remote", "--tags", "--heads", repo]);
    const cache: UpdateCache = {
      schema_version: CACHE_SCHEMA,
      checked_at: (opts.now ?? new Date()).toISOString(),
      source_repo: repo,
      remote: parseLsRemote(raw),
    };
    fsi.mkdirSync(path.dirname(file), { recursive: true });
    fsi.writeFileSync(file, JSON.stringify(cache, null, 2) + "\n", "utf8");
    return cache;
  } catch {
    return null; // offline / rate-limited / no git — silent (AC-4)
  }
}

// ── Staleness decision ──────────────────────────────────────────────────────

/**
 * AC-7: the per-host update capability row is the SoT for how a host checks
 * and applies updates. Unknown host ids return null (callers fall back to the
 * coarse hostKind mapping).
 */
export function updateCapsForHost(hostId: string | undefined): UpdateCaps | null {
  if (!hostId) return null;
  const row = HOST_REGISTRY_ROWS[hostId as HostId];
  return row ? row.capabilities.package.update : null;
}

export interface UpdateSignal {
  update_available: boolean;
  channel: Channel;
  installed: string; // human label: version or short SHA
  available: string | null;
  /** Host-appropriate one-command apply string (AC-3). */
  command: string | null;
  reason:
    | "dev-install"
    | "mode-off"
    | "no-cache"
    | "up-to-date"
    | "stable-newer-tag"
    | "stable-new-commit"
    | "beta-new-commit";
}

export function computeSignal(opts: {
  state: InstallState;
  cache: UpdateCache | null;
  hostKind?: "claude" | "wrapper" | "agents-file";
  /** Registry host id — when given, the AC-7 capability row supplies the command. */
  hostId?: string;
}): UpdateSignal {
  const { state, cache } = opts;
  const short = (sha: string | null) => (sha ? sha.slice(0, 7) : "unknown");
  const installedLabel =
    state.channel === "beta" ? short(state.commit) : state.version ?? "unknown";

  const base = {
    channel: state.channel,
    installed: installedLabel,
    available: null as string | null,
    command: null as string | null,
  };

  if (state.channel === "dev") {
    return { ...base, update_available: false, reason: "dev-install" };
  }
  if (!cache) {
    return { ...base, update_available: false, reason: "no-cache" };
  }

  // Command resolution: the AC-7 capability row wins. The coarse hostKind
  // mapping applies ONLY when the caller supplied no registry id at all — a
  // SUPPLIED-but-unknown id fails closed (command: null; the signal still
  // notifies but claims no mechanism for an unverifiable host).
  const rowCaps = updateCapsForHost(opts.hostId);
  const command =
    opts.hostId !== undefined
      ? rowCaps
        ? rowCaps.command
        : null
      : opts.hostKind === "wrapper"
        ? "guild-run update"
        : opts.hostKind === "agents-file"
          ? "curl -fsSL https://guildstack.dev/install.sh | bash -s -- --update"
          : "claude plugin marketplace update guild && claude plugin update guild@guild";

  if (state.channel === "beta") {
    const remoteSha = cache.remote.next_head_sha;
    if (remoteSha && state.commit && remoteSha !== state.commit) {
      return {
        ...base,
        update_available: true,
        available: short(remoteSha),
        command,
        reason: "beta-new-commit",
      };
    }
    return { ...base, update_available: false, reason: "up-to-date" };
  }

  // stable
  const latest = cache.remote.latest_tag;
  const remoteSha = cache.remote.main_head_sha;
  if (remoteSha && state.commit) {
    if (remoteSha !== state.commit) {
      return {
        ...base,
        update_available: true,
        available: latest ? latest.replace(/^v/, "") : short(remoteSha),
        command,
        reason: "stable-new-commit",
      };
    }
    // Stable installations are branch-backed. When the installed commit is
    // already origin/main, a candidate-valued manifest plus its bare stable
    // tag describes the SAME bytes and must not produce a permanent false
    // update. The tag comparison below remains the fallback for legacy
    // receipts that do not record an installed commit.
    return { ...base, update_available: false, reason: "up-to-date" };
  }
  if (latest && state.version) {
    const installed = parseComparable(state.version);
    const published = parseComparable(latest);
    if (
      installed &&
      published &&
      /^\d+\.\d+\.\d+-beta\.(?:0|[1-9]\d*)$/.test(state.version) &&
      installed.prerelease.length > 0 &&
      published.prerelease.length === 0 &&
      installed.triple.every((part, index) => part === published.triple[index])
    ) {
      // A commit-less stable install may retain the reviewed beta candidate
      // label while the matching bare tag names those exact published bytes.
      // Treat equal cores as the same stable release; otherwise the prompt can
      // never clear because reinstalling main preserves the candidate label.
      return { ...base, update_available: false, reason: "up-to-date" };
    }
  }
  if (latest && state.version && semverLt(state.version, latest)) {
    return {
      ...base,
      update_available: true,
      // The cache stores the tag verbatim ("v2.4.0"); the signal compares and
      // renders VERSIONS, so strip the tag prefix — "2.2.0 → v2.4.0" mixed the
      // two vocabularies (observed live in the v2.4.0 validation pass).
      available: latest.replace(/^v/, ""),
      command,
      reason: "stable-newer-tag",
    };
  }
  return { ...base, update_available: false, reason: "up-to-date" };
}

/** The one-line banner signal (AC-3: channel + installed → available + exact command). */
export function renderSignalLine(sig: UpdateSignal): string | null {
  if (!sig.update_available || !sig.available) return null;
  const channelLabel = sig.channel === "beta" ? "beta (next)" : "stable";
  return (
    `Guild update available on ${channelLabel}: ${sig.installed} → ${sig.available}` +
    (sig.command ? ` — run: ${sig.command}` : "")
  );
}
