/**
 * Session state and session authority, in one process: the session file, its
 * states, tokens and their replacement, the worker predicate, roots, the
 * sweep, and the run-write helper used by marking a lane dead.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createRealEnv, createRunLifecycle } from "./run-lifecycle";
import { scanRunsRoot, validateRunRecordDir } from "./run-record-validate";
import { markLaneDead } from "./run-state";
import { RunClosedError, withRunWrite } from "./run-write";
import {
  FAILED_START_DIR,
  SESSION_TOKEN_PATTERN,
  closeSessionIfNamesRun,
  ensureSessionRun,
  isWorkerProcess,
  moveSessionToRun,
  readSessionRecord,
  replaceSessionToken,
  resolveSessionAuthority,
  resolveTokenAuthority,
  sessionPaths,
  sweepSessionFiles,
  type ReservedRunStarter,
  type SessionLocator,
} from "./session-run";

let root = "";
let stateHome = "";
const savedState = process.env["GUILD_STATE_HOME"];

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-session-")));
  fs.mkdirSync(path.join(root, ".guild"), { recursive: true });
  fs.writeFileSync(path.join(root, ".guild", "guild.yaml"), "kind: project\n");
  stateHome = fs.mkdtempSync(path.join(os.tmpdir(), "guild-session-state-"));
  process.env["GUILD_STATE_HOME"] = stateHome;
});
afterEach(() => {
  if (savedState === undefined) delete process.env["GUILD_STATE_HOME"];
  else process.env["GUILD_STATE_HOME"] = savedState;
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(stateHome, { recursive: true, force: true });
});

const NO_WORKER: Record<string, string | undefined> = {};

function start(r: string = root): ReservedRunStarter {
  return (reserved) => {
    createRunLifecycle({ ...createRealEnv(r, (requested) => ({ requested, resolved: "unknown" as never })), reservedStart: reserved }).startRun({
      command: "/guild:session",
      arguments: {},
      cwd: r,
      root: r,
      target_kind: "existing_guild_project",
      workspace: { is_workspace: false, root: r },
      project: "session",
      host_requested: "auto",
      model_tier_policy: "n/a",
      ignore_policy: "n/a",
      scan_policy: "n/a",
      initiative: null,
      run_class: "lightweight",
    });
  };
}

function loc(key = "session-a", r: string = root): SessionLocator {
  return { root: r, host_id: "claude", session_key: key };
}

function ensure(l: SessionLocator = loc()) {
  const r = ensureSessionRun({ ...l, env: NO_WORKER, start: start(l.root) });
  if (r.status !== "ready") throw new Error(`expected ready, got ${JSON.stringify(r)}`);
  return r;
}

function closeRun(runId: string, status: "closed" | "resumable" = "closed"): void {
  const binding = JSON.parse(fs.readFileSync(path.join(root, ".guild", "runs", runId, "binding.json"), "utf8")) as { binding_ref: string };
  const cwd = process.cwd();
  process.chdir(root);
  try {
    createRunLifecycle(createRealEnv(root, (requested) => ({ requested, resolved: "unknown" as never }))).closeRun(runId, { status, binding_ref: binding.binding_ref });
  } finally {
    process.chdir(cwd);
  }
}

describe("a session's first prompt", () => {
  test("yields a complete session run and a ready session file that holds no nonce", () => {
    const r = ensure();
    expect(r.created).toBe(true);
    expect(r.token).toMatch(SESSION_TOKEN_PATTERN);
    const runDir = path.join(root, ".guild", "runs", r.run_id);
    for (const f of ["binding.json", "run.yaml", "session-context.json"]) expect(fs.existsSync(path.join(runDir, f))).toBe(true);
    expect(fs.readFileSync(path.join(runDir, "run.yaml"), "utf8")).toContain("lightweight");
    const record = readSessionRecord(loc());
    expect(record?.state).toBe("ready");
    expect(record?.run_id).toBe(r.run_id);
    const text = fs.readFileSync(sessionPaths(loc()).file, "utf8");
    const binding = JSON.parse(fs.readFileSync(path.join(runDir, "binding.json"), "utf8")) as { binding_ref: string };
    expect(text).not.toContain(binding.binding_ref);
    expect(text).not.toContain(r.token as string);
    expect(text).not.toMatch(/rb-[a-f0-9]{32}/);
    expect(fs.statSync(path.join(runDir, "binding.json")).mode & 0o077).toBe(0);
  });

  test("the session file never says ready while the start is in progress", () => {
    const seen: string[] = [];
    const r = ensureSessionRun({
      ...loc(),
      env: NO_WORKER,
      start: (reserved) => {
        seen.push(readSessionRecord(loc())?.state ?? "none");
        start()(reserved);
        seen.push(readSessionRecord(loc())?.state ?? "none");
      },
      faults: { afterStarting: () => void seen.push(readSessionRecord(loc())?.state ?? "none"), beforeReady: () => void seen.push(readSessionRecord(loc())?.state ?? "none") },
    });
    expect(r.status).toBe("ready");
    expect(seen).toEqual(["starting", "starting", "starting", "starting"]);
    expect(readSessionRecord(loc())?.state).toBe("ready");
  });

  test("a second prompt reuses the open run and issues no new token", () => {
    const first = ensure();
    const second = ensure();
    expect(second.run_id).toBe(first.run_id);
    expect(second.created).toBe(false);
    expect(second.token).toBeNull();
  });

  test("a start that throws moves its partial directory to the failed-start folder and writes closed", () => {
    const r = ensureSessionRun({
      ...loc(),
      env: NO_WORKER,
      start: (reserved) => {
        start()(reserved);
        throw new Error("boom after the start");
      },
    });
    expect(r.status).toBe("failed");
    const record = readSessionRecord(loc());
    expect(record?.state).toBe("closed");
    expect(fs.existsSync(path.join(root, ".guild", "runs", record!.run_id!))).toBe(false);
    expect(fs.readdirSync(path.join(root, ".guild", "runs", FAILED_START_DIR))).toEqual([record!.run_id!]);
    // The next prompt starts a clean run.
    expect(ensure().run_id).not.toBe(record!.run_id);
  });
});

describe("authority", () => {
  test("a hook for the session loads its own run's nonce; the session token does the same", () => {
    const r = ensure();
    const viaKey = resolveSessionAuthority(loc(), { env: NO_WORKER });
    const viaToken = resolveTokenAuthority(root, r.token as string, { env: NO_WORKER });
    expect(viaKey.ok && viaKey.run_id).toBe(r.run_id);
    expect(viaToken.ok && viaToken.run_id).toBe(r.run_id);
    expect(viaKey.ok && viaToken.ok && viaKey.binding_ref === viaToken.binding_ref).toBe(true);
  });

  test("each of the three worker variables alone disables the session path", () => {
    const r = ensure();
    for (const k of ["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID"]) {
      const env = { [k]: "x" };
      expect(isWorkerProcess(env)).toBe(true);
      expect(resolveSessionAuthority(loc(), { env })).toEqual({ ok: false, reason: "worker", run_id: null });
      expect(resolveTokenAuthority(root, r.token as string, { env })).toEqual({ ok: false, reason: "worker", run_id: null });
      expect(ensureSessionRun({ ...loc("worker-session"), env, start: start() })).toEqual({ status: "worker" });
    }
    expect(readSessionRecord(loc("worker-session"))).toBeNull();
  });

  test("an unknown token is refused, and a closed session's token is refused", () => {
    const r = ensure();
    expect(resolveTokenAuthority(root, `gst_${"A".repeat(43)}`, { env: NO_WORKER })).toMatchObject({ ok: false, reason: "unknown-token" });
    expect(resolveTokenAuthority(root, "not-a-token", { env: NO_WORKER })).toMatchObject({ ok: false, reason: "unknown-token" });
    closeRun(r.run_id);
    expect(resolveTokenAuthority(root, r.token as string, { env: NO_WORKER })).toMatchObject({ ok: false, reason: "run-closed" });
  });

  test("a session whose run was closed by someone else writes closed on its next event", () => {
    const r = ensure();
    closeRun(r.run_id, "resumable");
    expect(readSessionRecord(loc())?.state).toBe("ready");
    expect(resolveSessionAuthority(loc(), { env: NO_WORKER })).toMatchObject({ ok: false, reason: "run-closed", run_id: r.run_id });
    expect(readSessionRecord(loc())?.state).toBe("closed");
  });

  test("a session parked by the sweep cannot write to that run again", () => {
    const r = ensure();
    const auth = resolveSessionAuthority(loc(), { env: NO_WORKER });
    if (!auth.ok) throw new Error("expected authority");
    closeRun(r.run_id, "resumable");
    expect(() => withRunWrite({ root, run_id: r.run_id, binding_ref: auth.binding_ref }, () => "written")).toThrow();
    expect(resolveSessionAuthority(loc(), { env: NO_WORKER }).ok).toBe(false);
    // The next prompt starts a new run instead of reviving the parked one.
    expect(ensure().run_id).not.toBe(r.run_id);
  });

  test("a session that has moved to another run is not changed when its earlier run is closed", () => {
    const first = ensure();
    const other = ensure(loc("other"));
    moveSessionToRun(loc(), other.run_id);
    expect(closeSessionIfNamesRun(root, loc(), first.run_id)).toBe(false);
    expect(readSessionRecord(loc())).toMatchObject({ state: "ready", run_id: other.run_id });
    expect(closeSessionIfNamesRun(root, loc(), other.run_id)).toBe(true);
    expect(readSessionRecord(loc())?.state).toBe("closed");
  });

  test("session state for one root is not used in another root", () => {
    ensure();
    const otherRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-session-other-")));
    fs.mkdirSync(path.join(otherRoot, ".guild"), { recursive: true });
    try {
      const here = sessionPaths(loc());
      const there = sessionPaths(loc("session-a", otherRoot));
      expect(there.file).not.toBe(here.file);
      expect(readSessionRecord(loc("session-a", otherRoot))).toBeNull();
      // Even a session file copied across roots is not read there.
      fs.mkdirSync(path.dirname(there.file), { recursive: true });
      fs.copyFileSync(here.file, there.file);
      expect(readSessionRecord(loc("session-a", otherRoot))).toBeNull();
      expect(resolveSessionAuthority(loc("session-a", otherRoot), { env: NO_WORKER })).toMatchObject({ ok: false, reason: "no-session" });
    } finally {
      fs.rmSync(otherRoot, { recursive: true, force: true });
    }
  });

  test("two sessions get two tokens and two runs", () => {
    const a = ensure(loc("a"));
    const b = ensure(loc("b"));
    expect(a.token).not.toBe(b.token);
    expect(a.run_id).not.toBe(b.run_id);
    const ta = resolveTokenAuthority(root, a.token as string, { env: NO_WORKER });
    expect(ta.ok && ta.run_id).toBe(a.run_id);
  });
});

describe("token replacement", () => {
  test("the original works until the following replacement, and not after it", () => {
    const r = ensure();
    const original = r.token as string;
    const second = replaceSessionToken(loc()) as string;
    expect(second).toMatch(SESSION_TOKEN_PATTERN);
    expect(resolveTokenAuthority(root, original, { env: NO_WORKER }).ok).toBe(true);
    expect(resolveTokenAuthority(root, second, { env: NO_WORKER }).ok).toBe(true);
    const third = replaceSessionToken(loc()) as string;
    expect(resolveTokenAuthority(root, original, { env: NO_WORKER })).toMatchObject({ ok: false, reason: "unknown-token" });
    for (const t of [second, third]) {
      const a = resolveTokenAuthority(root, t, { env: NO_WORKER });
      expect(a.ok && a.run_id).toBe(r.run_id);
    }
    expect(readSessionRecord(loc())?.token_sha256.length).toBe(2);
  });
});

describe("the sweep", () => {
  const later = () => new Date(Date.now() + 2 * 86_400_000);

  test("removes the file of a closed session more than a day old, with its token pointers", () => {
    const r = ensure();
    closeRun(r.run_id);
    expect(sweepSessionFiles(root, { now: () => new Date() }).removed).toEqual([]);
    const swept = sweepSessionFiles(root, { now: later });
    expect(swept.removed).toHaveLength(1);
    expect(fs.existsSync(sessionPaths(loc()).file)).toBe(false);
    expect(resolveTokenAuthority(root, r.token as string, { env: NO_WORKER })).toMatchObject({ ok: false, reason: "unknown-token" });
  });

  test("keeps an open session and never removes one that is starting", () => {
    ensure(loc("open"));
    let during: ReturnType<typeof sweepSessionFiles> | null = null;
    ensureSessionRun({
      ...loc("starting"),
      env: NO_WORKER,
      start: start(),
      faults: { afterStarting: () => void (during = sweepSessionFiles(root, { now: later })) },
    });
    expect(during!.removed).toEqual([]);
    expect(readSessionRecord(loc("starting"))?.state).toBe("ready");
    expect(readSessionRecord(loc("open"))?.state).toBe("ready");
  });
});

describe("marking a lane dead", () => {
  test("is refused on a closed run and needs the run's binding", () => {
    const r = ensure();
    const auth = resolveSessionAuthority(loc(), { env: NO_WORKER });
    if (!auth.ok) throw new Error("expected authority");
    const runDir = path.join(root, ".guild", "runs", r.run_id);
    const signal = { attempts: 2, lastAttemptAt: "2026-12-04T00:00:00.000Z" };
    expect(() => markLaneDead(runDir, { runId: r.run_id }, "lane-a", signal, root, undefined)).toThrow(/binding_rejected/);
    expect(markLaneDead(runDir, { runId: r.run_id }, "lane-a", signal, root, auth.binding_ref).lanes["lane-a"]?.status).toBe("dead");
    closeRun(r.run_id);
    const before = fs.readFileSync(path.join(runDir, "run-state.json"), "utf8");
    expect(() => markLaneDead(runDir, { runId: r.run_id }, "lane-b", signal, root, auth.binding_ref)).toThrow();
    expect(fs.readFileSync(path.join(runDir, "run-state.json"), "utf8")).toBe(before);
    expect(fs.existsSync(path.join(runDir, "lanes", "lane-b"))).toBe(false);
  });

  test("a writer that verified, is paused while the run closes, and resumes does not write", () => {
    const r = ensure();
    const auth = resolveSessionAuthority(loc(), { env: NO_WORKER });
    if (!auth.ok) throw new Error("expected authority");
    let wrote = false;
    expect(() =>
      withRunWrite({ root, run_id: r.run_id, binding_ref: auth.binding_ref }, () => (wrote = true), {
        beforeLock: () => closeRun(r.run_id),
      }),
    ).toThrow();
    expect(wrote).toBe(false);
  });

  test("a binding that is valid but whose run has a close record is refused by the helper", () => {
    const r = ensure();
    const auth = resolveSessionAuthority(loc(), { env: NO_WORKER });
    if (!auth.ok) throw new Error("expected authority");
    fs.writeFileSync(path.join(root, ".guild", "runs", r.run_id, "provenance.json"), "{}\n");
    expect(() => withRunWrite({ root, run_id: r.run_id, binding_ref: auth.binding_ref }, () => 1)).toThrow(RunClosedError);
  });
});

describe("run-record validation by run class and state", () => {
  const touchLater = (file: string): void => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (!fs.existsSync(file)) fs.writeFileSync(file, "x\n");
    const t = new Date(Date.now() + 60_000);
    fs.utimesSync(file, t, t);
  };

  test("a plain session run passes while open with no close record, and again once closed with one", () => {
    const r = ensure();
    const dir = path.join(root, ".guild", "runs", r.run_id);
    expect(fs.existsSync(path.join(dir, "provenance.json"))).toBe(false);
    expect(validateRunRecordDir(dir)).toMatchObject({ ok: true, findings: [] });
    // Shared while open: the close record is required.
    expect(validateRunRecordDir(dir, { shared: true }).findings.map((f) => f.code)).toEqual(["missing_provenance"]);
    closeRun(r.run_id);
    expect(validateRunRecordDir(dir)).toMatchObject({ ok: true, findings: [] });
  });

  test("a closed run missing its close record fails", () => {
    const r = ensure();
    const dir = path.join(root, ".guild", "runs", r.run_id);
    closeRun(r.run_id);
    fs.rmSync(path.join(dir, "provenance.json"));
    expect(validateRunRecordDir(dir).findings.map((f) => f.code)).toEqual(["missing_provenance"]);
  });

  test("a full run with no lane handoff still fails", () => {
    const runId = createRunLifecycle(createRealEnv(root, (requested) => ({ requested, resolved: "unknown" as never }))).startRun({
      command: "/guild:plan", arguments: {}, cwd: root, root, target_kind: "existing_guild_project",
      workspace: { is_workspace: false, root }, project: "p", host_requested: "auto", model_tier_policy: "d",
      ignore_policy: "d", scan_policy: "d", initiative: null, run_class: "lightweight",
    });
    closeRun(runId);
    expect(validateRunRecordDir(path.join(root, ".guild", "runs", runId)).findings.map((f) => f.code)).toContain("no_valid_handoff");
  });

  test("a clean close, a repaired close and a reconciled run pass; a receipt written after the close is reported", () => {
    const r = ensure();
    const dir = path.join(root, ".guild", "runs", r.run_id);
    closeRun(r.run_id);
    expect(validateRunRecordDir(dir).ok).toBe(true);
    // A repair rewrites the status, the terminal trace line and the binding.
    for (const f of ["run.yaml", "binding.json", path.join("logs", "v1.4-events.jsonl")]) touchLater(path.join(dir, f));
    expect(validateRunRecordDir(dir).ok).toBe(true);
    // A reconcile writes the disposition file.
    touchLater(path.join(dir, "disposition.json"));
    expect(validateRunRecordDir(dir).ok).toBe(true);
    touchLater(path.join(dir, "handoffs", "dev-t1.md"));
    expect(validateRunRecordDir(dir).findings).toEqual([
      expect.objectContaining({ code: "late_write", path: path.join(dir, "handoffs", "dev-t1.md") }),
    ]);
  });

  test("after a start is killed and recovered, a root scan reports nothing for the quarantine folder", () => {
    ensureSessionRun({
      ...loc(),
      env: NO_WORKER,
      start: (reserved) => {
        start()(reserved);
        throw new Error("killed");
      },
    });
    const live = ensure();
    expect(fs.readdirSync(path.join(root, ".guild", "runs", FAILED_START_DIR))).toHaveLength(1);
    const scan = scanRunsRoot(root);
    expect(scan.findings.filter((f) => f.path.includes(FAILED_START_DIR))).toEqual([]);
    expect(scan.findings.filter((f) => f.path.includes(live.run_id))).toEqual([]);
  });
});
