var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/runtime/shims/pi-extension.ts
var import_node_crypto = require("node:crypto");

// src/runtime/shims/hook-child.ts
var import_node_child_process = require("node:child_process");
var path = __toESM(require("node:path"));
var DEFAULT_TIMEOUT_MS = 6e4;
function timeoutMs(env) {
  const n = Number(env["GUILD_SHIM_TIMEOUT_MS"]);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_TIMEOUT_MS;
}
function hookRuntimes(env = process.env) {
  const pinned = env["GUILD_NODE"];
  if (typeof pinned === "string" && pinned.length > 0) return [pinned];
  if (process.versions.bun === void 0) return [process.execPath];
  return ["node", "bun"];
}
function runOnce(runtime, entry, args, stdin, cwd, env) {
  return new Promise((resolve2) => {
    const child = (0, import_node_child_process.spawn)(runtime, [entry, ...args], { cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const out = [];
    const err = [];
    let timedOut = false;
    let settled = false;
    const finish = (code, spawnError) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve2({ code, stdout: Buffer.concat(out).toString("utf8"), stderr: Buffer.concat(err).toString("utf8"), spawnError, timedOut });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs(env));
    child.stdout.on("data", (c) => out.push(c));
    child.stderr.on("data", (c) => err.push(c));
    child.on("error", (e) => finish(null, e));
    child.on("close", (code) => finish(code, null));
    child.stdin.on("error", () => void 0);
    child.stdin.end(stdin);
  });
}
async function runHookChild(dir, host, event, payload, cwd, env = process.env) {
  const entry = path.join(dir, "guild-hook-entry.js");
  const stdin = JSON.stringify({ ...payload, hook_event_name: event });
  const childEnv = { ...env, GUILD_PLUGIN_ROOT: path.resolve(dir, "..", "..") };
  const runtimes = hookRuntimes(env);
  let last = "no runtime to run the Guild hook";
  for (const runtime of runtimes) {
    const r = await runOnce(runtime, entry, [event, "--host", host], stdin, cwd, childEnv);
    if (r.spawnError !== null) {
      last = `cannot run ${runtime}: ${r.spawnError.message}`;
      if (r.spawnError.code === "ENOENT") continue;
      return { answer: null, stderr: "", failure: last };
    }
    if (r.timedOut) return { answer: null, stderr: r.stderr, failure: `Guild ${event} hook timed out` };
    if (r.code !== 0) {
      const detail = r.stderr.trim().split("\n").pop() ?? "";
      return { answer: null, stderr: r.stderr, failure: `Guild ${event} hook exited ${r.code}${detail.length > 0 ? `: ${detail}` : ""}` };
    }
    const text = r.stdout.trim();
    if (text.length === 0) return { answer: null, stderr: r.stderr, failure: null };
    try {
      const parsed = JSON.parse(text);
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      return { answer: parsed, stderr: r.stderr, failure: null };
    } catch {
      return { answer: null, stderr: r.stderr, failure: `Guild ${event} hook printed an answer that is not a JSON object` };
    }
  }
  return { answer: null, stderr: "", failure: last };
}
function isObserveLine(line) {
  return line.startsWith('{"schema_version":"guild.hook_observe.v1"');
}

// src/runtime/shims/pi-extension.ts
var HOST = "pi";
var processSession = (0, import_node_crypto.randomUUID)();
function sessionId(ctx) {
  const sm = ctx.sessionManager;
  const id = typeof sm?.getSessionId === "function" ? sm.getSessionId() : void 0;
  if (typeof id === "string" && id.length > 0) return id;
  const file = typeof sm?.getSessionFile === "function" ? sm.getSessionFile() : void 0;
  return typeof file === "string" && file.length > 0 ? file : processSession;
}
function cwdOf(ctx) {
  return typeof ctx.cwd === "string" && ctx.cwd.length > 0 ? ctx.cwd : process.cwd();
}
function report(ctx, stderr) {
  for (const line of stderr.split("\n")) {
    if (line.trim().length === 0) continue;
    if (isObserveLine(line)) {
      if (!ctx.hasUI) process.stderr.write(`${line}
`);
    } else if (ctx.hasUI && typeof ctx.ui?.notify === "function") {
      ctx.ui.notify(line, "info");
    } else {
      process.stderr.write(`${line}
`);
    }
  }
}
function messageOf(answer) {
  const m = answer?.["message"];
  if (m === null || typeof m !== "object") return null;
  const content = m["content"];
  return typeof content === "string" && content.length > 0 ? { customType: "guild", content, display: false } : null;
}
function guildPiExtension(pi) {
  const pending = /* @__PURE__ */ new Map();
  const run = async (event, payload, ctx) => {
    const r = await runHookChild(__dirname, HOST, event, { session_id: sessionId(ctx), cwd: cwdOf(ctx), ...payload }, cwdOf(ctx));
    report(ctx, r.stderr);
    return r;
  };
  pi.on("session_start", async (e, ctx) => {
    const r = await run("SessionStart", { host_event: "session_start", source: e["reason"] }, ctx);
    if (r.failure !== null) report(ctx, r.failure);
    const m = messageOf(r.answer);
    if (m !== null) pending.set(sessionId(ctx), m.content);
    return void 0;
  });
  pi.on("before_agent_start", async (e, ctx) => {
    const r = await run("UserPromptSubmit", { host_event: "before_agent_start", prompt: e["prompt"] }, ctx);
    if (r.failure !== null) report(ctx, r.failure);
    const parts = [];
    const start = pending.get(sessionId(ctx));
    if (start !== void 0) {
      parts.push(start);
      pending.delete(sessionId(ctx));
    }
    const m = messageOf(r.answer);
    if (m !== null) parts.push(m.content);
    return parts.length > 0 ? { message: { customType: "guild", content: parts.join("\n\n"), display: false } } : void 0;
  });
  pi.on("tool_call", async (e, ctx) => {
    const r = await run("PreToolUse", { host_event: "tool_call", toolName: e["toolName"], toolCallId: e["toolCallId"], input: e["input"] }, ctx);
    if (r.failure !== null) return { block: true, reason: r.failure };
    const a = r.answer;
    if (a === null) return void 0;
    if (a["block"] === true) return { block: true, reason: typeof a["reason"] === "string" ? a["reason"] : "Blocked by Guild" };
    const patch = a["input"];
    const input = e["input"];
    if (patch !== null && typeof patch === "object" && input !== null && typeof input === "object") {
      Object.assign(input, patch);
    }
    return void 0;
  });
  pi.on("tool_result", async (e, ctx) => {
    const r = await run("PostToolUse", { host_event: "tool_result", toolName: e["toolName"], toolCallId: e["toolCallId"], input: e["input"], content: e["content"], isError: e["isError"] }, ctx);
    if (r.failure !== null) report(ctx, r.failure);
    return void 0;
  });
  const plain = (piEvent, guildEvent) => pi.on(piEvent, async (_e, ctx) => {
    const r = await run(guildEvent, { host_event: piEvent }, ctx);
    if (r.failure !== null) report(ctx, r.failure);
    return void 0;
  });
  plain("session_before_compact", "PreCompact");
  plain("agent_end", "Stop");
  plain("session_shutdown", "SessionEnd");
}
module.exports = guildPiExtension;
