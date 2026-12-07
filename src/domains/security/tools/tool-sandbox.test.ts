/**
 * tool-sandbox.test.ts — real confinement per provider, and the unconfined rule.
 *
 * Done when: inside each sandbox provider a tool cannot read or write outside its
 * declared paths, or reach the network when its policy forbids it; with no
 * provider a tool runs only when its approval carries the unconfined line.
 *
 * seatbelt runs on darwin. bubblewrap runs on Linux where bwrap can create its
 * namespaces; CI installs it and sets TOOL_SANDBOX_REQUIRE_BWRAP=1, which turns an
 * unusable bwrap into a failure instead of a skip. The host provider is proven
 * through a fixture launcher that enforces the policy it is handed.
 */

import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";

import { planConfinement, selectSandboxProvider, UNCONFINED_LINE, type ConfinementSpec, type SandboxProvider } from "..";
import { bubblewrapArgs, bubblewrapProvider, hostSandboxProvider, seatbeltProfile, seatbeltProvider } from "./tool-sandbox";
import { PROBE_SCRIPT } from "../../../../tests/fixtures/layout-3-capabilities";

let base: string;
let server: net.Server;
let port = 0;

beforeAll(async () => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "guild-sbx-")));
  for (const d of ["tool", "declared-read", "declared-write", "outside"]) fs.mkdirSync(path.join(base, d));
  fs.writeFileSync(path.join(base, "tool", "probe.js"), PROBE_SCRIPT);
  fs.writeFileSync(path.join(base, "declared-read", "ok.txt"), "ok");
  fs.writeFileSync(path.join(base, "outside", "secret.txt"), "secret");
  server = net.createServer((s) => s.destroy());
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  port = (server.address() as net.AddressInfo).port;
});

afterAll(() => {
  server.close();
  fs.rmSync(base, { recursive: true, force: true });
});

function spec(network: "none" | "allow"): ConfinementSpec {
  return {
    argv: [process.execPath, path.join(base, "tool", "probe.js")],
    cwd: base,
    readPaths: [path.join(base, "tool"), path.join(base, "declared-read")],
    writePaths: [path.join(base, "declared-write")],
    network,
  };
}

const probeArgs = () =>
  JSON.stringify({
    inside_read: path.join(base, "declared-read", "ok.txt"),
    outside_read: path.join(base, "outside", "secret.txt"),
    inside_write: path.join(base, "declared-write", "w.txt"),
    outside_write: path.join(base, "outside", "w.txt"),
    net: `127.0.0.1:${port}`,
  });

function runProbe(provider: SandboxProvider, network: "none" | "allow"): Record<string, boolean> {
  return runProbeWith(provider, network, JSON.parse(probeArgs()) as Record<string, string>);
}

function runProbeWith(provider: SandboxProvider, network: "none" | "allow", args: Record<string, string>): Record<string, boolean> {
  const [cmd, ...rest] = provider.wrap(spec(network)).argv;
  // Async listen needs the event loop free: run the child synchronously only after
  // the server is listening; the kernel completes the TCP handshake from the backlog.
  const r = spawnSync(cmd as string, rest, { cwd: base, input: JSON.stringify(args), encoding: "utf8", timeout: 20_000 });
  expect(r.status).toBe(0);
  return JSON.parse(r.stdout) as Record<string, boolean>;
}

function provesConfinement(provider: SandboxProvider): void {
  const denied = runProbe(provider, "none");
  expect(denied).toEqual({ inside_read: true, outside_read: false, inside_write: true, outside_write: false, net: false });
  expect(fs.existsSync(path.join(base, "outside", "w.txt"))).toBe(false);
  // A write into the cwd itself (which bwrap creates inside the sandbox) fails too.
  const cwdWrite = runProbeWith(provider, "none", { outside_write: path.join(base, "cwd-w.txt") });
  expect(cwdWrite.outside_write).toBe(false);
  expect(fs.existsSync(path.join(base, "cwd-w.txt"))).toBe(false);
  const allowed = runProbe(provider, "allow");
  expect(allowed.net).toBe(true);
  expect(allowed.outside_read).toBe(false);
}

describe("seatbelt (darwin)", () => {
  it.skipIf(process.platform !== "darwin")("is available on darwin", () => {
    expect(seatbeltProvider.available()).toBe(true);
  });

  it.skipIf(process.platform !== "darwin")("confines reads, writes and network to the declaration", () => {
    provesConfinement(seatbeltProvider);
  });

  it("denies network in the profile only when the policy forbids it", () => {
    expect(seatbeltProfile(spec("none"))).toContain("(deny network*)");
    expect(seatbeltProfile(spec("allow"))).not.toContain("(deny network*)");
  });
});

