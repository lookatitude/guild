/**
 * src/runtime/installer/core.ts — the Guild installer.
 *
 * install.sh and install.ps1 only find a runtime (Bun, else Node 22.13 or
 * later) and a source tree, then run this program. Everything else is here:
 * refuse, detect, scope, consent, render once per channel group, plan, install
 * every host, verify, receipts, update and uninstall.
 *
 * Exit codes:
 *   0  done (install, update, uninstall or dry-run)
 *   1  usage error, unsupported runtime, or no supported host found
 *   2  unknown host id, or a host that cannot install at the requested scope
 *   3  consent required: more than one host, an in-place shared-config edit,
 *      or an update that would add a destination or registration
 *   4  app, cloud or connector surface refused
 *   5  some hosts failed (each host's state is in its receipt and the summary)
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { describeDetection, detectHost, detectHosts, type Detection } from "./detect";
import { INSTALLER_HOSTS, INSTALLER_HOST_IDS, IN_PLACE_LIMIT, hostSpec, normalizeHost } from "./hosts";
import {
  executeHost,
  planHost,
  uninstallReceipt,
  wideningOf,
  type HostOutcome,
  type HostPlan,
} from "./install";
import { nativeInstallAdvice } from "./native-discovery";
import { findOnPath, runFile, runtimeProblem, type Env } from "./platform";
import {
  installRoot,
  loadReceipts,
  persistMigration,
  receiptsDirFor,
  removeReceipt,
  writeReceipt,
  type LoadedReceipt,
  type ReceiptV2,
  type Scope,
} from "./receipts";
import { packageDir, packageVersion, renderPackages, sourceCommit } from "./render";
import type { InPlaceHooks } from "./shared-config";

export const EXIT = { ok: 0, usage: 1, invalidHost: 2, consent: 3, refused: 4, partial: 5 } as const;

export interface InstallerIO {
  out: (s: string) => void;
  err: (s: string) => void;
  isTTY: boolean;
  /** Reads one line of interactive input; only called when isTTY. */
  readLine: () => string;
}

export interface InstallerOptions {
  argv: string[];
  env: Env;
  cwd: string;
  /** The source tree this installer belongs to (holds .claude-plugin/plugin.json). */
  sourceRoot: string;
  io: InstallerIO;
  hooks?: InPlaceHooks;
}

interface Args {
  dryRun: boolean;
  yes: boolean;
  project: boolean;
  hosts: string[];
  channel: string;
  channelExplicit: boolean;
  update: boolean;
  uninstall: boolean;
  dist: string | null;
  renderOnly: boolean;
  out: string | null;
  generatedAt: string | null;
  sourceClone: boolean;
  sourceRef: string | null;
  help: boolean;
}

const USAGE = `Guild Stack installer

  curl -fsSL https://guildstack.dev/install.sh | bash
  irm https://guildstack.dev/install.ps1 | iex          (Windows PowerShell)

or, if the domain is unavailable, the same scripts served from the repo:

  curl -fsSL https://raw.githubusercontent.com/lookatitude/guild/main/install.sh | bash

Installs the Guild Stack plugin into the AI coding hosts found on this machine.
Never uses sudo or edits shell profiles. Needs Bun, or Node 22.13 or later.

Options (pass after \`bash -s --\`):
  --dry-run       print the plan and what would run, without running it
  --host HOST     install one host
  --hosts A,B,C   install a comma-separated set of hosts
  --yes, -y       consent to a multi-host write or a shared-config edit
  --project       install at project scope (the current directory)
  --channel C     stable (main, default) or beta (next)
  --update        reinstall every host that has a receipt; stops before adding
                  any destination or registration the receipt does not list
  --uninstall     remove exactly what the receipts list (with --host/--hosts: only those)
  --dist DIR      install from packages already rendered into DIR

Hosts are found by their CLI on PATH, their config folder, or their app.
Writing to more than one host, or editing a config file you also edit, needs
--yes or an interactive yes.

Supported host ids:
  ${INSTALLER_HOST_IDS.join(" ")}
  claude-code-app claude-code-web codex-app claude-ai-connector  (recognized, refused)

Exit codes: 0 done · 1 usage/runtime/no host · 2 unknown host or scope · 3 consent · 4 refused surface · 5 some hosts failed

Environment:
  GUILD_SOURCE_REPO   source repo for the no-checkout clone
  GUILD_CHANNEL       stable | beta — same as --channel
  GUILD_SOURCE_REF    exact git ref for the clone (overrides the channel mapping)
`;

