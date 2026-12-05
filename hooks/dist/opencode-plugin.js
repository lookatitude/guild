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

// src/runtime/shims/opencode-plugin.ts
var HOST = "opencode";
function report(stderr) {
  if (process.stdout.isTTY && process.env["GUILD_HOOK_STDERR"] !== "1") return;
  for (const line of stderr.split("\n")) {
    if (line.trim().length > 0) process.stderr.write(`${line}
`);
  }
}
function systemOf(answer) {
  const s = answer?.["system"];
  return typeof s === "string" && s.length > 0 ? s : null;
}
function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
var plugin = {
  id: "guild",
  async setup(ctx) {
    const directory = typeof ctx.location?.directory === "string" ? ctx.location.directory : process.cwd();
    const started = /* @__PURE__ */ new Set();
    const text = /* @__PURE__ */ new Map();
    const run = async (event, payload) => {
      const r = await runHookChild(__dirname, HOST, event, { directory, ...payload }, directory);
      report(r.stderr.split("\n").filter((l) => !isObserveLine(l) || process.env["GUILD_HOOK_STDERR"] === "1").join("\n"));
      return r;
    };
    await ctx.session.hook("prompt", async (e) => {
      const sessionID = typeof e["sessionID"] === "string" ? e["sessionID"] : "";
      const entry = text.get(sessionID) ?? { start: null, prompt: null };
      if (!started.has(sessionID)) {
        started.add(sessionID);
        const r2 = await run("SessionStart", { host_event: "session.prompt", sessionID, source: "startup" });
        if (r2.failure !== null) report(r2.failure);
        entry.start = systemOf(r2.answer);
      }
      const prompt = isObject(e["prompt"]) ? e["prompt"]["text"] : void 0;
      const r = await run("UserPromptSubmit", { host_event: "session.prompt", sessionID, prompt });
      if (r.failure !== null) report(r.failure);
      entry.prompt = systemOf(r.answer);
      text.set(sessionID, entry);
    });
    await ctx.session.hook("context", (e) => {
      const sessionID = typeof e["sessionID"] === "string" ? e["sessionID"] : "";
      const entry = text.get(sessionID);
      const system = e["system"];
      if (entry === void 0 || !Array.isArray(system)) return;
      for (const t of [entry.start, entry.prompt]) if (t !== null) system.push({ type: "text", text: t });
    });
    await ctx.tool.hook("execute.before", async (e) => {
      const r = await run("PreToolUse", { host_event: "tool.execute.before", sessionID: e["sessionID"], tool: e["tool"], id: e["id"], input: e["input"] });
      if (r.failure !== null) throw new Error(r.failure);
      const a = r.answer;
      if (a === null) return;
      if (typeof a["error"] === "string") throw new Error(a["error"]);
      if (isObject(a["input"]) && isObject(e["input"])) Object.assign(e["input"], a["input"]);
    });
    await ctx.tool.hook("execute.after", async (e) => {
      const result = isObject(e["result"]) ? e["result"]["output"] : isObject(e["error"]) ? e["error"]["message"] : void 0;
      const r = await run("PostToolUse", { host_event: "tool.execute.after", sessionID: e["sessionID"], tool: e["tool"], id: e["id"], input: e["input"], result });
      if (r.failure !== null) report(r.failure);
    });
    await ctx.session.hook("compaction", async (e) => {
      const r = await run("PreCompact", { host_event: "session.compaction", sessionID: e["sessionID"] });
      if (r.failure !== null) report(r.failure);
    });
  }
};
module.exports = plugin;