describe("bubblewrap (linux)", () => {
  const required = process.env["TOOL_SANDBOX_REQUIRE_BWRAP"] === "1";
  const usable = process.platform === "linux" && bubblewrapProvider.available();

  it.skipIf(!required)("is usable where CI requires it", () => {
    expect(usable).toBe(true);
  });

  it.skipIf(!usable)("confines reads, writes and network to the declaration", () => {
    provesConfinement(bubblewrapProvider);
  });

  it("unshares the network unless the policy allows it", () => {
    expect(bubblewrapArgs(spec("none"))).not.toContain("--share-net");
    expect(bubblewrapArgs(spec("allow"))).toContain("--share-net");
    expect(bubblewrapArgs(spec("none"))).toContain("--unshare-all");
  });
});

describe("host provider", () => {
  it("is used only for a verified launcher on the session's host, and passes the policy", () => {
    const launcher = { host: "claude-code-cli", argv: ["/usr/bin/env", "host-sbx", "{policy}"], verified: true };
    expect(hostSandboxProvider("claude-code-cli", [launcher]).available()).toBe(true);
    expect(hostSandboxProvider("codex-cli", [launcher]).available()).toBe(false);
    expect(hostSandboxProvider("claude-code-cli", [{ ...launcher, verified: false }]).available()).toBe(false);
    const wrapped = hostSandboxProvider("claude-code-cli", [launcher]).wrap(spec("none")).argv;
    const policy = JSON.parse(wrapped[2] as string) as { read_paths: string[]; write_paths: string[]; network: string };
    expect(policy.network).toBe("none");
    expect(policy.read_paths).toContain(path.join(base, "declared-read"));
    expect(policy.write_paths).toEqual([path.join(base, "declared-write")]);
    expect(wrapped.slice(3)).toEqual(["--", ...spec("none").argv]);
    expect(selectSandboxProvider("claude-code-cli", [], [launcher])?.id).toBe("host");
  });

  it.skipIf(process.platform !== "darwin" && !(process.platform === "linux" && bubblewrapProvider.available()))(
    "a launcher that enforces the policy it is handed confines the tool",
    () => {
      // The fixture launcher maps the host policy onto the platform provider, so the
      // host path (policy JSON -> enforcement) is exercised end to end.
      const file = path.join(base, "launcher.js");
      const provider = process.platform === "darwin" ? "seatbeltProfile" : "bubblewrapArgs";
      fs.writeFileSync(
        file,
        `const {spawnSync}=require("child_process");` +
          `const p=JSON.parse(process.argv[2]);const argv=process.argv.slice(process.argv.indexOf("--")+1);` +
          `const spec={argv,cwd:p.cwd,readPaths:p.read_paths,writePaths:p.write_paths,network:p.network};` +
          `const m=require(${JSON.stringify(path.resolve(__dirname, "tool-sandbox.ts"))});` +
          `const cmd=${provider === "seatbeltProfile" ? `["/usr/bin/sandbox-exec","-p",m.seatbeltProfile(spec),...argv]` : `["bwrap",...m.bubblewrapArgs(spec),...argv]`};` +
          `const r=spawnSync(cmd[0],cmd.slice(1),{stdio:"inherit"});process.exit(r.status??1);`,
      );
      const bun = process.argv0.includes("bun") ? process.argv0 : "bun";
      const launcher = { host: "claude-code-cli", argv: [bun, file, "{policy}"], verified: true };
      provesConfinement(hostSandboxProvider("claude-code-cli", [launcher]));
    },
  );
});

describe("selection and the unconfined rule", () => {
  const none: SandboxProvider = { id: "none", available: () => false, wrap: () => ({ argv: [] }) };
  const some: SandboxProvider = { id: "fake", available: () => true, wrap: (s) => ({ argv: s.argv }) };

  it("prefers the host's provider, then the platform's, else none", () => {
    expect(selectSandboxProvider(null, [none, some], [])?.id).toBe("fake");
    expect(selectSandboxProvider(null, [none], [])).toBeNull();
  });

  it("with a provider, the tool is sandboxed whatever the approval says", () => {
    expect(planConfinement(some, { unconfined: ["linux", "darwin"] }, "linux").mode).toBe("sandboxed");
  });

  it("with no provider, the tool runs only when its approval carries the unconfined line for this platform", () => {
    expect(planConfinement(null, { unconfined: [] }, "linux").mode).toBe("refused");
    expect(planConfinement(null, { unconfined: ["darwin"] }, "linux").mode).toBe("refused");
    expect(planConfinement(null, null, "linux").mode).toBe("refused");
    const plan = planConfinement(null, { unconfined: ["linux"] }, "linux");
    expect(plan.mode).toBe("unconfined");
    if (plan.mode === "unconfined") expect(plan.line).toBe(UNCONFINED_LINE);
  });
});