function parseArgs(argv: string[], env: Env): Args | { error: string } {
  const a: Args = {
    dryRun: false,
    yes: false,
    project: false,
    hosts: [],
    channel: env["GUILD_CHANNEL"] || "stable",
    channelExplicit: !!env["GUILD_CHANNEL"],
    update: false,
    uninstall: false,
    dist: null,
    renderOnly: false,
    out: null,
    generatedAt: null,
    sourceClone: false,
    sourceRef: null,
    help: false,
  };
  const value = (i: number, flag: string): string | { error: string } =>
    argv[i + 1] === undefined ? { error: `${flag} requires a value` } : argv[i + 1];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const eq = arg.indexOf("=");
    const flag = arg.startsWith("--") && eq > 0 ? arg.slice(0, eq) : arg;
    const inline = arg.startsWith("--") && eq > 0 ? arg.slice(eq + 1) : null;
    const take = (): string | { error: string } => {
      if (inline !== null) return inline;
      const v = value(i, flag);
      if (typeof v === "string") i++;
      return v;
    };
    switch (flag) {
      case "--dry-run": a.dryRun = true; break;
      case "--yes": case "-y": a.yes = true; break;
      case "--project": a.project = true; break;
      case "--update": a.update = true; break;
      case "--uninstall": a.uninstall = true; break;
      case "--render-only": a.renderOnly = true; break;
      case "--source-clone": a.sourceClone = true; break;
      case "-h": case "--help": a.help = true; break;
      case "--host": case "--hosts": case "--channel": case "--dist": case "--out": case "--generated-at": case "--source-ref": {
        const v = take();
        if (typeof v !== "string") return v;
        if (flag === "--host") a.hosts.push(v);
        else if (flag === "--hosts") a.hosts.push(...v.split(",").filter(Boolean));
        else if (flag === "--channel") { a.channel = v; a.channelExplicit = true; }
        else if (flag === "--dist") a.dist = v;
        else if (flag === "--out") a.out = v;
        else if (flag === "--generated-at") a.generatedAt = v;
        else a.sourceRef = v;
        break;
      }
      default:
        return { error: `unknown option: ${arg}` };
    }
  }
  if (a.update && a.uninstall) return { error: "--update and --uninstall are mutually exclusive" };
  return a;
}

function channelRef(channel: string, env: Env): { channel: "stable" | "beta"; ref: string } | null {
  if (channel === "stable") return { channel: "stable", ref: env["GUILD_SOURCE_REF"] || "main" };
  if (channel === "beta" || channel === "next") return { channel: "beta", ref: env["GUILD_SOURCE_REF"] || "next" };
  return null;
}

