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

// src/runtime/shims/cline-plugin.ts
var HOST = "cline";
function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function conversationOf(ctx) {
  const snap = isObject(ctx["snapshot"]) ? ctx["snapshot"] : {};
  const id = snap["conversationId"] ?? snap["agentId"];
  return typeof id === "string" ? id : "cline";
}
function promptOf(ctx) {
  const snap = isObject(ctx["snapshot"]) ? ctx["snapshot"] : {};
  const messages = Array.isArray(snap["messages"]) ? snap["messages"] : [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!isObject(m) || m["role"] !== "user") continue;
    const content = m["content"];
    if (typeof content === "string") return content;
    if (Array.isArray(content)) return content.map((c) => isObject(c) && typeof c["text"] === "string" ? c["text"] : "").join("");
  }
  return void 0;
}
function report(stderr) {
  for (const line of stderr.split("\n")) {
    if (line.trim().length === 0) continue;
    if (isObserveLine(line) && process.env["GUILD_HOOK_STDERR"] !== "1") continue;
    process.stderr.write(`${line}
`);
  }
}
function contextOf(answer) {
  const c = answer?.["appendContext"];
  return typeof c === "string" && c.length > 0 ? c : null;
}
var started = /* @__PURE__ */ new Set();
async function run(event, payload) {
  const cwd = process.cwd();
  const r = await runHookChild(__dirname, HOST, event, { cwd, ...payload }, cwd);
  report(r.stderr);
  return r;
}
var plugin = {
  name: "guild",
  manifest: { capabilities: ["hooks"] },
  setup() {
  },
  hooks: {
    async beforeRun(ctx) {
      const conversationId = conversationOf(ctx);
      const parts = [];
      if (!started.has(conversationId)) {
        started.add(conversationId);
        const r2 = await run("SessionStart", { host_event: "beforeRun", conversationId, source: "startup" });
        if (r2.failure !== null) report(r2.failure);
        const c2 = contextOf(r2.answer);
        if (c2 !== null) parts.push(c2);
      }
      const r = await run("UserPromptSubmit", { host_event: "beforeRun", conversationId, prompt: promptOf(ctx) });
      if (r.failure !== null) report(r.failure);
      const c = contextOf(r.answer);
      if (c !== null) parts.push(c);
      return parts.length > 0 ? { appendContext: parts.join("\n\n") } : void 0;
    },
    async beforeTool(ctx) {
      const call = isObject(ctx["toolCall"]) ? ctx["toolCall"] : {};
      const tool = typeof call["toolName"] === "string" ? call["toolName"] : isObject(ctx["tool"]) ? ctx["tool"]["name"] : void 0;
      const r = await run("PreToolUse", { host_event: "beforeTool", conversationId: conversationOf(ctx), tool, toolCallId: call["toolCallId"], input: ctx["input"] });
      if (r.failure !== null) return { skip: true, reason: r.failure };
      const a = r.answer;
      if (a === null) return void 0;
      if (a["skip"] === true) return { skip: true, reason: typeof a["reason"] === "string" ? a["reason"] : "Blocked by Guild" };
      return isObject(a["input"]) ? { input: a["input"] } : void 0;
    },
    async afterTool(ctx) {
      const call = isObject(ctx["toolCall"]) ? ctx["toolCall"] : {};
      const result = isObject(ctx["result"]) ? ctx["result"]["output"] : void 0;
      const r = await run("PostToolUse", { host_event: "afterTool", conversationId: conversationOf(ctx), tool: call["toolName"], toolCallId: call["toolCallId"], input: ctx["input"], result });
      if (r.failure !== null) report(r.failure);
      return void 0;
    },
    async afterRun(ctx) {
      const r = await run("Stop", { host_event: "afterRun", conversationId: conversationOf(ctx) });
      if (r.failure !== null) report(r.failure);
      return void 0;
    }
  }
};
module.exports = plugin;
module.exports.default = plugin;