function nowIso(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

class Installer {
  private readonly io: InstallerIO;
  private readonly env: Env;
  private readonly cwd: string;
  private readonly temps: string[] = [];
  constructor(private readonly o: InstallerOptions, private readonly a: Args) {
    this.io = o.io;
    this.env = o.env;
    this.cwd = o.cwd;
  }

  say(line: string): void {
    this.io.out(`[guild] ${line}\n`);
  }
  warn(line: string): void {
    this.io.err(`[guild] ${line}\n`);
  }

  cleanup(): void {
    for (const t of this.temps) fs.rmSync(t, { recursive: true, force: true });
  }

  private tempDir(prefix: string): string {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    this.temps.push(d);
    return d;
  }

  private confirm(question: string): boolean {
    if (this.a.yes) return true;
    if (!this.io.isTTY) return false;
    this.io.err(`[guild] ${question} [y/N] `);
    return /^(y|yes)$/i.test(this.io.readLine().trim());
  }

  private scope(): Scope {
    return this.a.project ? "project" : "user";
  }

  // ── render ────────────────────────────────────────────────────────────────

  private renderedSources = new Map<string, string>();

  /** Render one channel group; returns the dist root, or throws with the reason. */
  private renderGroup(channel: "stable" | "beta", ref: string, index: number): { dist: string; readDist: string; source: string } {
    const root = this.o.sourceRoot;
    if (this.a.dist) {
      const dist = path.resolve(this.cwd, this.a.dist);
      this.say(`render: using packages already rendered at ${dist} (channel ${channel})`);
      return { dist, readDist: dist, source: root };
    }
    const generatedAt = this.a.dryRun ? "<generated-at>" : nowIso();
    const ownRef = this.a.sourceRef;
    let source = root;
    if (this.a.sourceClone && ownRef !== ref) {
      const cached = this.renderedSources.get(ref);
      if (cached) source = cached;
      else {
        const git = findOnPath("git", this.env);
        if (!git) throw new Error(`git is needed to fetch the ${channel} channel (${ref})`);
        const repo = this.env["GUILD_SOURCE_REPO"] || "https://github.com/lookatitude/guild.git";
        source = this.tempDir("guild-source-");
        this.say(`fetching: git clone --depth 1 --branch ${ref} ${repo}   # channel: ${channel}`);
        const r = runFile(git, ["clone", "--depth", "1", "--branch", ref, repo, source], { env: this.env });
        if (r.status !== 0) throw new Error(`git clone of ${ref} failed: ${r.stderr.trim()}`);
        this.renderedSources.set(ref, source);
      }
    } else if (!this.a.sourceClone && channel !== "stable" && this.a.channelExplicit && index === 0) {
      this.say(`note: --channel ${channel} ignored — installing from the local checkout at ${root} (check out the 'next' branch there to test beta)`);
    }
    const suffix = index === 0 ? "" : `-${channel}`;
    const planned = this.a.sourceClone ? path.join(this.cwd, `dist${suffix}`) : path.join(root, `dist${suffix}`);
    // A dry-run renders into a temporary folder (to read what the packages
    // register) but plans against the folder a real run would use.
    const dist = this.a.dryRun ? this.tempDir("guild-dist-") : planned;
    this.say(`render: ${source} (channel ${channel}, ref ${ref}) -> ${planned}${this.a.dryRun ? " (dry-run: rendered to a temporary folder)" : ""}`);
    if (source === root) {
      renderPackages(source, dist, generatedAt);
    } else {
      const entry = path.join(source, "installer", "dist", "guild-installer.js");
      if (!fs.existsSync(entry)) {
        throw new Error(`the ${channel} channel (${ref}) predates the compiled installer; run install.sh with --channel ${channel} to install it`);
      }
      const r = runFile(process.execPath, [entry, "--render-only", "--out", dist, "--generated-at", generatedAt], { env: this.env });
      if (r.status !== 0) throw new Error(`rendering ${ref} failed: ${(r.stderr || r.stdout).trim()}`);
    }
    return { dist: planned, readDist: dist, source };
  }

  // ── shared pieces ─────────────────────────────────────────────────────────

  private printPlanTable(plans: HostPlan[]): void {
    const rows = [["host", "scope", "install by", "files created or changed", "registrations", "evidence"]];
    for (const p of plans) {
      rows.push([
        p.host,
        p.scope,
        p.blocked ? `blocked: ${p.blocked}` : p.method,
        p.files.length ? p.files.join(", ") : "none",
        p.registrations.length ? p.registrations.join(", ") : "none",
        p.evidence,
      ]);
    }
    this.say("plan:");
    for (const r of rows) this.io.out(`  ${r.join(" | ")}\n`);
    for (const p of plans) {
      const limit = hostSpec(p.host).scope.limit;
      if (limit) this.say(`scope note (${p.host}): ${limit}`);
      if (p.inPlace) this.say(`in-place edit (${p.host}): ${IN_PLACE_LIMIT}`);
    }
  }

  private summarize(outcomes: HostOutcome[]): number {
    this.say("");
    let failed = 0;
    for (const o of outcomes) {
      const pass = o.status === "installed" || o.status === "dry-run";
      if (!pass) failed++;
      this.say(`result: ${o.host} ${pass ? "PASS" : "FAIL"} ${o.status}${o.detail ? `: ${o.detail}` : ""}`);
    }
    if (failed > 0) {
      this.warn(`${failed} of ${outcomes.length} hosts failed${failed < outcomes.length ? "; the others are installed" : ""}. Re-run for the failed hosts after fixing the cause.`);
      return EXIT.partial;
    }
    return EXIT.ok;
  }

  private versionFor(dist: string, host: string, source: string): string {
    return packageVersion(packageDir(dist, host)) ?? packageVersion(source) ?? "unknown";
  }

  private runGroup(
    hosts: Array<{ host: string; scope: Scope; previous: ReceiptV2 | null }>,
    group: { channel: "stable" | "beta"; ref: string; dist: string; readDist: string; source: string },
    selected: string[],
  ): { plans: HostPlan[]; run: () => HostOutcome[] } {
    const plans = hosts.map((h) => {
      const plan = planHost(h.host, { dist: group.dist, readDist: group.readDist, scope: h.scope, channel: group.channel, cwd: this.cwd, env: this.env, selected });
      if (!this.a.dryRun && plan.needsBinary && !plan.coveredBy && !findOnPath(plan.needsBinary, this.env)) {
        plan.blocked = `${plan.needsBinary} is not on PATH (host installed, CLI not on PATH)`;
      }
      return plan;
    });
    const commit = this.a.dryRun ? null : sourceCommit(group.source, this.env);
    const run = () =>
      plans.map((plan, i) => {
        const h = hosts[i];
        const outcome = executeHost(plan, {
          env: this.env,
          dryRun: this.a.dryRun,
          log: (l) => this.say(l),
          warn: (l) => this.warn(l),
          channel: group.channel,
          ref: group.ref,
          commit,
          version: this.versionFor(group.readDist, plan.host, group.source),
          now: nowIso(),
          installRoot: installRoot(h.scope, this.env, this.cwd),
          previous: h.previous,
          hooks: this.o.hooks,
        });
        if (outcome.receipt && !this.a.dryRun) {
          writeReceipt(receiptsDirFor(h.scope, this.env, this.cwd), outcome.receipt);
        }
        return outcome;
      });
    return { plans, run };
  }

  private previousReceipt(host: string, scope: Scope): ReceiptV2 | null {
    const root = installRoot(scope, this.env, this.cwd);
    return loadReceipts(receiptsDirFor(scope, this.env, this.cwd), scope, root)
      .map((l) => l.receipt)
      .find((r) => r.host === host && r.install_root === root) ?? null;
  }

  // ── install ───────────────────────────────────────────────────────────────

  install(ch: { channel: "stable" | "beta"; ref: string }): number {
    const scope = this.scope();
    let selected: string[];
    let detections: Detection[];
    const autoDetect = this.a.hosts.length === 0;
    if (autoDetect) {
      detections = detectHosts(this.env, this.cwd);
      if (detections.length === 0) {
        this.warn("No supported AI coding host found (looked for each host's CLI on PATH, its config folder, and its app).");
        this.warn("");
        this.warn("Install a supported host first, or render the universal package:");
        this.warn("");
        this.warn("    curl -fsSL https://claude.ai/install.sh | bash      # macOS / Linux / WSL");
        this.warn("    curl -fsSL https://guildstack.dev/install.sh | bash -s -- --host agents-file");
        this.warn("");
        this.warn("then re-run this script:");
        this.warn("");
        this.warn("    curl -fsSL https://guildstack.dev/install.sh | bash");
        return EXIT.usage;
      }
      selected = detections.map((d) => d.host);
    } else {
      selected = [];
      const refused: string[] = [];
      for (const token of this.a.hosts) {
        const n = normalizeHost(token);
        if (n.kind === "unknown") {
          this.io.err(`guild-install: unsupported host: ${token}\n`);
          this.io.err(`guild-install: supported: ${INSTALLER_HOST_IDS.join(" ")} claude-code-app claude-code-web codex-app claude-ai-connector\n`);
          return EXIT.invalidHost;
        }
        if (n.kind === "refused") refused.push(n.id);
        else if (!selected.includes(n.id)) selected.push(n.id);
      }
      if (refused.length > 0) return this.refuse(refused);
      detections = selected.map((h) => detectHost(hostSpec(h), this.env, this.cwd));
    }

    for (const d of detections) if (d.signals.length > 0) this.say(`detected: ${describeDetection(d)}`);

    const noScope = selected.filter((h) => !hostSpec(h).scope[scope]);
    if (noScope.length > 0) {
      for (const h of noScope) {
        const s = hostSpec(h).scope;
        this.warn(`${h} cannot install at ${scope} scope (supports: ${["user", "project"].filter((x) => s[x as Scope]).join(", ")}).`);
      }
      this.warn("Refusing the whole request; nothing was rendered or written.");
      return EXIT.invalidHost;
    }

    const writers = selected.filter((h) => !(h === "claude-code-desktop" && selected.includes("claude-code-cli")));
    const inPlace = selected.filter((h) => hostSpec(h).registrations.some((r) => r.scope === scope && r.sharedFile && !r.addCommand && !r.hookFolder));
    if (writers.length > 1) {
      this.say(`${autoDetect ? `Auto-detected ${writers.length} supported hosts` : `Selected ${writers.length} hosts`}: ${writers.join(" ")}`);
    }
    if (writers.length > 1 || inPlace.length > 0) {
      const why = writers.length > 1 ? `Install Guild Stack into these ${writers.length} hosts? ${writers.join(" ")}` : `Edit the shared config file of ${inPlace.join(", ")} in place? Close the host first.`;
      if (this.confirm(why)) this.say("Consent: confirmed — proceeding.");
      else {
        if (writers.length > 1) this.warn(`Refusing to write Guild Stack payload to ${writers.length} hosts without consent.`);
        for (const h of inPlace) this.warn(`Refusing to edit ${h}'s shared config file in place without consent (${IN_PLACE_LIMIT})`);
        this.warn("Re-run with --yes to confirm, or select a single --host.");
        this.warn(`  hosts: ${writers.join(" ")}`);
        return EXIT.consent;
      }
    }

    let group;
    try {
      group = { ...ch, ...this.renderGroup(ch.channel, ch.ref, 0) };
    } catch (e) {
      this.warn(`render failed: ${(e as Error).message}`);
      return this.summarize(selected.map((h) => ({ host: h, status: "failed_left_for_retry", detail: `render failed: ${(e as Error).message}`, receipt: null })));
    }
    const { plans, run } = this.runGroup(
      selected.map((h) => ({ host: h, scope, previous: this.previousReceipt(h, scope) })),
      group,
      selected,
    );
    this.printPlanTable(plans);
    return this.summarize(run());
  }

  private refuse(refused: string[]): number {
    for (const h of refused) this.warn(`${h} is an app/connector surface, not a CLI package install target.`);
    this.warn("Guild Stack will NOT install a CLI package into an app, cloud or connector surface; nothing was rendered or written.");
    this.warn("Use the connector/app bootstrap contract: AGENTS.md instructions, .guild file-bus artifacts,");
    this.warn("and explicit app/connector approval or egress gates. Cloud sessions take plugins only through claude.ai");
    this.warn("or organization settings. For local plugin execution install one of:");
    this.warn("  --host claude-code-cli");
    this.warn("  --host claude-code-desktop   (the desktop app's local Code tab)");
    this.warn("  --host codex-cli");
    this.warn("  --host github-copilot");
    if (refused.includes("claude-code-web")) {
      this.warn("For Claude cloud sessions, add the claude-code-cloud package (the Claude Code package without bin/,");
      this.warn("which cloud sessions refuse) through claude.ai; it is rendered beside the other packages.");
    }
    return EXIT.refused;
  }

  // ── receipts in scope ─────────────────────────────────────────────────────

  private loadInScope(): Array<LoadedReceipt & { dir: string }> {
    const out: Array<LoadedReceipt & { dir: string }> = [];
    const scopes: Scope[] = this.a.project ? ["project"] : ["user"];
    for (const scope of scopes) {
      const dir = receiptsDirFor(scope, this.env, this.cwd);
      const root = installRoot(scope, this.env, this.cwd);
      for (const l of loadReceipts(dir, scope, root)) out.push({ ...l, dir });
    }
    if (this.a.hosts.length === 0) return out;
    const want = this.a.hosts.map((t) => normalizeHost(t)).map((n) => (n.kind === "host" ? n.id : ""));
    return out.filter((l) => want.includes(l.receipt.host));
  }

  // ── update ────────────────────────────────────────────────────────────────

  update(): number {
    const loaded = this.loadInScope().filter((l) => INSTALLER_HOSTS.some((h) => h.id === l.receipt.host));
    if (loaded.length === 0) {
      this.io.err(`guild-install: --update found no install receipts under ${receiptsDirFor(this.scope(), this.env, this.cwd)}\n`);
      const advice = nativeInstallAdvice(this.env, this.cwd);
      for (const l of advice.lines) this.io.err(`${l}\n`);
      return EXIT.usage;
    }
    if (!this.a.dryRun) for (const l of loaded) persistMigration(l.dir, l);

    const groups = new Map<string, { channel: "stable" | "beta"; ref: string; items: LoadedReceipt[] }>();
    for (const l of loaded) {
      const ch = this.a.channelExplicit ? channelRef(this.a.channel, this.env)! : channelRef(l.receipt.channel, this.env)!;
      const key = ch.channel;
      if (!groups.has(key)) groups.set(key, { ...ch, items: [] });
      groups.get(key)!.items.push(l);
    }
    this.say(`update mode: re-installing receipted hosts: ${loaded.map((l) => l.receipt.host).join(" ")}`);

    const prepared: Array<{ plans: HostPlan[]; run: () => HostOutcome[] }> = [];
    const failedGroups: HostOutcome[] = [];
    let index = 0;
    for (const g of groups.values()) {
      this.say(`  ${g.channel}${this.a.channelExplicit ? " (override)" : ""}: ${g.items.map((l) => l.receipt.host).join(" ")}`);
      let rendered;
      try {
        rendered = this.renderGroup(g.channel, g.ref, index++);
      } catch (e) {
        this.warn(`render failed for ${g.channel}: ${(e as Error).message}`);
        for (const l of g.items) failedGroups.push({ host: l.receipt.host, status: "failed_left_for_retry", detail: `render failed: ${(e as Error).message}`, receipt: null });
        continue;
      }
      const hosts = g.items.map((l) => l.receipt.host);
      prepared.push(
        this.runGroup(
          g.items.map((l) => ({ host: l.receipt.host, scope: l.receipt.scope, previous: l.receipt })),
          { channel: g.channel, ref: g.ref, ...rendered },
          hosts,
        ),
      );
    }

    // Consent: an update may only touch what the receipts already list.
    const widening: string[] = [];
    for (const p of prepared) {
      for (const plan of p.plans) {
        const receipt = loaded.find((l) => l.receipt.host === plan.host && l.receipt.scope === plan.scope)!.receipt;
        for (const w of wideningOf(plan, receipt)) widening.push(`${plan.host}: ${w}`);
      }
    }
    if (widening.length > 0) {
      this.warn("This update would add what the install receipts do not list:");
      for (const w of widening) this.warn(`  ${w}`);
      if (!this.confirm("Allow these additions?")) {
        this.warn("Stopped: an update never widens what was consented to. Re-run interactively, or with --yes to accept them.");
        return EXIT.consent;
      }
      this.say("Consent: confirmed — proceeding with the additions.");
    }
    const outcomes: HostOutcome[] = [...failedGroups];
    for (const p of prepared) {
      this.printPlanTable(p.plans);
      outcomes.push(...p.run());
    }
    return this.summarize(outcomes);
  }

  // ── uninstall ─────────────────────────────────────────────────────────────

  uninstall(): number {
    const loaded = this.loadInScope();
    if (loaded.length === 0) {
      this.warn(`--uninstall found no install receipts under ${receiptsDirFor(this.scope(), this.env, this.cwd)}; nothing to remove.`);
      return EXIT.usage;
    }
    const sharedEdits = loaded.some((l) => l.receipt.entries.some((e) => e.kind === "json-key"));
    if (loaded.length > 1 || sharedEdits) {
      const what = loaded.map((l) => `${l.receipt.host} (${l.receipt.scope})`).join(" ");
      if (!this.confirm(`Remove Guild Stack from ${what}?`)) {
        this.warn(`Refusing to uninstall from ${loaded.length} receipts${sharedEdits ? " (including shared-config edits)" : ""} without consent. Re-run with --yes.`);
        return EXIT.consent;
      }
    }
    let failed = 0;
    for (const l of loaded) {
      if (!this.a.dryRun) persistMigration(l.dir, l);
      const res = uninstallReceipt(l.receipt, { env: this.env, dryRun: this.a.dryRun, log: (s) => this.say(s), warn: (s) => this.warn(s) });
      if (this.a.dryRun) continue;
      if (res.ok) {
        removeReceipt(l.dir, l.receipt);
        this.say(`result: ${l.receipt.host} PASS uninstalled`);
      } else {
        failed++;
        writeReceipt(l.dir, { ...l.receipt, entries: res.left, status: "failed_left_for_retry" });
        this.say(`result: ${l.receipt.host} FAIL left ${res.left.length} entr${res.left.length === 1 ? "y" : "ies"}: ${res.messages.join("; ")}`);
      }
    }
    return failed > 0 ? EXIT.partial : EXIT.ok;
  }
}

export function runInstaller(o: InstallerOptions): number {
  const problem = runtimeProblem();
  if (problem) {
    o.io.err(`guild-install: ${problem}\n`);
    return EXIT.usage;
  }
  const parsed = parseArgs(o.argv, o.env);
  if ("error" in parsed) {
    o.io.err(`guild-install: ${parsed.error}\n`);
    return EXIT.usage;
  }
  if (parsed.help) {
    o.io.out(USAGE);
    return EXIT.ok;
  }
  if (parsed.renderOnly) {
    if (!parsed.out) {
      o.io.err("guild-install: --render-only requires --out <dir>\n");
      return EXIT.usage;
    }
    try {
      renderPackages(o.sourceRoot, path.resolve(o.cwd, parsed.out), parsed.generatedAt ?? nowIso());
      return EXIT.ok;
    } catch (e) {
      o.io.err(`guild-install: render failed: ${(e as Error).message}\n`);
      return EXIT.usage;
    }
  }
  const ch = channelRef(parsed.channel, o.env);
  if (!ch) {
    o.io.err(`guild-install: unknown --channel: ${parsed.channel} (expected stable|beta)\n`);
    return EXIT.usage;
  }
  if (!fs.existsSync(path.join(o.sourceRoot, ".claude-plugin", "plugin.json"))) {
    o.io.err(`guild-install: ${o.sourceRoot} is not a Guild source tree\n`);
    return EXIT.usage;
  }
  const inst = new Installer(o, parsed);
  try {
    if (parsed.uninstall) return inst.uninstall();
    if (parsed.update) return inst.update();
    return inst.install(ch);
  } finally {
    inst.cleanup();
  }
}
