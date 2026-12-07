#!/usr/bin/env node
if (require.main === module) { const a = process.argv.slice(2), e = a.indexOf("--"); if ((e < 0 ? a : a.slice(0, e)).some((x) => x === "--help" || x === "-h")) { require("fs").writeSync(1, "usage: node runtime/scripts/knowledge-orchestrator.js --phase=round1|round2|finalize --cwd <repoRoot> [--run-id <id>] [--generated-at <iso>]\n"); process.exit(0); } }
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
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
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/domains/state/io/env.ts
function processEnv() {
  return process.env;
}
function envVar(name) {
  return process.env[name];
}
var init_env = __esm({
  "src/domains/state/io/env.ts"() {
  }
});

// src/domains/state/storage/plugin-install-guard.ts
function assertNotUnderPluginInstall(absPath, pluginInstallRoot) {
  const root = pluginInstallRoot ?? envVar("GUILD_PLUGIN_ROOT") ?? envVar("CLAUDE_PLUGIN_ROOT") ?? envVar("CODEX_PLUGIN_ROOT");
  if (!root) return;
  const resolvedRoot = path.resolve(root);
  const rel3 = path.relative(resolvedRoot, path.resolve(absPath));
  if (rel3 === "" || !rel3.startsWith("..") && !path.isAbsolute(rel3)) {
    const underOwnDotGuild = rel3 === ".guild" || rel3.startsWith(`.guild${path.sep}`);
    if (underOwnDotGuild && fs.existsSync(path.join(resolvedRoot, ".git"))) return;
    throw new Error(`project-created Guild artifact would be written under plugin install dir: ${absPath}`);
  }
}
var fs, path;
var init_plugin_install_guard = __esm({
  "src/domains/state/storage/plugin-install-guard.ts"() {
    fs = __toESM(require("node:fs"));
    path = __toESM(require("node:path"));
    init_env();
  }
});

// src/domains/state/storage/atomic-write.ts
function atomicWrite(targetPath, content, pluginInstallRoot) {
  writeThroughTemp(targetPath, content, false, pluginInstallRoot);
}
function writeThroughTemp(targetPath, content, durable, pluginInstallRoot) {
  assertNotUnderPluginInstall(targetPath, pluginInstallRoot);
  const dir = path2.dirname(targetPath);
  fs2.mkdirSync(dir, { recursive: true });
  const unique = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const tmpPath = path2.join(dir, `.${path2.basename(targetPath)}.tmp-${unique}`);
  if (durable) {
    const fd = fs2.openSync(tmpPath, "w");
    try {
      fs2.writeFileSync(fd, content, "utf8");
      fs2.fsyncSync(fd);
    } finally {
      fs2.closeSync(fd);
    }
  } else {
    fs2.writeFileSync(tmpPath, content, "utf8");
  }
  try {
    fs2.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      fs2.unlinkSync(tmpPath);
    } catch {
    }
    throw err;
  }
}
var fs2, path2, crypto;
var init_atomic_write = __esm({
  "src/domains/state/storage/atomic-write.ts"() {
    fs2 = __toESM(require("fs"));
    path2 = __toESM(require("path"));
    crypto = __toESM(require("crypto"));
    init_plugin_install_guard();
  }
});

// src/domains/kernel/module-registry/module-manifest.ts
var OWNED_INVENTORY_CATEGORIES;
var init_module_manifest = __esm({
  "src/domains/kernel/module-registry/module-manifest.ts"() {
    OWNED_INVENTORY_CATEGORIES = Object.freeze([
      "commands",
      "skills",
      "agents",
      "hooks",
      "mcp_servers",
      "scripts"
    ]);
  }
});

// src/domains/kernel/collections/sealed-collections.ts
function regExpWritesLastIndex(re) {
  return re.global || re.sticky;
}
function freezeRegExpSafely(re) {
  if (regExpWritesLastIndex(re)) return false;
  Object.freeze(re);
  return true;
}
function refuseMutator(label, method) {
  return () => {
    throw new TypeError(
      `${label} is a sealed collection: ${method}() would silently change a closed vocabulary`
    );
  };
}
function sealSet(values, label = "this Set") {
  const inner = new Set(values);
  const facade = {
    [SEALED_BRAND]: "set",
    // A data property, not a getter: `inner` is unreachable from outside these closures,
    // so the size is constant for the life of the value.
    size: inner.size,
    has: (value) => inner.has(value),
    keys: () => inner.keys(),
    values: () => inner.values(),
    entries: () => inner.entries(),
    forEach: (callback, thisArg) => {
      inner.forEach((value, value2) => callback.call(thisArg, value, value2, facade));
    },
    [Symbol.iterator]: () => inner[Symbol.iterator](),
    add: refuseMutator(label, "add"),
    delete: refuseMutator(label, "delete"),
    clear: refuseMutator(label, "clear")
  };
  return Object.freeze(facade);
}
function sealMap(entries, label = "this Map") {
  const inner = new Map(entries);
  const facade = {
    [SEALED_BRAND]: "map",
    size: inner.size,
    has: (key) => inner.has(key),
    get: (key) => inner.get(key),
    keys: () => inner.keys(),
    values: () => inner.values(),
    entries: () => inner.entries(),
    forEach: (callback, thisArg) => {
      inner.forEach((value, key) => callback.call(thisArg, value, key, facade));
    },
    [Symbol.iterator]: () => inner[Symbol.iterator](),
    set: refuseMutator(label, "set"),
    delete: refuseMutator(label, "delete"),
    clear: refuseMutator(label, "clear")
  };
  return Object.freeze(facade);
}
function isSealedCollection(value) {
  if (value === null || typeof value !== "object") return false;
  if (value instanceof Set || value instanceof Map) return false;
  const brand = value[SEALED_BRAND];
  return (brand === "set" || brand === "map") && Object.isFrozen(value);
}
function sealedCollectionValues(value) {
  if (!isSealedCollection(value)) return void 0;
  return [...value];
}
function deepFreeze(value, options = {}) {
  const policy = options.regexps ?? "safe";
  const seen = /* @__PURE__ */ new WeakSet();
  const walk = (node) => {
    if (node === null || typeof node !== "object") return;
    const obj = node;
    if (seen.has(obj)) return;
    seen.add(obj);
    if (obj instanceof RegExp) {
      if (policy === "freeze") Object.freeze(obj);
      else if (policy === "safe") freezeRegExpSafely(obj);
      return;
    }
    if (obj instanceof Date) {
      return;
    }
    if (obj instanceof Set || obj instanceof Map) {
      throw new TypeError(
        "deepFreeze: refusing to 'freeze' a Set/Map \u2014 freeze does not close membership and the intrinsics reach past neutered own methods. Declare it with sealSet()/sealMap()."
      );
    }
    const sealedValues = sealedCollectionValues(obj);
    if (sealedValues !== void 0) {
      for (const entry of sealedValues) walk(entry);
      return;
    }
    Object.freeze(obj);
    for (const key of Reflect.ownKeys(obj)) {
      const descriptor = Object.getOwnPropertyDescriptor(obj, key);
      if (!descriptor || !("value" in descriptor)) continue;
      walk(descriptor.value);
    }
  };
  walk(value);
  return value;
}
function frozenList(items, options = {}) {
  return deepFreeze(items.slice(), options);
}
var SEALED_BRAND;
var init_sealed_collections = __esm({
  "src/domains/kernel/collections/sealed-collections.ts"() {
    SEALED_BRAND = /* @__PURE__ */ Symbol.for("guild.sealed_collection.v1");
  }
});

// src/domains/kernel/module-registry/deep-import-allowlist.ts
var LEARN_SOURCE_BASIS, KTD29_DEEP_IMPORTS;
var init_deep_import_allowlist = __esm({
  "src/domains/kernel/module-registry/deep-import-allowlist.ts"() {
    init_sealed_collections();
    LEARN_SOURCE_BASIS = ["knowledge/publish/source-basis"];
    KTD29_DEEP_IMPORTS = sealMap(
      [
        // Tool-use hot paths read a write classifier and lane attribution; the full indexes would be evaluated per call.
        ["hooks/pre-tool-use.ts", ["config/capability/context-manager-contract", "telemetry/capture/lane-attribution"]],
        ["hooks/post-tool-use.ts", ["telemetry/capture/lane-attribution"]],
        ["src/runtime/hooks/lean-lead-guard.ts", ["telemetry/capture/lane-attribution"]],
        ["src/runtime/hooks/lifecycle-gate.ts", ["telemetry/capture/lane-attribution"]],
        // The capability-profile CLI reads two config defaults; the config index adds ~100 KB.
        ["scripts/capability-profile.ts", ["config/settings/config-defaults", "config/capability/candidate-surface", "config/capability/profile-emit", "config/capability/project-capability-profile", "state/storage/ensure-storage-layout"]],
        // K01 (CW-13): avoids pulling recall/harvest into learn runtime bundles.
        ["scripts/learn/k-stage-staleness.ts", [...LEARN_SOURCE_BASIS, "state/storage/ensure-storage-layout"]],
        ["scripts/learn/lib/ignore.ts", LEARN_SOURCE_BASIS],
        ["scripts/learn/lib/paths.ts", [...LEARN_SOURCE_BASIS, "state/storage/ensure-storage-layout"]],
        ["scripts/learn/lib/resolve-calls-ts.ts", LEARN_SOURCE_BASIS],
        ["scripts/learn/lib/tsconfig-chain.ts", LEARN_SOURCE_BASIS],
        ["scripts/learn/scan.ts", [...LEARN_SOURCE_BASIS, "state/storage/ensure-storage-layout"]],
        // K02 (CW-16): same bundle reason; staleness also reaches the freshness boundary.
        ["scripts/learn/staleness.ts", ["knowledge/publish/source-basis", "knowledge/publish/freshness-boundary", "knowledge/publish/publication-boundary"]],
        ["scripts/learn/lib/dependency-manifest.ts", LEARN_SOURCE_BASIS],
        ["scripts/learn/lib/dependency-invalidation.test.ts", ["knowledge/publish/source-basis", "knowledge/publish/freshness-boundary"]],
        ["scripts/learn/lib/source-basis.test.ts", ["knowledge/publish/source-basis", "knowledge/context/working-set"]],
        // K03 (CW-20): same bundle reason; learn writers publish through the generation store.
        // K04 (CW-25): same bundle reason; learn generations carry the decision refs.
        ["scripts/learn/lib/publish.ts", ["state/storage/ensure-storage-layout", "knowledge/publish/publication", "knowledge/publish/source-basis", "knowledge/write/decision-propagation", "kernel/collections/sealed-collections"]],
        ["scripts/learn/lib/publication-writers.test.ts", ["knowledge/publish/publication", "knowledge/write/decision-propagation"]],
        // Hooks and launch-path CLIs that reached scripts/lib directly before the
        // distribution move: the distribution barrel carries the release-conformance
        // evaluators, which must stay out of these bundles.
        ["hooks/update-check.ts", ["distribution/package/update-check"]],
        ["hooks/lib/compatibility-skill-guard.ts", ["distribution/capability/compatibility-loader"]],
        ["src/runtime/cli/guild-run.ts", ["distribution/package/self-update", "distribution/package/update-check", "adapters/core/host-adapter-factory", "adapters/core/host-run-envelope"]],
        // The adapters barrel keeps the concrete per-host adapters out of every registry
        // consumer's bundle; only these launch-path CLIs reach the factory and contracts.
        ["src/runtime/cli/mixed-host-contracts.ts", ["adapters/core/mixed-host-contracts"]],
        ["src/runtime/cli/agent-team-launcher.ts", ["distribution/capability/definition-ref-for-dispatch"]],
        ["src/runtime/cli/agent-team-launcher-support.ts", ["distribution/capability/compatibility-loader", "distribution/capability/inline-specialist-identity", "distribution/capability/migration-evidence"]],
        ["src/runtime/cli/definition-ref-for-dispatch.ts", ["distribution/capability/definition-ref-for-dispatch"]],
        ["src/runtime/cli/task-cell-controller-cli.ts", ["distribution/capability/definition-ref-for-dispatch"]],
        // The lazy evidence chunk exists to keep the migration-evidence chain out of the
        // capability-profile bundle; the distribution barrel would pull it back in whole.
        ["src/runtime/cli/capability-profile-evidence.ts", ["distribution/capability/migration-evidence"]],
        // A04: only the packaged Stack entrypoints carry the v2 reader and its ~250KB contract
        // JSON; the lifecycle barrel is whole-required by other bundles, so it must not export them.
        // T04: the complete project read serves from the same packaged entry; telemetry's barrel stays
        // free of it for the same reason.
        // Author-plane v1→v2 migration tooling stays off the lifecycle barrel for the same reason.
        ["src/runtime/cli/stack-migration.ts", ["lifecycle/stack/stack-migration"]],
        ["src/runtime/cli/stack-migration.test.ts", ["lifecycle/stack/stack-migration"]],
        ["src/runtime/cli/stack-operations.ts", ["lifecycle/stack/stack-contract-reader", "lifecycle/stack/stack-contract-validator", "lifecycle/stack/stack-contract-reader-validator", "telemetry/dashboard/project-read-v2", "telemetry/dashboard/metric-series-v2"]],
        ["src/runtime/cli/stack-operations.test.ts", ["lifecycle/stack/stack-contract-validator"]],
        // The stack validators carry ajv, which the lifecycle barrel must not pull into every bundle.
        ["src/runtime/cli/stack-qualify-host.ts", ["lifecycle/stack/stack-contract-validator"]],
        ["tests/e00/run-continuation.test.ts", ["lifecycle/stack/stack-contract-validator"]],
        ["tests/e00/e00-stack-profile-boundary-ta.test.ts", ["lifecycle/stack/stack-contract-validator"]],
        ["tests/e00/run-lineage.test.ts", ["lifecycle/stack/stack-contract-validator"]],
        ["tests/e00/support/close-check-proc.ts", ["lifecycle/stack/stack-contract-validator"]],
        ["tests/stack/managed-node-process.test.ts", ["lifecycle/stack/stack-contract-validator"]],
        ["tests/e2e/stack-p05.test.ts", ["lifecycle/stack/stack-contract-validator"]],
        ["tests/stack/stack-p05.test.ts", ["lifecycle/stack/stack-contract-validator"]],
        ["tests/e2e/stack-a08-foundation.test.ts", ["lifecycle/stack/stack-contract-validator"]],
        ["tests/stack/stack-managed.test.ts", ["lifecycle/stack/stack-contract-validator"]],
        ["tests/stack/managed-claude-qualification.test.ts", ["lifecycle/stack/stack-contract-validator"]],
        // T01: the AT19/AT20 test drives the R01 records (lifecycle-internal) into the
        // trace capture, which stays off the telemetry index until activation.
        ["src/domains/lifecycle/runs/controller/trace-capture.test.ts", ["telemetry/capture/trace-capture-v3"]]
      ].map(([k, v]) => [k, frozenList(v)]),
      "KTD29_DEEP_IMPORTS"
    );
  }
});

// src/domains/kernel/bootstrap/plugin-root.ts
function findPluginRoot(fromDir) {
  let dir = path3.resolve(fromDir);
  for (; ; ) {
    if (fs3.existsSync(path3.join(dir, PLUGIN_ROOT_MARKER))) return dir;
    const parent = path3.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
var fs3, path3, PLUGIN_ROOT_MARKER;
var init_plugin_root = __esm({
  "src/domains/kernel/bootstrap/plugin-root.ts"() {
    fs3 = __toESM(require("node:fs"));
    path3 = __toESM(require("node:path"));
    PLUGIN_ROOT_MARKER = path3.join("runtime", "guild-mcp.js");
  }
});

// scripts/node_modules/js-yaml/lib/common.js
var require_common = __commonJS({
  "scripts/node_modules/js-yaml/lib/common.js"(exports2, module2) {
    "use strict";
    function isNothing(subject) {
      return typeof subject === "undefined" || subject === null;
    }
    function isObject(subject) {
      return typeof subject === "object" && subject !== null;
    }
    function toArray(sequence) {
      if (Array.isArray(sequence)) return sequence;
      else if (isNothing(sequence)) return [];
      return [sequence];
    }
    function extend(target, source) {
      if (source) {
        const sourceKeys = Object.keys(source);
        for (let index = 0, length = sourceKeys.length; index < length; index += 1) {
          const key = sourceKeys[index];
          target[key] = source[key];
        }
      }
      return target;
    }
    function repeat(string, count) {
      let result2 = "";
      for (let cycle = 0; cycle < count; cycle += 1) {
        result2 += string;
      }
      return result2;
    }
    function isNegativeZero(number) {
      return number === 0 && Number.NEGATIVE_INFINITY === 1 / number;
    }
    module2.exports.isNothing = isNothing;
    module2.exports.isObject = isObject;
    module2.exports.toArray = toArray;
    module2.exports.repeat = repeat;
    module2.exports.isNegativeZero = isNegativeZero;
    module2.exports.extend = extend;
  }
});

// scripts/node_modules/js-yaml/lib/exception.js
var require_exception = __commonJS({
  "scripts/node_modules/js-yaml/lib/exception.js"(exports2, module2) {
    "use strict";
    function formatError(exception, compact) {
      let where = "";
      const message = exception.reason || "(unknown reason)";
      if (!exception.mark) return message;
      if (exception.mark.name) {
        where += 'in "' + exception.mark.name + '" ';
      }
      where += "(" + (exception.mark.line + 1) + ":" + (exception.mark.column + 1) + ")";
      if (!compact && exception.mark.snippet) {
        where += "\n\n" + exception.mark.snippet;
      }
      return message + " " + where;
    }
    function YAMLException(reason, mark) {
      Error.call(this);
      this.name = "YAMLException";
      this.reason = reason;
      this.mark = mark;
      this.message = formatError(this, false);
      if (Error.captureStackTrace) {
        Error.captureStackTrace(this, this.constructor);
      } else {
        this.stack = new Error().stack || "";
      }
    }
    YAMLException.prototype = Object.create(Error.prototype);
    YAMLException.prototype.constructor = YAMLException;
    YAMLException.prototype.toString = function toString(compact) {
      return this.name + ": " + formatError(this, compact);
    };
    module2.exports = YAMLException;
  }
});

// scripts/node_modules/js-yaml/lib/snippet.js
var require_snippet = __commonJS({
  "scripts/node_modules/js-yaml/lib/snippet.js"(exports2, module2) {
    "use strict";
    var common = require_common();
    function getLine(buffer, lineStart, lineEnd, position, maxLineLength) {
      let head = "";
      let tail = "";
      const maxHalfLength = Math.floor(maxLineLength / 2) - 1;
      if (position - lineStart > maxHalfLength) {
        head = " ... ";
        lineStart = position - maxHalfLength + head.length;
      }
      if (lineEnd - position > maxHalfLength) {
        tail = " ...";
        lineEnd = position + maxHalfLength - tail.length;
      }
      return {
        str: head + buffer.slice(lineStart, lineEnd).replace(/\t/g, "\u2192") + tail,
        pos: position - lineStart + head.length
        // relative position
      };
    }
    function padStart(string, max) {
      return common.repeat(" ", max - string.length) + string;
    }
    function makeSnippet(mark, options) {
      options = Object.create(options || null);
      if (!mark.buffer) return null;
      if (!options.maxLength) options.maxLength = 79;
      if (typeof options.indent !== "number") options.indent = 1;
      if (typeof options.linesBefore !== "number") options.linesBefore = 3;
      if (typeof options.linesAfter !== "number") options.linesAfter = 2;
      const re = /\r?\n|\r|\0/g;
      const lineStarts2 = [0];
      const lineEnds = [];
      let match;
      let foundLineNo = -1;
      while (match = re.exec(mark.buffer)) {
        lineEnds.push(match.index);
        lineStarts2.push(match.index + match[0].length);
        if (mark.position <= match.index && foundLineNo < 0) {
          foundLineNo = lineStarts2.length - 2;
        }
      }
      if (foundLineNo < 0) foundLineNo = lineStarts2.length - 1;
      let result2 = "";
      const lineNoLength = Math.min(mark.line + options.linesAfter, lineEnds.length).toString().length;
      const maxLineLength = options.maxLength - (options.indent + lineNoLength + 3);
      for (let i = 1; i <= options.linesBefore; i++) {
        if (foundLineNo - i < 0) break;
        const line2 = getLine(
          mark.buffer,
          lineStarts2[foundLineNo - i],
          lineEnds[foundLineNo - i],
          mark.position - (lineStarts2[foundLineNo] - lineStarts2[foundLineNo - i]),
          maxLineLength
        );
        result2 = common.repeat(" ", options.indent) + padStart((mark.line - i + 1).toString(), lineNoLength) + " | " + line2.str + "\n" + result2;
      }
      const line = getLine(mark.buffer, lineStarts2[foundLineNo], lineEnds[foundLineNo], mark.position, maxLineLength);
      result2 += common.repeat(" ", options.indent) + padStart((mark.line + 1).toString(), lineNoLength) + " | " + line.str + "\n";
      result2 += common.repeat("-", options.indent + lineNoLength + 3 + line.pos) + "^\n";
      for (let i = 1; i <= options.linesAfter; i++) {
        if (foundLineNo + i >= lineEnds.length) break;
        const line2 = getLine(
          mark.buffer,
          lineStarts2[foundLineNo + i],
          lineEnds[foundLineNo + i],
          mark.position - (lineStarts2[foundLineNo] - lineStarts2[foundLineNo + i]),
          maxLineLength
        );
        result2 += common.repeat(" ", options.indent) + padStart((mark.line + i + 1).toString(), lineNoLength) + " | " + line2.str + "\n";
      }
      return result2.replace(/\n$/, "");
    }
    module2.exports = makeSnippet;
  }
});

// scripts/node_modules/js-yaml/lib/type.js
var require_type = __commonJS({
  "scripts/node_modules/js-yaml/lib/type.js"(exports2, module2) {
    "use strict";
    var YAMLException = require_exception();
    var TYPE_CONSTRUCTOR_OPTIONS = [
      "kind",
      "multi",
      "resolve",
      "construct",
      "instanceOf",
      "predicate",
      "represent",
      "representName",
      "defaultStyle",
      "styleAliases"
    ];
    var YAML_NODE_KINDS = [
      "scalar",
      "sequence",
      "mapping"
    ];
    function compileStyleAliases(map) {
      const result2 = {};
      if (map !== null) {
        Object.keys(map).forEach(function(style) {
          map[style].forEach(function(alias) {
            result2[String(alias)] = style;
          });
        });
      }
      return result2;
    }
    function Type(tag, options) {
      options = options || {};
      Object.keys(options).forEach(function(name) {
        if (TYPE_CONSTRUCTOR_OPTIONS.indexOf(name) === -1) {
          throw new YAMLException('Unknown option "' + name + '" is met in definition of "' + tag + '" YAML type.');
        }
      });
      this.options = options;
      this.tag = tag;
      this.kind = options["kind"] || null;
      this.resolve = options["resolve"] || function() {
        return true;
      };
      this.construct = options["construct"] || function(data) {
        return data;
      };
      this.instanceOf = options["instanceOf"] || null;
      this.predicate = options["predicate"] || null;
      this.represent = options["represent"] || null;
      this.representName = options["representName"] || null;
      this.defaultStyle = options["defaultStyle"] || null;
      this.multi = options["multi"] || false;
      this.styleAliases = compileStyleAliases(options["styleAliases"] || null);
      if (YAML_NODE_KINDS.indexOf(this.kind) === -1) {
        throw new YAMLException('Unknown kind "' + this.kind + '" is specified for "' + tag + '" YAML type.');
      }
    }
    module2.exports = Type;
  }
});

// scripts/node_modules/js-yaml/lib/schema.js
var require_schema = __commonJS({
  "scripts/node_modules/js-yaml/lib/schema.js"(exports2, module2) {
    "use strict";
    var YAMLException = require_exception();
    var Type = require_type();
    function compileList(schema, name) {
      const result2 = [];
      schema[name].forEach(function(currentType) {
        let newIndex = result2.length;
        result2.forEach(function(previousType, previousIndex) {
          if (previousType.tag === currentType.tag && previousType.kind === currentType.kind && previousType.multi === currentType.multi) {
            newIndex = previousIndex;
          }
        });
        result2[newIndex] = currentType;
      });
      return result2;
    }
    function compileMap() {
      const result2 = {
        scalar: {},
        sequence: {},
        mapping: {},
        fallback: {},
        multi: {
          scalar: [],
          sequence: [],
          mapping: [],
          fallback: []
        }
      };
      function collectType(type) {
        if (type.multi) {
          result2.multi[type.kind].push(type);
          result2.multi["fallback"].push(type);
        } else {
          result2[type.kind][type.tag] = result2["fallback"][type.tag] = type;
        }
      }
      for (let index = 0, length = arguments.length; index < length; index += 1) {
        arguments[index].forEach(collectType);
      }
      return result2;
    }
    function Schema(definition) {
      return this.extend(definition);
    }
    Schema.prototype.extend = function extend(definition) {
      let implicit = [];
      let explicit = [];
      if (definition instanceof Type) {
        explicit.push(definition);
      } else if (Array.isArray(definition)) {
        explicit = explicit.concat(definition);
      } else if (definition && (Array.isArray(definition.implicit) || Array.isArray(definition.explicit))) {
        if (definition.implicit) implicit = implicit.concat(definition.implicit);
        if (definition.explicit) explicit = explicit.concat(definition.explicit);
      } else {
        throw new YAMLException("Schema.extend argument should be a Type, [ Type ], or a schema definition ({ implicit: [...], explicit: [...] })");
      }
      implicit.forEach(function(type) {
        if (!(type instanceof Type)) {
          throw new YAMLException("Specified list of YAML types (or a single Type object) contains a non-Type object.");
        }
        if (type.loadKind && type.loadKind !== "scalar") {
          throw new YAMLException("There is a non-scalar type in the implicit list of a schema. Implicit resolving of such types is not supported.");
        }
        if (type.multi) {
          throw new YAMLException("There is a multi type in the implicit list of a schema. Multi tags can only be listed as explicit.");
        }
      });
      explicit.forEach(function(type) {
        if (!(type instanceof Type)) {
          throw new YAMLException("Specified list of YAML types (or a single Type object) contains a non-Type object.");
        }
      });
      const result2 = Object.create(Schema.prototype);
      result2.implicit = (this.implicit || []).concat(implicit);
      result2.explicit = (this.explicit || []).concat(explicit);
      result2.compiledImplicit = compileList(result2, "implicit");
      result2.compiledExplicit = compileList(result2, "explicit");
      result2.compiledTypeMap = compileMap(result2.compiledImplicit, result2.compiledExplicit);
      return result2;
    };
    module2.exports = Schema;
  }
});

// scripts/node_modules/js-yaml/lib/type/str.js
var require_str = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/str.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    module2.exports = new Type("tag:yaml.org,2002:str", {
      kind: "scalar",
      construct: function(data) {
        return data !== null ? data : "";
      }
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/seq.js
var require_seq = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/seq.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    module2.exports = new Type("tag:yaml.org,2002:seq", {
      kind: "sequence",
      construct: function(data) {
        return data !== null ? data : [];
      }
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/map.js
var require_map = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/map.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    module2.exports = new Type("tag:yaml.org,2002:map", {
      kind: "mapping",
      construct: function(data) {
        return data !== null ? data : {};
      }
    });
  }
});

// scripts/node_modules/js-yaml/lib/schema/failsafe.js
var require_failsafe = __commonJS({
  "scripts/node_modules/js-yaml/lib/schema/failsafe.js"(exports2, module2) {
    "use strict";
    var Schema = require_schema();
    module2.exports = new Schema({
      explicit: [
        require_str(),
        require_seq(),
        require_map()
      ]
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/null.js
var require_null = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/null.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    function resolveYamlNull(data) {
      if (data === null) return true;
      const max = data.length;
      return max === 1 && data === "~" || max === 4 && (data === "null" || data === "Null" || data === "NULL");
    }
    function constructYamlNull() {
      return null;
    }
    function isNull(object2) {
      return object2 === null;
    }
    module2.exports = new Type("tag:yaml.org,2002:null", {
      kind: "scalar",
      resolve: resolveYamlNull,
      construct: constructYamlNull,
      predicate: isNull,
      represent: {
        canonical: function() {
          return "~";
        },
        lowercase: function() {
          return "null";
        },
        uppercase: function() {
          return "NULL";
        },
        camelcase: function() {
          return "Null";
        },
        empty: function() {
          return "";
        }
      },
      defaultStyle: "lowercase"
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/bool.js
var require_bool = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/bool.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    function resolveYamlBoolean(data) {
      if (data === null) return false;
      const max = data.length;
      return max === 4 && (data === "true" || data === "True" || data === "TRUE") || max === 5 && (data === "false" || data === "False" || data === "FALSE");
    }
    function constructYamlBoolean(data) {
      return data === "true" || data === "True" || data === "TRUE";
    }
    function isBoolean(object2) {
      return Object.prototype.toString.call(object2) === "[object Boolean]";
    }
    module2.exports = new Type("tag:yaml.org,2002:bool", {
      kind: "scalar",
      resolve: resolveYamlBoolean,
      construct: constructYamlBoolean,
      predicate: isBoolean,
      represent: {
        lowercase: function(object2) {
          return object2 ? "true" : "false";
        },
        uppercase: function(object2) {
          return object2 ? "TRUE" : "FALSE";
        },
        camelcase: function(object2) {
          return object2 ? "True" : "False";
        }
      },
      defaultStyle: "lowercase"
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/int.js
var require_int = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/int.js"(exports2, module2) {
    "use strict";
    var common = require_common();
    var Type = require_type();
    function isHexCode(c) {
      return c >= 48 && c <= 57 || c >= 65 && c <= 70 || c >= 97 && c <= 102;
    }
    function isOctCode(c) {
      return c >= 48 && c <= 55;
    }
    function isDecCode(c) {
      return c >= 48 && c <= 57;
    }
    function resolveYamlInteger(data) {
      if (data === null) return false;
      const max = data.length;
      let index = 0;
      let hasDigits = false;
      if (!max) return false;
      let ch = data[index];
      if (ch === "-" || ch === "+") {
        ch = data[++index];
      }
      if (ch === "0") {
        if (index + 1 === max) return true;
        ch = data[++index];
        if (ch === "b") {
          index++;
          for (; index < max; index++) {
            ch = data[index];
            if (ch !== "0" && ch !== "1") return false;
            hasDigits = true;
          }
          return hasDigits && isFinite(parseYamlInteger(data));
        }
        if (ch === "x") {
          index++;
          for (; index < max; index++) {
            if (!isHexCode(data.charCodeAt(index))) return false;
            hasDigits = true;
          }
          return hasDigits && isFinite(parseYamlInteger(data));
        }
        if (ch === "o") {
          index++;
          for (; index < max; index++) {
            if (!isOctCode(data.charCodeAt(index))) return false;
            hasDigits = true;
          }
          return hasDigits && isFinite(parseYamlInteger(data));
        }
      }
      for (; index < max; index++) {
        if (!isDecCode(data.charCodeAt(index))) {
          return false;
        }
        hasDigits = true;
      }
      if (!hasDigits) return false;
      return isFinite(parseYamlInteger(data));
    }
    function parseYamlInteger(data) {
      let value = data;
      let sign = 1;
      let ch = value[0];
      if (ch === "-" || ch === "+") {
        if (ch === "-") sign = -1;
        value = value.slice(1);
        ch = value[0];
      }
      if (value === "0") return 0;
      if (ch === "0") {
        if (value[1] === "b") return sign * parseInt(value.slice(2), 2);
        if (value[1] === "x") return sign * parseInt(value.slice(2), 16);
        if (value[1] === "o") return sign * parseInt(value.slice(2), 8);
      }
      return sign * parseInt(value, 10);
    }
    function constructYamlInteger(data) {
      return parseYamlInteger(data);
    }
    function isInteger(object2) {
      return Object.prototype.toString.call(object2) === "[object Number]" && (object2 % 1 === 0 && !common.isNegativeZero(object2));
    }
    module2.exports = new Type("tag:yaml.org,2002:int", {
      kind: "scalar",
      resolve: resolveYamlInteger,
      construct: constructYamlInteger,
      predicate: isInteger,
      represent: {
        binary: function(obj) {
          return obj >= 0 ? "0b" + obj.toString(2) : "-0b" + obj.toString(2).slice(1);
        },
        octal: function(obj) {
          return obj >= 0 ? "0o" + obj.toString(8) : "-0o" + obj.toString(8).slice(1);
        },
        decimal: function(obj) {
          return obj.toString(10);
        },
        hexadecimal: function(obj) {
          return obj >= 0 ? "0x" + obj.toString(16).toUpperCase() : "-0x" + obj.toString(16).toUpperCase().slice(1);
        }
      },
      defaultStyle: "decimal",
      styleAliases: {
        binary: [2, "bin"],
        octal: [8, "oct"],
        decimal: [10, "dec"],
        hexadecimal: [16, "hex"]
      }
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/float.js
var require_float = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/float.js"(exports2, module2) {
    "use strict";
    var common = require_common();
    var Type = require_type();
    var YAML_FLOAT_PATTERN = new RegExp(
      // 2.5e4, 2.5 and integers
      "^(?:[-+]?(?:[0-9]+)(?:\\.[0-9]*)?(?:[eE][-+]?[0-9]+)?|\\.[0-9]+(?:[eE][-+]?[0-9]+)?|[-+]?\\.(?:inf|Inf|INF)|\\.(?:nan|NaN|NAN))$"
    );
    var YAML_FLOAT_SPECIAL_PATTERN = new RegExp(
      "^(?:[-+]?\\.(?:inf|Inf|INF)|\\.(?:nan|NaN|NAN))$"
    );
    function resolveYamlFloat(data) {
      if (data === null) return false;
      if (!YAML_FLOAT_PATTERN.test(data)) {
        return false;
      }
      if (isFinite(parseFloat(data, 10))) {
        return true;
      }
      return YAML_FLOAT_SPECIAL_PATTERN.test(data);
    }
    function constructYamlFloat(data) {
      let value = data.toLowerCase();
      const sign = value[0] === "-" ? -1 : 1;
      if ("+-".indexOf(value[0]) >= 0) {
        value = value.slice(1);
      }
      if (value === ".inf") {
        return sign === 1 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
      } else if (value === ".nan") {
        return NaN;
      }
      return sign * parseFloat(value, 10);
    }
    var SCIENTIFIC_WITHOUT_DOT = /^[-+]?[0-9]+e/;
    function representYamlFloat(object2, style) {
      if (isNaN(object2)) {
        switch (style) {
          case "lowercase":
            return ".nan";
          case "uppercase":
            return ".NAN";
          case "camelcase":
            return ".NaN";
        }
      } else if (Number.POSITIVE_INFINITY === object2) {
        switch (style) {
          case "lowercase":
            return ".inf";
          case "uppercase":
            return ".INF";
          case "camelcase":
            return ".Inf";
        }
      } else if (Number.NEGATIVE_INFINITY === object2) {
        switch (style) {
          case "lowercase":
            return "-.inf";
          case "uppercase":
            return "-.INF";
          case "camelcase":
            return "-.Inf";
        }
      } else if (common.isNegativeZero(object2)) {
        return "-0.0";
      }
      const res = object2.toString(10);
      return SCIENTIFIC_WITHOUT_DOT.test(res) ? res.replace("e", ".e") : res;
    }
    function isFloat(object2) {
      return Object.prototype.toString.call(object2) === "[object Number]" && (object2 % 1 !== 0 || common.isNegativeZero(object2));
    }
    module2.exports = new Type("tag:yaml.org,2002:float", {
      kind: "scalar",
      resolve: resolveYamlFloat,
      construct: constructYamlFloat,
      predicate: isFloat,
      represent: representYamlFloat,
      defaultStyle: "lowercase"
    });
  }
});

// scripts/node_modules/js-yaml/lib/schema/json.js
var require_json = __commonJS({
  "scripts/node_modules/js-yaml/lib/schema/json.js"(exports2, module2) {
    "use strict";
    module2.exports = require_failsafe().extend({
      implicit: [
        require_null(),
        require_bool(),
        require_int(),
        require_float()
      ]
    });
  }
});

// scripts/node_modules/js-yaml/lib/schema/core.js
var require_core = __commonJS({
  "scripts/node_modules/js-yaml/lib/schema/core.js"(exports2, module2) {
    "use strict";
    module2.exports = require_json();
  }
});

// scripts/node_modules/js-yaml/lib/type/timestamp.js
var require_timestamp = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/timestamp.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    var YAML_DATE_REGEXP = new RegExp(
      "^([0-9][0-9][0-9][0-9])-([0-9][0-9])-([0-9][0-9])$"
    );
    var YAML_TIMESTAMP_REGEXP = new RegExp(
      "^([0-9][0-9][0-9][0-9])-([0-9][0-9]?)-([0-9][0-9]?)(?:[Tt]|[ \\t]+)([0-9][0-9]?):([0-9][0-9]):([0-9][0-9])(?:\\.([0-9]*))?(?:[ \\t]*(Z|([-+])([0-9][0-9]?)(?::([0-9][0-9]))?))?$"
    );
    function resolveYamlTimestamp(data) {
      if (data === null) return false;
      if (YAML_DATE_REGEXP.exec(data) !== null) return true;
      if (YAML_TIMESTAMP_REGEXP.exec(data) !== null) return true;
      return false;
    }
    function constructYamlTimestamp(data) {
      let fraction = 0;
      let delta = null;
      let match = YAML_DATE_REGEXP.exec(data);
      if (match === null) match = YAML_TIMESTAMP_REGEXP.exec(data);
      if (match === null) throw new Error("Date resolve error");
      const year = +match[1];
      const month = +match[2] - 1;
      const day = +match[3];
      if (!match[4]) {
        return new Date(Date.UTC(year, month, day));
      }
      const hour = +match[4];
      const minute = +match[5];
      const second = +match[6];
      if (match[7]) {
        fraction = match[7].slice(0, 3);
        while (fraction.length < 3) {
          fraction += "0";
        }
        fraction = +fraction;
      }
      if (match[9]) {
        const tzHour = +match[10];
        const tzMinute = +(match[11] || 0);
        delta = (tzHour * 60 + tzMinute) * 6e4;
        if (match[9] === "-") delta = -delta;
      }
      const date = new Date(Date.UTC(year, month, day, hour, minute, second, fraction));
      if (delta) date.setTime(date.getTime() - delta);
      return date;
    }
    function representYamlTimestamp(object2) {
      return object2.toISOString();
    }
    module2.exports = new Type("tag:yaml.org,2002:timestamp", {
      kind: "scalar",
      resolve: resolveYamlTimestamp,
      construct: constructYamlTimestamp,
      instanceOf: Date,
      represent: representYamlTimestamp
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/merge.js
var require_merge = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/merge.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    function resolveYamlMerge(data) {
      return data === "<<" || data === null;
    }
    module2.exports = new Type("tag:yaml.org,2002:merge", {
      kind: "scalar",
      resolve: resolveYamlMerge
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/binary.js
var require_binary = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/binary.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    var BASE64_MAP = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=\n\r";
    function resolveYamlBinary(data) {
      if (data === null) return false;
      let bitlen = 0;
      const max = data.length;
      const map = BASE64_MAP;
      for (let idx = 0; idx < max; idx++) {
        const code = map.indexOf(data.charAt(idx));
        if (code > 64) continue;
        if (code < 0) return false;
        bitlen += 6;
      }
      return bitlen % 8 === 0;
    }
    function constructYamlBinary(data) {
      const input = data.replace(/[\r\n=]/g, "");
      const max = input.length;
      const map = BASE64_MAP;
      let bits = 0;
      const result2 = [];
      for (let idx = 0; idx < max; idx++) {
        if (idx % 4 === 0 && idx) {
          result2.push(bits >> 16 & 255);
          result2.push(bits >> 8 & 255);
          result2.push(bits & 255);
        }
        bits = bits << 6 | map.indexOf(input.charAt(idx));
      }
      const tailbits = max % 4 * 6;
      if (tailbits === 0) {
        result2.push(bits >> 16 & 255);
        result2.push(bits >> 8 & 255);
        result2.push(bits & 255);
      } else if (tailbits === 18) {
        result2.push(bits >> 10 & 255);
        result2.push(bits >> 2 & 255);
      } else if (tailbits === 12) {
        result2.push(bits >> 4 & 255);
      }
      return new Uint8Array(result2);
    }
    function representYamlBinary(object2) {
      let result2 = "";
      let bits = 0;
      const max = object2.length;
      const map = BASE64_MAP;
      for (let idx = 0; idx < max; idx++) {
        if (idx % 3 === 0 && idx) {
          result2 += map[bits >> 18 & 63];
          result2 += map[bits >> 12 & 63];
          result2 += map[bits >> 6 & 63];
          result2 += map[bits & 63];
        }
        bits = (bits << 8) + object2[idx];
      }
      const tail = max % 3;
      if (tail === 0) {
        result2 += map[bits >> 18 & 63];
        result2 += map[bits >> 12 & 63];
        result2 += map[bits >> 6 & 63];
        result2 += map[bits & 63];
      } else if (tail === 2) {
        result2 += map[bits >> 10 & 63];
        result2 += map[bits >> 4 & 63];
        result2 += map[bits << 2 & 63];
        result2 += map[64];
      } else if (tail === 1) {
        result2 += map[bits >> 2 & 63];
        result2 += map[bits << 4 & 63];
        result2 += map[64];
        result2 += map[64];
      }
      return result2;
    }
    function isBinary(obj) {
      return Object.prototype.toString.call(obj) === "[object Uint8Array]";
    }
    module2.exports = new Type("tag:yaml.org,2002:binary", {
      kind: "scalar",
      resolve: resolveYamlBinary,
      construct: constructYamlBinary,
      predicate: isBinary,
      represent: representYamlBinary
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/omap.js
var require_omap = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/omap.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    var _hasOwnProperty = Object.prototype.hasOwnProperty;
    var _toString = Object.prototype.toString;
    function resolveYamlOmap(data) {
      if (data === null) return true;
      const objectKeys = {};
      const object2 = data;
      for (let index = 0, length = object2.length; index < length; index += 1) {
        const pair = object2[index];
        let pairHasKey = false;
        if (_toString.call(pair) !== "[object Object]") return false;
        let pairKey;
        for (pairKey in pair) {
          if (_hasOwnProperty.call(pair, pairKey)) {
            if (!pairHasKey) pairHasKey = true;
            else return false;
          }
        }
        if (!pairHasKey) return false;
        if (_hasOwnProperty.call(objectKeys, pairKey)) return false;
        Object.defineProperty(objectKeys, pairKey, { value: true });
      }
      return true;
    }
    function constructYamlOmap(data) {
      return data !== null ? data : [];
    }
    module2.exports = new Type("tag:yaml.org,2002:omap", {
      kind: "sequence",
      resolve: resolveYamlOmap,
      construct: constructYamlOmap
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/pairs.js
var require_pairs = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/pairs.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    var _toString = Object.prototype.toString;
    function resolveYamlPairs(data) {
      if (data === null) return true;
      const object2 = data;
      const result2 = new Array(object2.length);
      for (let index = 0, length = object2.length; index < length; index += 1) {
        const pair = object2[index];
        if (_toString.call(pair) !== "[object Object]") return false;
        const keys = Object.keys(pair);
        if (keys.length !== 1) return false;
        result2[index] = [keys[0], pair[keys[0]]];
      }
      return true;
    }
    function constructYamlPairs(data) {
      if (data === null) return [];
      const object2 = data;
      const result2 = new Array(object2.length);
      for (let index = 0, length = object2.length; index < length; index += 1) {
        const pair = object2[index];
        const keys = Object.keys(pair);
        result2[index] = [keys[0], pair[keys[0]]];
      }
      return result2;
    }
    module2.exports = new Type("tag:yaml.org,2002:pairs", {
      kind: "sequence",
      resolve: resolveYamlPairs,
      construct: constructYamlPairs
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/set.js
var require_set = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/set.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    var _hasOwnProperty = Object.prototype.hasOwnProperty;
    function resolveYamlSet(data) {
      if (data === null) return true;
      const object2 = data;
      for (const key in object2) {
        if (_hasOwnProperty.call(object2, key)) {
          if (object2[key] !== null) return false;
        }
      }
      return true;
    }
    function constructYamlSet(data) {
      return data !== null ? data : {};
    }
    module2.exports = new Type("tag:yaml.org,2002:set", {
      kind: "mapping",
      resolve: resolveYamlSet,
      construct: constructYamlSet
    });
  }
});

// scripts/node_modules/js-yaml/lib/schema/default.js
var require_default = __commonJS({
  "scripts/node_modules/js-yaml/lib/schema/default.js"(exports2, module2) {
    "use strict";
    module2.exports = require_core().extend({
      implicit: [
        require_timestamp(),
        require_merge()
      ],
      explicit: [
        require_binary(),
        require_omap(),
        require_pairs(),
        require_set()
      ]
    });
  }
});

// scripts/node_modules/js-yaml/lib/loader.js
var require_loader = __commonJS({
  "scripts/node_modules/js-yaml/lib/loader.js"(exports2, module2) {
    "use strict";
    var common = require_common();
    var YAMLException = require_exception();
    var makeSnippet = require_snippet();
    var DEFAULT_SCHEMA = require_default();
    var _hasOwnProperty = Object.prototype.hasOwnProperty;
    var CONTEXT_FLOW_IN = 1;
    var CONTEXT_FLOW_OUT = 2;
    var CONTEXT_BLOCK_IN = 3;
    var CONTEXT_BLOCK_OUT = 4;
    var CHOMPING_CLIP = 1;
    var CHOMPING_STRIP = 2;
    var CHOMPING_KEEP = 3;
    var PATTERN_NON_PRINTABLE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x84\x86-\x9F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]/;
    var PATTERN_NON_ASCII_LINE_BREAKS = /[\x85\u2028\u2029]/;
    var PATTERN_FLOW_INDICATORS = /[,\[\]{}]/;
    var PATTERN_TAG_HANDLE = /^(?:!|!!|![0-9A-Za-z-]+!)$/;
    var PATTERN_TAG_URI = /^(?:!|[^,\[\]{}])(?:%[0-9a-f]{2}|[0-9a-z\-#;/?:@&=+$,_.!~*'()\[\]])*$/i;
    function _class(obj) {
      return Object.prototype.toString.call(obj);
    }
    function isEol(c) {
      return c === 10 || c === 13;
    }
    function isWhiteSpace(c) {
      return c === 9 || c === 32;
    }
    function isWsOrEol(c) {
      return c === 9 || c === 32 || c === 10 || c === 13;
    }
    function isFlowIndicator(c) {
      return c === 44 || c === 91 || c === 93 || c === 123 || c === 125;
    }
    function fromHexCode(c) {
      if (c >= 48 && c <= 57) {
        return c - 48;
      }
      const lc = c | 32;
      if (lc >= 97 && lc <= 102) {
        return lc - 97 + 10;
      }
      return -1;
    }
    function escapedHexLen(c) {
      if (c === 120) {
        return 2;
      }
      if (c === 117) {
        return 4;
      }
      if (c === 85) {
        return 8;
      }
      return 0;
    }
    function fromDecimalCode(c) {
      if (c >= 48 && c <= 57) {
        return c - 48;
      }
      return -1;
    }
    function simpleEscapeSequence(c) {
      switch (c) {
        case 48:
          return "\0";
        case 97:
          return "\x07";
        case 98:
          return "\b";
        case 116:
          return "	";
        case 9:
          return "	";
        case 110:
          return "\n";
        case 118:
          return "\v";
        case 102:
          return "\f";
        case 114:
          return "\r";
        case 101:
          return "\x1B";
        case 32:
          return " ";
        case 34:
          return '"';
        case 47:
          return "/";
        case 92:
          return "\\";
        case 78:
          return "\x85";
        case 95:
          return "\xA0";
        case 76:
          return "\u2028";
        case 80:
          return "\u2029";
        default:
          return "";
      }
    }
    function charFromCodepoint(c) {
      if (c <= 65535) {
        return String.fromCharCode(c);
      }
      return String.fromCharCode(
        (c - 65536 >> 10) + 55296,
        (c - 65536 & 1023) + 56320
      );
    }
    function setProperty(object2, key, value) {
      if (key === "__proto__") {
        Object.defineProperty(object2, key, {
          configurable: true,
          enumerable: true,
          writable: true,
          value
        });
      } else {
        object2[key] = value;
      }
    }
    var simpleEscapeCheck = new Array(256);
    var simpleEscapeMap = new Array(256);
    for (let i = 0; i < 256; i++) {
      simpleEscapeCheck[i] = simpleEscapeSequence(i) ? 1 : 0;
      simpleEscapeMap[i] = simpleEscapeSequence(i);
    }
    function State(input, options) {
      this.input = input;
      this.filename = options["filename"] || null;
      this.schema = options["schema"] || DEFAULT_SCHEMA;
      this.onWarning = options["onWarning"] || null;
      this.legacy = options["legacy"] || false;
      this.json = options["json"] || false;
      this.listener = options["listener"] || null;
      this.maxDepth = typeof options["maxDepth"] === "number" ? options["maxDepth"] : 100;
      this.maxTotalMergeKeys = typeof options["maxTotalMergeKeys"] === "number" ? options["maxTotalMergeKeys"] : 1e4;
      this.implicitTypes = this.schema.compiledImplicit;
      this.typeMap = this.schema.compiledTypeMap;
      this.length = input.length;
      this.position = 0;
      this.line = 0;
      this.lineStart = 0;
      this.lineIndent = 0;
      this.depth = 0;
      this.totalMergeKeys = 0;
      this.firstTabInLine = -1;
      this.documents = [];
      this.anchorMapTransactions = [];
    }
    function generateError(state, message) {
      const mark = {
        name: state.filename,
        buffer: state.input.slice(0, -1),
        // omit trailing \0
        position: state.position,
        line: state.line,
        column: state.position - state.lineStart
      };
      mark.snippet = makeSnippet(mark);
      return new YAMLException(message, mark);
    }
    function throwError(state, message) {
      throw generateError(state, message);
    }
    function throwWarning(state, message) {
      if (state.onWarning) {
        state.onWarning.call(null, generateError(state, message));
      }
    }
    function storeAnchor(state, name, value) {
      const transactions = state.anchorMapTransactions;
      if (transactions.length !== 0) {
        const transaction = transactions[transactions.length - 1];
        if (!_hasOwnProperty.call(transaction, name)) {
          transaction[name] = {
            existed: _hasOwnProperty.call(state.anchorMap, name),
            value: state.anchorMap[name]
          };
        }
      }
      state.anchorMap[name] = value;
    }
    function beginAnchorTransaction(state) {
      state.anchorMapTransactions.push(/* @__PURE__ */ Object.create(null));
    }
    function commitAnchorTransaction(state) {
      const transaction = state.anchorMapTransactions.pop();
      const transactions = state.anchorMapTransactions;
      if (transactions.length === 0) return;
      const parent = transactions[transactions.length - 1];
      const names = Object.keys(transaction);
      for (let index = 0, length = names.length; index < length; index += 1) {
        const name = names[index];
        if (!_hasOwnProperty.call(parent, name)) {
          parent[name] = transaction[name];
        }
      }
    }
    function rollbackAnchorTransaction(state) {
      const transaction = state.anchorMapTransactions.pop();
      const names = Object.keys(transaction);
      for (let index = names.length - 1; index >= 0; index -= 1) {
        const entry = transaction[names[index]];
        if (entry.existed) {
          state.anchorMap[names[index]] = entry.value;
        } else {
          delete state.anchorMap[names[index]];
        }
      }
    }
    function snapshotState(state) {
      return {
        position: state.position,
        line: state.line,
        lineStart: state.lineStart,
        lineIndent: state.lineIndent,
        firstTabInLine: state.firstTabInLine,
        tag: state.tag,
        anchor: state.anchor,
        kind: state.kind,
        result: state.result
      };
    }
    function restoreState(state, snapshot) {
      state.position = snapshot.position;
      state.line = snapshot.line;
      state.lineStart = snapshot.lineStart;
      state.lineIndent = snapshot.lineIndent;
      state.firstTabInLine = snapshot.firstTabInLine;
      state.tag = snapshot.tag;
      state.anchor = snapshot.anchor;
      state.kind = snapshot.kind;
      state.result = snapshot.result;
    }
    var directiveHandlers = {
      YAML: function handleYamlDirective(state, name, args) {
        if (state.version !== null) {
          throwError(state, "duplication of %YAML directive");
        }
        if (args.length !== 1) {
          throwError(state, "YAML directive accepts exactly one argument");
        }
        const match = /^([0-9]+)\.([0-9]+)$/.exec(args[0]);
        if (match === null) {
          throwError(state, "ill-formed argument of the YAML directive");
        }
        const major = parseInt(match[1], 10);
        const minor = parseInt(match[2], 10);
        if (major !== 1) {
          throwError(state, "unacceptable YAML version of the document");
        }
        state.version = args[0];
        state.checkLineBreaks = minor < 2;
        if (minor !== 1 && minor !== 2) {
          throwWarning(state, "unsupported YAML version of the document");
        }
      },
      TAG: function handleTagDirective(state, name, args) {
        let prefix;
        if (args.length !== 2) {
          throwError(state, "TAG directive accepts exactly two arguments");
        }
        const handle = args[0];
        prefix = args[1];
        if (!PATTERN_TAG_HANDLE.test(handle)) {
          throwError(state, "ill-formed tag handle (first argument) of the TAG directive");
        }
        if (_hasOwnProperty.call(state.tagMap, handle)) {
          throwError(state, 'there is a previously declared suffix for "' + handle + '" tag handle');
        }
        if (!PATTERN_TAG_URI.test(prefix)) {
          throwError(state, "ill-formed tag prefix (second argument) of the TAG directive");
        }
        try {
          prefix = decodeURIComponent(prefix);
        } catch (err) {
          throwError(state, "tag prefix is malformed: " + prefix);
        }
        state.tagMap[handle] = prefix;
      }
    };
    function captureSegment(state, start, end, checkJson) {
      if (start < end) {
        const _result = state.input.slice(start, end);
        if (checkJson) {
          for (let _position = 0, _length = _result.length; _position < _length; _position += 1) {
            const _character = _result.charCodeAt(_position);
            if (!(_character === 9 || _character >= 32 && _character <= 1114111)) {
              throwError(state, "expected valid JSON character");
            }
          }
        } else if (PATTERN_NON_PRINTABLE.test(_result)) {
          throwError(state, "the stream contains non-printable characters");
        }
        state.result += _result;
      }
    }
    function chargeMergeWork(state) {
      state.totalMergeKeys++;
      if (state.maxTotalMergeKeys !== -1 && state.totalMergeKeys > state.maxTotalMergeKeys) {
        throwError(state, "merge keys exceeded maxTotalMergeKeys (" + state.maxTotalMergeKeys + ")");
      }
    }
    function mergeMappings(state, destination, source, overridableKeys) {
      if (!common.isObject(source)) {
        throwError(state, "cannot merge mappings; the provided source object is unacceptable");
      }
      chargeMergeWork(state);
      const sourceKeys = Object.keys(source);
      for (let index = 0, quantity = sourceKeys.length; index < quantity; index += 1) {
        const key = sourceKeys[index];
        chargeMergeWork(state);
        if (!_hasOwnProperty.call(destination, key)) {
          setProperty(destination, key, source[key]);
          overridableKeys[key] = true;
        }
      }
    }
    function storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, valueNode, startLine, startLineStart, startPos) {
      if (Array.isArray(keyNode)) {
        keyNode = Array.prototype.slice.call(keyNode);
        for (let index = 0, quantity = keyNode.length; index < quantity; index += 1) {
          if (Array.isArray(keyNode[index])) {
            throwError(state, "nested arrays are not supported inside keys");
          }
          if (typeof keyNode === "object" && _class(keyNode[index]) === "[object Object]") {
            keyNode[index] = "[object Object]";
          }
        }
      }
      if (typeof keyNode === "object" && _class(keyNode) === "[object Object]") {
        keyNode = "[object Object]";
      }
      keyNode = String(keyNode);
      if (_result === null) {
        _result = {};
      }
      if (keyTag === "tag:yaml.org,2002:merge") {
        if (Array.isArray(valueNode)) {
          if (valueNode.length > 100) {
            throwError(state, "abnormal merge sequence size");
          }
          for (let index = 0, quantity = valueNode.length; index < quantity; index += 1) {
            mergeMappings(state, _result, valueNode[index], overridableKeys);
          }
        } else {
          mergeMappings(state, _result, valueNode, overridableKeys);
        }
      } else {
        if (!state.json && !_hasOwnProperty.call(overridableKeys, keyNode) && _hasOwnProperty.call(_result, keyNode)) {
          state.line = startLine || state.line;
          state.lineStart = startLineStart || state.lineStart;
          state.position = startPos || state.position;
          throwError(state, "duplicated mapping key");
        }
        setProperty(_result, keyNode, valueNode);
        delete overridableKeys[keyNode];
      }
      return _result;
    }
    function readLineBreak(state) {
      const ch = state.input.charCodeAt(state.position);
      if (ch === 10) {
        state.position++;
      } else if (ch === 13) {
        state.position++;
        if (state.input.charCodeAt(state.position) === 10) {
          state.position++;
        }
      } else {
        throwError(state, "a line break is expected");
      }
      state.line += 1;
      state.lineStart = state.position;
      state.firstTabInLine = -1;
    }
    function skipSeparationSpace(state, allowComments, checkIndent) {
      let lineBreaks = 0;
      let ch = state.input.charCodeAt(state.position);
      while (ch !== 0) {
        while (isWhiteSpace(ch)) {
          if (ch === 9 && state.firstTabInLine === -1) {
            state.firstTabInLine = state.position;
          }
          ch = state.input.charCodeAt(++state.position);
        }
        if (allowComments && ch === 35) {
          do {
            ch = state.input.charCodeAt(++state.position);
          } while (ch !== 10 && ch !== 13 && ch !== 0);
        }
        if (isEol(ch)) {
          readLineBreak(state);
          ch = state.input.charCodeAt(state.position);
          lineBreaks++;
          state.lineIndent = 0;
          while (ch === 32) {
            state.lineIndent++;
            ch = state.input.charCodeAt(++state.position);
          }
        } else {
          break;
        }
      }
      if (checkIndent !== -1 && lineBreaks !== 0 && state.lineIndent < checkIndent) {
        throwWarning(state, "deficient indentation");
      }
      return lineBreaks;
    }
    function testDocumentSeparator(state) {
      let _position = state.position;
      let ch = state.input.charCodeAt(_position);
      if ((ch === 45 || ch === 46) && ch === state.input.charCodeAt(_position + 1) && ch === state.input.charCodeAt(_position + 2)) {
        _position += 3;
        ch = state.input.charCodeAt(_position);
        if (ch === 0 || isWsOrEol(ch)) {
          return true;
        }
      }
      return false;
    }
    function writeFoldedLines(state, count) {
      if (count === 1) {
        state.result += " ";
      } else if (count > 1) {
        state.result += common.repeat("\n", count - 1);
      }
    }
    function readPlainScalar(state, nodeIndent, withinFlowCollection) {
      let captureStart;
      let captureEnd;
      let hasPendingContent;
      let _line;
      let _lineStart;
      let _lineIndent;
      const _kind = state.kind;
      const _result = state.result;
      let ch = state.input.charCodeAt(state.position);
      if (isWsOrEol(ch) || isFlowIndicator(ch) || ch === 35 || ch === 38 || ch === 42 || ch === 33 || ch === 124 || ch === 62 || ch === 39 || ch === 34 || ch === 37 || ch === 64 || ch === 96) {
        return false;
      }
      if (ch === 63 || ch === 45) {
        const following = state.input.charCodeAt(state.position + 1);
        if (isWsOrEol(following) || withinFlowCollection && isFlowIndicator(following)) {
          return false;
        }
      }
      state.kind = "scalar";
      state.result = "";
      captureStart = captureEnd = state.position;
      hasPendingContent = false;
      while (ch !== 0) {
        if (ch === 58) {
          const following = state.input.charCodeAt(state.position + 1);
          if (isWsOrEol(following) || withinFlowCollection && isFlowIndicator(following)) {
            break;
          }
        } else if (ch === 35) {
          const preceding = state.input.charCodeAt(state.position - 1);
          if (isWsOrEol(preceding)) {
            break;
          }
        } else if (state.position === state.lineStart && testDocumentSeparator(state) || withinFlowCollection && isFlowIndicator(ch)) {
          break;
        } else if (isEol(ch)) {
          _line = state.line;
          _lineStart = state.lineStart;
          _lineIndent = state.lineIndent;
          skipSeparationSpace(state, false, -1);
          if (state.lineIndent >= nodeIndent) {
            hasPendingContent = true;
            ch = state.input.charCodeAt(state.position);
            continue;
          } else {
            state.position = captureEnd;
            state.line = _line;
            state.lineStart = _lineStart;
            state.lineIndent = _lineIndent;
            break;
          }
        }
        if (hasPendingContent) {
          captureSegment(state, captureStart, captureEnd, false);
          writeFoldedLines(state, state.line - _line);
          captureStart = captureEnd = state.position;
          hasPendingContent = false;
        }
        if (!isWhiteSpace(ch)) {
          captureEnd = state.position + 1;
        }
        ch = state.input.charCodeAt(++state.position);
      }
      captureSegment(state, captureStart, captureEnd, false);
      if (state.result) {
        return true;
      }
      state.kind = _kind;
      state.result = _result;
      return false;
    }
    function readSingleQuotedScalar(state, nodeIndent) {
      let captureStart;
      let captureEnd;
      let ch = state.input.charCodeAt(state.position);
      if (ch !== 39) {
        return false;
      }
      state.kind = "scalar";
      state.result = "";
      state.position++;
      captureStart = captureEnd = state.position;
      while ((ch = state.input.charCodeAt(state.position)) !== 0) {
        if (ch === 39) {
          captureSegment(state, captureStart, state.position, true);
          ch = state.input.charCodeAt(++state.position);
          if (ch === 39) {
            captureStart = state.position;
            state.position++;
            captureEnd = state.position;
          } else {
            return true;
          }
        } else if (isEol(ch)) {
          captureSegment(state, captureStart, captureEnd, true);
          writeFoldedLines(state, skipSeparationSpace(state, false, nodeIndent));
          captureStart = captureEnd = state.position;
        } else if (state.position === state.lineStart && testDocumentSeparator(state)) {
          throwError(state, "unexpected end of the document within a single quoted scalar");
        } else {
          state.position++;
          if (!isWhiteSpace(ch)) {
            captureEnd = state.position;
          }
        }
      }
      throwError(state, "unexpected end of the stream within a single quoted scalar");
    }
    function readDoubleQuotedScalar(state, nodeIndent) {
      let captureStart;
      let captureEnd;
      let tmp;
      let ch = state.input.charCodeAt(state.position);
      if (ch !== 34) {
        return false;
      }
      state.kind = "scalar";
      state.result = "";
      state.position++;
      captureStart = captureEnd = state.position;
      while ((ch = state.input.charCodeAt(state.position)) !== 0) {
        if (ch === 34) {
          captureSegment(state, captureStart, state.position, true);
          state.position++;
          return true;
        } else if (ch === 92) {
          captureSegment(state, captureStart, state.position, true);
          ch = state.input.charCodeAt(++state.position);
          if (isEol(ch)) {
            skipSeparationSpace(state, false, nodeIndent);
          } else if (ch < 256 && simpleEscapeCheck[ch]) {
            state.result += simpleEscapeMap[ch];
            state.position++;
          } else if ((tmp = escapedHexLen(ch)) > 0) {
            let hexLength = tmp;
            let hexResult = 0;
            for (; hexLength > 0; hexLength--) {
              ch = state.input.charCodeAt(++state.position);
              if ((tmp = fromHexCode(ch)) >= 0) {
                hexResult = (hexResult << 4) + tmp;
              } else {
                throwError(state, "expected hexadecimal character");
              }
            }
            state.result += charFromCodepoint(hexResult);
            state.position++;
          } else {
            throwError(state, "unknown escape sequence");
          }
          captureStart = captureEnd = state.position;
        } else if (isEol(ch)) {
          captureSegment(state, captureStart, captureEnd, true);
          writeFoldedLines(state, skipSeparationSpace(state, false, nodeIndent));
          captureStart = captureEnd = state.position;
        } else if (state.position === state.lineStart && testDocumentSeparator(state)) {
          throwError(state, "unexpected end of the document within a double quoted scalar");
        } else {
          state.position++;
          if (!isWhiteSpace(ch)) {
            captureEnd = state.position;
          }
        }
      }
      throwError(state, "unexpected end of the stream within a double quoted scalar");
    }
    function readFlowCollection(state, nodeIndent) {
      let readNext = true;
      let _line;
      let _lineStart;
      let _pos;
      const _tag = state.tag;
      let _result;
      const _anchor = state.anchor;
      let terminator;
      let isPair;
      let isExplicitPair;
      let isMapping;
      const overridableKeys = /* @__PURE__ */ Object.create(null);
      let keyNode;
      let keyTag;
      let valueNode;
      let ch = state.input.charCodeAt(state.position);
      if (ch === 91) {
        terminator = 93;
        isMapping = false;
        _result = [];
      } else if (ch === 123) {
        terminator = 125;
        isMapping = true;
        _result = {};
      } else {
        return false;
      }
      if (state.anchor !== null) {
        storeAnchor(state, state.anchor, _result);
      }
      ch = state.input.charCodeAt(++state.position);
      while (ch !== 0) {
        skipSeparationSpace(state, true, nodeIndent);
        ch = state.input.charCodeAt(state.position);
        if (ch === terminator) {
          state.position++;
          state.tag = _tag;
          state.anchor = _anchor;
          state.kind = isMapping ? "mapping" : "sequence";
          state.result = _result;
          return true;
        } else if (!readNext) {
          throwError(state, "missed comma between flow collection entries");
        } else if (ch === 44) {
          throwError(state, "expected the node content, but found ','");
        }
        keyTag = keyNode = valueNode = null;
        isPair = isExplicitPair = false;
        if (ch === 63) {
          const following = state.input.charCodeAt(state.position + 1);
          if (isWsOrEol(following)) {
            isPair = isExplicitPair = true;
            state.position++;
            skipSeparationSpace(state, true, nodeIndent);
          }
        }
        _line = state.line;
        _lineStart = state.lineStart;
        _pos = state.position;
        composeNode(state, nodeIndent, CONTEXT_FLOW_IN, false, true);
        keyTag = state.tag;
        keyNode = state.result;
        skipSeparationSpace(state, true, nodeIndent);
        ch = state.input.charCodeAt(state.position);
        if ((isExplicitPair || state.line === _line) && ch === 58) {
          isPair = true;
          ch = state.input.charCodeAt(++state.position);
          skipSeparationSpace(state, true, nodeIndent);
          composeNode(state, nodeIndent, CONTEXT_FLOW_IN, false, true);
          valueNode = state.result;
        }
        if (isMapping) {
          storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, valueNode, _line, _lineStart, _pos);
        } else if (isPair) {
          _result.push(storeMappingPair(state, null, overridableKeys, keyTag, keyNode, valueNode, _line, _lineStart, _pos));
        } else {
          _result.push(keyNode);
        }
        skipSeparationSpace(state, true, nodeIndent);
        ch = state.input.charCodeAt(state.position);
        if (ch === 44) {
          readNext = true;
          ch = state.input.charCodeAt(++state.position);
        } else {
          readNext = false;
        }
      }
      throwError(state, "unexpected end of the stream within a flow collection");
    }
    function readBlockScalar(state, nodeIndent) {
      let folding;
      let chomping = CHOMPING_CLIP;
      let didReadContent = false;
      let detectedIndent = false;
      let textIndent = nodeIndent;
      let emptyLines = 0;
      let atMoreIndented = false;
      let tmp;
      let ch = state.input.charCodeAt(state.position);
      if (ch === 124) {
        folding = false;
      } else if (ch === 62) {
        folding = true;
      } else {
        return false;
      }
      state.kind = "scalar";
      state.result = "";
      while (ch !== 0) {
        ch = state.input.charCodeAt(++state.position);
        if (ch === 43 || ch === 45) {
          if (CHOMPING_CLIP === chomping) {
            chomping = ch === 43 ? CHOMPING_KEEP : CHOMPING_STRIP;
          } else {
            throwError(state, "repeat of a chomping mode identifier");
          }
        } else if ((tmp = fromDecimalCode(ch)) >= 0) {
          if (tmp === 0) {
            throwError(state, "bad explicit indentation width of a block scalar; it cannot be less than one");
          } else if (!detectedIndent) {
            textIndent = nodeIndent + tmp - 1;
            detectedIndent = true;
          } else {
            throwError(state, "repeat of an indentation width identifier");
          }
        } else {
          break;
        }
      }
      if (isWhiteSpace(ch)) {
        do {
          ch = state.input.charCodeAt(++state.position);
        } while (isWhiteSpace(ch));
        if (ch === 35) {
          do {
            ch = state.input.charCodeAt(++state.position);
          } while (!isEol(ch) && ch !== 0);
        }
      }
      while (ch !== 0) {
        readLineBreak(state);
        state.lineIndent = 0;
        ch = state.input.charCodeAt(state.position);
        while ((!detectedIndent || state.lineIndent < textIndent) && ch === 32) {
          state.lineIndent++;
          ch = state.input.charCodeAt(++state.position);
        }
        if (!detectedIndent && state.lineIndent > textIndent) {
          textIndent = state.lineIndent;
        }
        if (isEol(ch)) {
          emptyLines++;
          continue;
        }
        if (!detectedIndent && textIndent === 0) {
          throwError(state, "missing indentation for block scalar");
        }
        if (state.lineIndent < textIndent) {
          if (chomping === CHOMPING_KEEP) {
            state.result += common.repeat("\n", didReadContent ? 1 + emptyLines : emptyLines);
          } else if (chomping === CHOMPING_CLIP) {
            if (didReadContent) {
              state.result += "\n";
            }
          }
          break;
        }
        if (folding) {
          if (isWhiteSpace(ch)) {
            atMoreIndented = true;
            state.result += common.repeat("\n", didReadContent ? 1 + emptyLines : emptyLines);
          } else if (atMoreIndented) {
            atMoreIndented = false;
            state.result += common.repeat("\n", emptyLines + 1);
          } else if (emptyLines === 0) {
            if (didReadContent) {
              state.result += " ";
            }
          } else {
            state.result += common.repeat("\n", emptyLines);
          }
        } else {
          state.result += common.repeat("\n", didReadContent ? 1 + emptyLines : emptyLines);
        }
        didReadContent = true;
        detectedIndent = true;
        emptyLines = 0;
        const captureStart = state.position;
        while (!isEol(ch) && ch !== 0) {
          ch = state.input.charCodeAt(++state.position);
        }
        captureSegment(state, captureStart, state.position, false);
      }
      return true;
    }
    function readBlockSequence(state, nodeIndent) {
      const _tag = state.tag;
      const _anchor = state.anchor;
      const _result = [];
      let detected = false;
      if (state.firstTabInLine !== -1) return false;
      if (state.anchor !== null) {
        storeAnchor(state, state.anchor, _result);
      }
      let ch = state.input.charCodeAt(state.position);
      while (ch !== 0) {
        if (state.firstTabInLine !== -1) {
          state.position = state.firstTabInLine;
          throwError(state, "tab characters must not be used in indentation");
        }
        if (ch !== 45) {
          break;
        }
        const following = state.input.charCodeAt(state.position + 1);
        if (!isWsOrEol(following)) {
          break;
        }
        detected = true;
        state.position++;
        if (skipSeparationSpace(state, true, -1)) {
          if (state.lineIndent <= nodeIndent) {
            _result.push(null);
            ch = state.input.charCodeAt(state.position);
            continue;
          }
        }
        const _line = state.line;
        composeNode(state, nodeIndent, CONTEXT_BLOCK_IN, false, true);
        _result.push(state.result);
        skipSeparationSpace(state, true, -1);
        ch = state.input.charCodeAt(state.position);
        if ((state.line === _line || state.lineIndent > nodeIndent) && ch !== 0) {
          throwError(state, "bad indentation of a sequence entry");
        } else if (state.lineIndent < nodeIndent) {
          break;
        }
      }
      if (detected) {
        state.tag = _tag;
        state.anchor = _anchor;
        state.kind = "sequence";
        state.result = _result;
        return true;
      }
      return false;
    }
    function readBlockMapping(state, nodeIndent, flowIndent) {
      let allowCompact;
      let _keyLine;
      let _keyLineStart;
      let _keyPos;
      const _tag = state.tag;
      const _anchor = state.anchor;
      const _result = {};
      const overridableKeys = /* @__PURE__ */ Object.create(null);
      let keyTag = null;
      let keyNode = null;
      let valueNode = null;
      let atExplicitKey = false;
      let detected = false;
      if (state.firstTabInLine !== -1) return false;
      if (state.anchor !== null) {
        storeAnchor(state, state.anchor, _result);
      }
      let ch = state.input.charCodeAt(state.position);
      while (ch !== 0) {
        if (!atExplicitKey && state.firstTabInLine !== -1) {
          state.position = state.firstTabInLine;
          throwError(state, "tab characters must not be used in indentation");
        }
        const following = state.input.charCodeAt(state.position + 1);
        const _line = state.line;
        if ((ch === 63 || ch === 58) && isWsOrEol(following)) {
          if (ch === 63) {
            if (atExplicitKey) {
              storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, null, _keyLine, _keyLineStart, _keyPos);
              keyTag = keyNode = valueNode = null;
            }
            detected = true;
            atExplicitKey = true;
            allowCompact = true;
          } else if (atExplicitKey) {
            atExplicitKey = false;
            allowCompact = true;
          } else {
            throwError(state, "incomplete explicit mapping pair; a key node is missed; or followed by a non-tabulated empty line");
          }
          state.position += 1;
          ch = following;
        } else {
          _keyLine = state.line;
          _keyLineStart = state.lineStart;
          _keyPos = state.position;
          if (!composeNode(state, flowIndent, CONTEXT_FLOW_OUT, false, true)) {
            break;
          }
          if (state.line === _line) {
            ch = state.input.charCodeAt(state.position);
            while (isWhiteSpace(ch)) {
              ch = state.input.charCodeAt(++state.position);
            }
            if (ch === 58) {
              ch = state.input.charCodeAt(++state.position);
              if (!isWsOrEol(ch)) {
                throwError(state, "a whitespace character is expected after the key-value separator within a block mapping");
              }
              if (atExplicitKey) {
                storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, null, _keyLine, _keyLineStart, _keyPos);
                keyTag = keyNode = valueNode = null;
              }
              detected = true;
              atExplicitKey = false;
              allowCompact = false;
              keyTag = state.tag;
              keyNode = state.result;
            } else if (detected) {
              throwError(state, "can not read an implicit mapping pair; a colon is missed");
            } else {
              state.tag = _tag;
              state.anchor = _anchor;
              return true;
            }
          } else if (detected) {
            throwError(state, "can not read a block mapping entry; a multiline key may not be an implicit key");
          } else {
            state.tag = _tag;
            state.anchor = _anchor;
            return true;
          }
        }
        if (state.line === _line || state.lineIndent > nodeIndent) {
          if (atExplicitKey) {
            _keyLine = state.line;
            _keyLineStart = state.lineStart;
            _keyPos = state.position;
          }
          if (composeNode(state, nodeIndent, CONTEXT_BLOCK_OUT, true, allowCompact)) {
            if (atExplicitKey) {
              keyNode = state.result;
            } else {
              valueNode = state.result;
            }
          }
          if (!atExplicitKey) {
            storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, valueNode, _keyLine, _keyLineStart, _keyPos);
            keyTag = keyNode = valueNode = null;
          }
          skipSeparationSpace(state, true, -1);
          ch = state.input.charCodeAt(state.position);
        }
        if ((state.line === _line || state.lineIndent > nodeIndent) && ch !== 0) {
          throwError(state, "bad indentation of a mapping entry");
        } else if (state.lineIndent < nodeIndent) {
          break;
        }
      }
      if (atExplicitKey) {
        storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, null, _keyLine, _keyLineStart, _keyPos);
      }
      if (detected) {
        state.tag = _tag;
        state.anchor = _anchor;
        state.kind = "mapping";
        state.result = _result;
      }
      return detected;
    }
    function readTagProperty(state) {
      let isVerbatim = false;
      let isNamed = false;
      let tagHandle;
      let tagName;
      let ch = state.input.charCodeAt(state.position);
      if (ch !== 33) return false;
      if (state.tag !== null) {
        throwError(state, "duplication of a tag property");
      }
      ch = state.input.charCodeAt(++state.position);
      if (ch === 60) {
        isVerbatim = true;
        ch = state.input.charCodeAt(++state.position);
      } else if (ch === 33) {
        isNamed = true;
        tagHandle = "!!";
        ch = state.input.charCodeAt(++state.position);
      } else {
        tagHandle = "!";
      }
      let _position = state.position;
      if (isVerbatim) {
        do {
          ch = state.input.charCodeAt(++state.position);
        } while (ch !== 0 && ch !== 62);
        if (state.position < state.length) {
          tagName = state.input.slice(_position, state.position);
          ch = state.input.charCodeAt(++state.position);
        } else {
          throwError(state, "unexpected end of the stream within a verbatim tag");
        }
      } else {
        while (ch !== 0 && !isWsOrEol(ch)) {
          if (ch === 33) {
            if (!isNamed) {
              tagHandle = state.input.slice(_position - 1, state.position + 1);
              if (!PATTERN_TAG_HANDLE.test(tagHandle)) {
                throwError(state, "named tag handle cannot contain such characters");
              }
              isNamed = true;
              _position = state.position + 1;
            } else {
              throwError(state, "tag suffix cannot contain exclamation marks");
            }
          }
          ch = state.input.charCodeAt(++state.position);
        }
        tagName = state.input.slice(_position, state.position);
        if (PATTERN_FLOW_INDICATORS.test(tagName)) {
          throwError(state, "tag suffix cannot contain flow indicator characters");
        }
      }
      if (tagName && !PATTERN_TAG_URI.test(tagName)) {
        throwError(state, "tag name cannot contain such characters: " + tagName);
      }
      try {
        tagName = decodeURIComponent(tagName);
      } catch (err) {
        throwError(state, "tag name is malformed: " + tagName);
      }
      if (isVerbatim) {
        state.tag = tagName;
      } else if (_hasOwnProperty.call(state.tagMap, tagHandle)) {
        state.tag = state.tagMap[tagHandle] + tagName;
      } else if (tagHandle === "!") {
        state.tag = "!" + tagName;
      } else if (tagHandle === "!!") {
        state.tag = "tag:yaml.org,2002:" + tagName;
      } else {
        throwError(state, 'undeclared tag handle "' + tagHandle + '"');
      }
      return true;
    }
    function readAnchorProperty(state) {
      let ch = state.input.charCodeAt(state.position);
      if (ch !== 38) return false;
      if (state.anchor !== null) {
        throwError(state, "duplication of an anchor property");
      }
      ch = state.input.charCodeAt(++state.position);
      const _position = state.position;
      while (ch !== 0 && !isWsOrEol(ch) && !isFlowIndicator(ch)) {
        ch = state.input.charCodeAt(++state.position);
      }
      if (state.position === _position) {
        throwError(state, "name of an anchor node must contain at least one character");
      }
      state.anchor = state.input.slice(_position, state.position);
      return true;
    }
    function readAlias(state) {
      let ch = state.input.charCodeAt(state.position);
      if (ch !== 42) return false;
      ch = state.input.charCodeAt(++state.position);
      const _position = state.position;
      while (ch !== 0 && !isWsOrEol(ch) && !isFlowIndicator(ch)) {
        ch = state.input.charCodeAt(++state.position);
      }
      if (state.position === _position) {
        throwError(state, "name of an alias node must contain at least one character");
      }
      const alias = state.input.slice(_position, state.position);
      if (!_hasOwnProperty.call(state.anchorMap, alias)) {
        throwError(state, 'unidentified alias "' + alias + '"');
      }
      state.result = state.anchorMap[alias];
      skipSeparationSpace(state, true, -1);
      return true;
    }
    function tryReadBlockMappingFromProperty(state, propertyStart, nodeIndent, flowIndent) {
      const fallbackState = snapshotState(state);
      beginAnchorTransaction(state);
      restoreState(state, propertyStart);
      state.tag = null;
      state.anchor = null;
      state.kind = null;
      state.result = null;
      if (readBlockMapping(state, nodeIndent, flowIndent) && state.kind === "mapping") {
        commitAnchorTransaction(state);
        return true;
      }
      rollbackAnchorTransaction(state);
      restoreState(state, fallbackState);
      return false;
    }
    function composeNode(state, parentIndent, nodeContext, allowToSeek, allowCompact) {
      let allowBlockScalars;
      let allowBlockCollections;
      let indentStatus = 1;
      let atNewLine = false;
      let hasContent = false;
      let propertyStart = null;
      let type;
      let flowIndent;
      let blockIndent;
      if (state.depth >= state.maxDepth) {
        throwError(state, "nesting exceeded maxDepth (" + state.maxDepth + ")");
      }
      state.depth += 1;
      if (state.listener !== null) {
        state.listener("open", state);
      }
      state.tag = null;
      state.anchor = null;
      state.kind = null;
      state.result = null;
      const allowBlockStyles = allowBlockScalars = allowBlockCollections = CONTEXT_BLOCK_OUT === nodeContext || CONTEXT_BLOCK_IN === nodeContext;
      if (allowToSeek) {
        if (skipSeparationSpace(state, true, -1)) {
          atNewLine = true;
          if (state.lineIndent > parentIndent) {
            indentStatus = 1;
          } else if (state.lineIndent === parentIndent) {
            indentStatus = 0;
          } else if (state.lineIndent < parentIndent) {
            indentStatus = -1;
          }
        }
      }
      if (indentStatus === 1) {
        while (true) {
          const ch = state.input.charCodeAt(state.position);
          const propertyState = snapshotState(state);
          if (atNewLine && (ch === 33 && state.tag !== null || ch === 38 && state.anchor !== null)) {
            break;
          }
          if (!readTagProperty(state) && !readAnchorProperty(state)) {
            break;
          }
          if (propertyStart === null) {
            propertyStart = propertyState;
          }
          if (skipSeparationSpace(state, true, -1)) {
            atNewLine = true;
            allowBlockCollections = allowBlockStyles;
            if (state.lineIndent > parentIndent) {
              indentStatus = 1;
            } else if (state.lineIndent === parentIndent) {
              indentStatus = 0;
            } else if (state.lineIndent < parentIndent) {
              indentStatus = -1;
            }
          } else {
            allowBlockCollections = false;
          }
        }
      }
      if (allowBlockCollections) {
        allowBlockCollections = atNewLine || allowCompact;
      }
      if (indentStatus === 1 || CONTEXT_BLOCK_OUT === nodeContext) {
        if (CONTEXT_FLOW_IN === nodeContext || CONTEXT_FLOW_OUT === nodeContext) {
          flowIndent = parentIndent;
        } else {
          flowIndent = parentIndent + 1;
        }
        blockIndent = state.position - state.lineStart;
        if (indentStatus === 1) {
          if (allowBlockCollections && (readBlockSequence(state, blockIndent) || readBlockMapping(state, blockIndent, flowIndent)) || readFlowCollection(state, flowIndent)) {
            hasContent = true;
          } else {
            const ch = state.input.charCodeAt(state.position);
            if (propertyStart !== null && allowBlockStyles && !allowBlockCollections && ch !== 124 && ch !== 62 && tryReadBlockMappingFromProperty(
              state,
              propertyStart,
              propertyStart.position - propertyStart.lineStart,
              flowIndent
            )) {
              hasContent = true;
            } else if (allowBlockScalars && readBlockScalar(state, flowIndent) || readSingleQuotedScalar(state, flowIndent) || readDoubleQuotedScalar(state, flowIndent)) {
              hasContent = true;
            } else if (readAlias(state)) {
              hasContent = true;
              if (state.tag !== null || state.anchor !== null) {
                throwError(state, "alias node should not have any properties");
              }
            } else if (readPlainScalar(state, flowIndent, CONTEXT_FLOW_IN === nodeContext)) {
              hasContent = true;
              if (state.tag === null) {
                state.tag = "?";
              }
            }
            if (state.anchor !== null) {
              storeAnchor(state, state.anchor, state.result);
            }
          }
        } else if (indentStatus === 0) {
          hasContent = allowBlockCollections && readBlockSequence(state, blockIndent);
        }
      }
      if (state.tag === null) {
        if (state.anchor !== null) {
          storeAnchor(state, state.anchor, state.result);
        }
      } else if (state.tag === "?") {
        if (state.result !== null && state.kind !== "scalar") {
          throwError(state, 'unacceptable node kind for !<?> tag; it should be "scalar", not "' + state.kind + '"');
        }
        for (let typeIndex = 0, typeQuantity = state.implicitTypes.length; typeIndex < typeQuantity; typeIndex += 1) {
          type = state.implicitTypes[typeIndex];
          if (type.resolve(state.result)) {
            state.result = type.construct(state.result);
            state.tag = type.tag;
            if (state.anchor !== null) {
              storeAnchor(state, state.anchor, state.result);
            }
            break;
          }
        }
      } else if (state.tag !== "!") {
        if (_hasOwnProperty.call(state.typeMap[state.kind || "fallback"], state.tag)) {
          type = state.typeMap[state.kind || "fallback"][state.tag];
        } else {
          type = null;
          const typeList = state.typeMap.multi[state.kind || "fallback"];
          for (let typeIndex = 0, typeQuantity = typeList.length; typeIndex < typeQuantity; typeIndex += 1) {
            if (state.tag.slice(0, typeList[typeIndex].tag.length) === typeList[typeIndex].tag) {
              type = typeList[typeIndex];
              break;
            }
          }
        }
        if (!type) {
          throwError(state, "unknown tag !<" + state.tag + ">");
        }
        if (state.result !== null && type.kind !== state.kind) {
          throwError(state, "unacceptable node kind for !<" + state.tag + '> tag; it should be "' + type.kind + '", not "' + state.kind + '"');
        }
        if (!type.resolve(state.result, state.tag)) {
          throwError(state, "cannot resolve a node with !<" + state.tag + "> explicit tag");
        } else {
          state.result = type.construct(state.result, state.tag);
          if (state.anchor !== null) {
            storeAnchor(state, state.anchor, state.result);
          }
        }
      }
      if (state.listener !== null) {
        state.listener("close", state);
      }
      state.depth -= 1;
      return state.tag !== null || state.anchor !== null || hasContent;
    }
    function readDocument(state) {
      const documentStart = state.position;
      let hasDirectives = false;
      let ch;
      state.version = null;
      state.checkLineBreaks = state.legacy;
      state.tagMap = /* @__PURE__ */ Object.create(null);
      state.anchorMap = /* @__PURE__ */ Object.create(null);
      while ((ch = state.input.charCodeAt(state.position)) !== 0) {
        skipSeparationSpace(state, true, -1);
        ch = state.input.charCodeAt(state.position);
        if (state.lineIndent > 0 || ch !== 37) {
          break;
        }
        hasDirectives = true;
        ch = state.input.charCodeAt(++state.position);
        let _position = state.position;
        while (ch !== 0 && !isWsOrEol(ch)) {
          ch = state.input.charCodeAt(++state.position);
        }
        const directiveName = state.input.slice(_position, state.position);
        const directiveArgs = [];
        if (directiveName.length < 1) {
          throwError(state, "directive name must not be less than one character in length");
        }
        while (ch !== 0) {
          while (isWhiteSpace(ch)) {
            ch = state.input.charCodeAt(++state.position);
          }
          if (ch === 35) {
            do {
              ch = state.input.charCodeAt(++state.position);
            } while (ch !== 0 && !isEol(ch));
            break;
          }
          if (isEol(ch)) break;
          _position = state.position;
          while (ch !== 0 && !isWsOrEol(ch)) {
            ch = state.input.charCodeAt(++state.position);
          }
          directiveArgs.push(state.input.slice(_position, state.position));
        }
        if (ch !== 0) readLineBreak(state);
        if (_hasOwnProperty.call(directiveHandlers, directiveName)) {
          directiveHandlers[directiveName](state, directiveName, directiveArgs);
        } else {
          throwWarning(state, 'unknown document directive "' + directiveName + '"');
        }
      }
      skipSeparationSpace(state, true, -1);
      if (state.lineIndent === 0 && state.input.charCodeAt(state.position) === 45 && state.input.charCodeAt(state.position + 1) === 45 && state.input.charCodeAt(state.position + 2) === 45) {
        state.position += 3;
        skipSeparationSpace(state, true, -1);
      } else if (hasDirectives) {
        throwError(state, "directives end mark is expected");
      }
      composeNode(state, state.lineIndent - 1, CONTEXT_BLOCK_OUT, false, true);
      skipSeparationSpace(state, true, -1);
      if (state.checkLineBreaks && PATTERN_NON_ASCII_LINE_BREAKS.test(state.input.slice(documentStart, state.position))) {
        throwWarning(state, "non-ASCII line breaks are interpreted as content");
      }
      state.documents.push(state.result);
      if (state.position === state.lineStart && testDocumentSeparator(state)) {
        if (state.input.charCodeAt(state.position) === 46) {
          state.position += 3;
          skipSeparationSpace(state, true, -1);
        }
        return;
      }
      if (state.position < state.length - 1) {
        throwError(state, "end of the stream or a document separator is expected");
      }
    }
    function loadDocuments(input, options) {
      input = String(input);
      options = options || {};
      if (input.length !== 0) {
        if (input.charCodeAt(input.length - 1) !== 10 && input.charCodeAt(input.length - 1) !== 13) {
          input += "\n";
        }
        if (input.charCodeAt(0) === 65279) {
          input = input.slice(1);
        }
      }
      const state = new State(input, options);
      const nullpos = input.indexOf("\0");
      if (nullpos !== -1) {
        state.position = nullpos;
        throwError(state, "null byte is not allowed in input");
      }
      state.input += "\0";
      while (state.input.charCodeAt(state.position) === 32) {
        state.lineIndent += 1;
        state.position += 1;
      }
      while (state.position < state.length - 1) {
        readDocument(state);
      }
      return state.documents;
    }
    function loadAll(input, iterator, options) {
      if (iterator !== null && typeof iterator === "object" && typeof options === "undefined") {
        options = iterator;
        iterator = null;
      }
      const documents = loadDocuments(input, options);
      if (typeof iterator !== "function") {
        return documents;
      }
      for (let index = 0, length = documents.length; index < length; index += 1) {
        iterator(documents[index]);
      }
    }
    function load(input, options) {
      const documents = loadDocuments(input, options);
      if (documents.length === 0) {
        return void 0;
      } else if (documents.length === 1) {
        return documents[0];
      }
      throw new YAMLException("expected a single document in the stream, but found more");
    }
    module2.exports.loadAll = loadAll;
    module2.exports.load = load;
  }
});

// scripts/node_modules/js-yaml/lib/dumper.js
var require_dumper = __commonJS({
  "scripts/node_modules/js-yaml/lib/dumper.js"(exports2, module2) {
    "use strict";
    var common = require_common();
    var YAMLException = require_exception();
    var DEFAULT_SCHEMA = require_default();
    var _toString = Object.prototype.toString;
    var _hasOwnProperty = Object.prototype.hasOwnProperty;
    var CHAR_BOM = 65279;
    var CHAR_TAB = 9;
    var CHAR_LINE_FEED = 10;
    var CHAR_CARRIAGE_RETURN = 13;
    var CHAR_SPACE = 32;
    var CHAR_EXCLAMATION = 33;
    var CHAR_DOUBLE_QUOTE = 34;
    var CHAR_SHARP = 35;
    var CHAR_PERCENT = 37;
    var CHAR_AMPERSAND = 38;
    var CHAR_SINGLE_QUOTE = 39;
    var CHAR_ASTERISK = 42;
    var CHAR_COMMA = 44;
    var CHAR_MINUS = 45;
    var CHAR_COLON = 58;
    var CHAR_EQUALS = 61;
    var CHAR_GREATER_THAN = 62;
    var CHAR_QUESTION = 63;
    var CHAR_COMMERCIAL_AT = 64;
    var CHAR_LEFT_SQUARE_BRACKET = 91;
    var CHAR_RIGHT_SQUARE_BRACKET = 93;
    var CHAR_GRAVE_ACCENT = 96;
    var CHAR_LEFT_CURLY_BRACKET = 123;
    var CHAR_VERTICAL_LINE = 124;
    var CHAR_RIGHT_CURLY_BRACKET = 125;
    var ESCAPE_SEQUENCES = {};
    ESCAPE_SEQUENCES[0] = "\\0";
    ESCAPE_SEQUENCES[7] = "\\a";
    ESCAPE_SEQUENCES[8] = "\\b";
    ESCAPE_SEQUENCES[9] = "\\t";
    ESCAPE_SEQUENCES[10] = "\\n";
    ESCAPE_SEQUENCES[11] = "\\v";
    ESCAPE_SEQUENCES[12] = "\\f";
    ESCAPE_SEQUENCES[13] = "\\r";
    ESCAPE_SEQUENCES[27] = "\\e";
    ESCAPE_SEQUENCES[34] = '\\"';
    ESCAPE_SEQUENCES[92] = "\\\\";
    ESCAPE_SEQUENCES[133] = "\\N";
    ESCAPE_SEQUENCES[160] = "\\_";
    ESCAPE_SEQUENCES[8232] = "\\L";
    ESCAPE_SEQUENCES[8233] = "\\P";
    var DEPRECATED_BOOLEANS_SYNTAX = [
      "y",
      "Y",
      "yes",
      "Yes",
      "YES",
      "on",
      "On",
      "ON",
      "n",
      "N",
      "no",
      "No",
      "NO",
      "off",
      "Off",
      "OFF"
    ];
    var DEPRECATED_BASE60_SYNTAX = /^[-+]?[0-9_]+(?::[0-9_]+)+(?:\.[0-9_]*)?$/;
    function compileStyleMap(schema, map) {
      if (map === null) return {};
      const result2 = {};
      const keys = Object.keys(map);
      for (let index = 0, length = keys.length; index < length; index += 1) {
        let tag = keys[index];
        let style = String(map[tag]);
        if (tag.slice(0, 2) === "!!") {
          tag = "tag:yaml.org,2002:" + tag.slice(2);
        }
        const type = schema.compiledTypeMap["fallback"][tag];
        if (type && _hasOwnProperty.call(type.styleAliases, style)) {
          style = type.styleAliases[style];
        }
        result2[tag] = style;
      }
      return result2;
    }
    function encodeHex(character) {
      let handle;
      let length;
      const string = character.toString(16).toUpperCase();
      if (character <= 255) {
        handle = "x";
        length = 2;
      } else if (character <= 65535) {
        handle = "u";
        length = 4;
      } else if (character <= 4294967295) {
        handle = "U";
        length = 8;
      } else {
        throw new YAMLException("code point within a string may not be greater than 0xFFFFFFFF");
      }
      return "\\" + handle + common.repeat("0", length - string.length) + string;
    }
    var QUOTING_TYPE_SINGLE = 1;
    var QUOTING_TYPE_DOUBLE = 2;
    function State(options) {
      this.schema = options["schema"] || DEFAULT_SCHEMA;
      this.indent = Math.max(1, options["indent"] || 2);
      this.noArrayIndent = options["noArrayIndent"] || false;
      this.skipInvalid = options["skipInvalid"] || false;
      this.flowLevel = common.isNothing(options["flowLevel"]) ? -1 : options["flowLevel"];
      this.styleMap = compileStyleMap(this.schema, options["styles"] || null);
      this.sortKeys = options["sortKeys"] || false;
      this.lineWidth = options["lineWidth"] || 80;
      this.noRefs = options["noRefs"] || false;
      this.noCompatMode = options["noCompatMode"] || false;
      this.condenseFlow = options["condenseFlow"] || false;
      this.quotingType = options["quotingType"] === '"' ? QUOTING_TYPE_DOUBLE : QUOTING_TYPE_SINGLE;
      this.forceQuotes = options["forceQuotes"] || false;
      this.replacer = typeof options["replacer"] === "function" ? options["replacer"] : null;
      this.implicitTypes = this.schema.compiledImplicit;
      this.explicitTypes = this.schema.compiledExplicit;
      this.tag = null;
      this.result = "";
      this.duplicates = [];
      this.usedDuplicates = null;
    }
    function indentString(string, spaces) {
      const ind = common.repeat(" ", spaces);
      let position = 0;
      let result2 = "";
      const length = string.length;
      while (position < length) {
        let line;
        const next = string.indexOf("\n", position);
        if (next === -1) {
          line = string.slice(position);
          position = length;
        } else {
          line = string.slice(position, next + 1);
          position = next + 1;
        }
        if (line.length && line !== "\n") result2 += ind;
        result2 += line;
      }
      return result2;
    }
    function generateNextLine(state, level) {
      return "\n" + common.repeat(" ", state.indent * level);
    }
    function testImplicitResolving(state, str3) {
      for (let index = 0, length = state.implicitTypes.length; index < length; index += 1) {
        const type = state.implicitTypes[index];
        if (type.resolve(str3)) {
          return true;
        }
      }
      return false;
    }
    function isWhitespace(c) {
      return c === CHAR_SPACE || c === CHAR_TAB;
    }
    function isPrintable(c) {
      return c >= 32 && c <= 126 || c >= 161 && c <= 55295 && c !== 8232 && c !== 8233 || c >= 57344 && c <= 65533 && c !== CHAR_BOM || c >= 65536 && c <= 1114111;
    }
    function isNsCharOrWhitespace(c) {
      return isPrintable(c) && c !== CHAR_BOM && // - b-char
      c !== CHAR_CARRIAGE_RETURN && c !== CHAR_LINE_FEED;
    }
    function isPlainSafe2(c, prev, inblock) {
      const cIsNsCharOrWhitespace = isNsCharOrWhitespace(c);
      const cIsNsChar = cIsNsCharOrWhitespace && !isWhitespace(c);
      return (
        // ns-plain-safe
        (inblock ? cIsNsCharOrWhitespace : cIsNsCharOrWhitespace && // - c-flow-indicator
        c !== CHAR_COMMA && c !== CHAR_LEFT_SQUARE_BRACKET && c !== CHAR_RIGHT_SQUARE_BRACKET && c !== CHAR_LEFT_CURLY_BRACKET && c !== CHAR_RIGHT_CURLY_BRACKET) && // ns-plain-char
        c !== CHAR_SHARP && // false on '#'
        !(prev === CHAR_COLON && !cIsNsChar) || // false on ': '
        isNsCharOrWhitespace(prev) && !isWhitespace(prev) && c === CHAR_SHARP || // change to true on '[^ ]#'
        prev === CHAR_COLON && cIsNsChar
      );
    }
    function isPlainSafeFirst(c) {
      return isPrintable(c) && c !== CHAR_BOM && !isWhitespace(c) && // - s-white
      // - (c-indicator ::=
      // “-” | “?” | “:” | “,” | “[” | “]” | “{” | “}”
      c !== CHAR_MINUS && c !== CHAR_QUESTION && c !== CHAR_COLON && c !== CHAR_COMMA && c !== CHAR_LEFT_SQUARE_BRACKET && c !== CHAR_RIGHT_SQUARE_BRACKET && c !== CHAR_LEFT_CURLY_BRACKET && c !== CHAR_RIGHT_CURLY_BRACKET && // | “#” | “&” | “*” | “!” | “|” | “=” | “>” | “'” | “"”
      c !== CHAR_SHARP && c !== CHAR_AMPERSAND && c !== CHAR_ASTERISK && c !== CHAR_EXCLAMATION && c !== CHAR_VERTICAL_LINE && c !== CHAR_EQUALS && c !== CHAR_GREATER_THAN && c !== CHAR_SINGLE_QUOTE && c !== CHAR_DOUBLE_QUOTE && // | “%” | “@” | “`”)
      c !== CHAR_PERCENT && c !== CHAR_COMMERCIAL_AT && c !== CHAR_GRAVE_ACCENT;
    }
    function isPlainSafeLast(c) {
      return !isWhitespace(c) && c !== CHAR_COLON;
    }
    function codePointAt(string, pos) {
      const first = string.charCodeAt(pos);
      let second;
      if (first >= 55296 && first <= 56319 && pos + 1 < string.length) {
        second = string.charCodeAt(pos + 1);
        if (second >= 56320 && second <= 57343) {
          return (first - 55296) * 1024 + second - 56320 + 65536;
        }
      }
      return first;
    }
    function needIndentIndicator(string) {
      const leadingSpaceRe = /^\n* /;
      return leadingSpaceRe.test(string);
    }
    var STYLE_PLAIN = 1;
    var STYLE_SINGLE = 2;
    var STYLE_LITERAL = 3;
    var STYLE_FOLDED = 4;
    var STYLE_DOUBLE = 5;
    function chooseScalarStyle(string, singleLineOnly, indentPerLevel, lineWidth, testAmbiguousType, quotingType, forceQuotes, inblock) {
      let i;
      let char = 0;
      let prevChar = null;
      let hasLineBreak = false;
      let hasFoldableLine = false;
      const shouldTrackWidth = lineWidth !== -1;
      let previousLineBreak = -1;
      let plain = isPlainSafeFirst(codePointAt(string, 0)) && isPlainSafeLast(codePointAt(string, string.length - 1));
      if (singleLineOnly || forceQuotes) {
        for (i = 0; i < string.length; char >= 65536 ? i += 2 : i++) {
          char = codePointAt(string, i);
          if (!isPrintable(char)) {
            return STYLE_DOUBLE;
          }
          plain = plain && isPlainSafe2(char, prevChar, inblock);
          prevChar = char;
        }
      } else {
        for (i = 0; i < string.length; char >= 65536 ? i += 2 : i++) {
          char = codePointAt(string, i);
          if (char === CHAR_LINE_FEED) {
            hasLineBreak = true;
            if (shouldTrackWidth) {
              hasFoldableLine = hasFoldableLine || // Foldable line = too long, and not more-indented.
              i - previousLineBreak - 1 > lineWidth && string[previousLineBreak + 1] !== " ";
              previousLineBreak = i;
            }
          } else if (!isPrintable(char)) {
            return STYLE_DOUBLE;
          }
          plain = plain && isPlainSafe2(char, prevChar, inblock);
          prevChar = char;
        }
        hasFoldableLine = hasFoldableLine || shouldTrackWidth && (i - previousLineBreak - 1 > lineWidth && string[previousLineBreak + 1] !== " ");
      }
      if (!hasLineBreak && !hasFoldableLine) {
        if (plain && !forceQuotes && !testAmbiguousType(string)) {
          return STYLE_PLAIN;
        }
        return quotingType === QUOTING_TYPE_DOUBLE ? STYLE_DOUBLE : STYLE_SINGLE;
      }
      if (indentPerLevel > 9 && needIndentIndicator(string)) {
        return STYLE_DOUBLE;
      }
      if (!forceQuotes) {
        return hasFoldableLine ? STYLE_FOLDED : STYLE_LITERAL;
      }
      return quotingType === QUOTING_TYPE_DOUBLE ? STYLE_DOUBLE : STYLE_SINGLE;
    }
    function writeScalar(state, string, level, iskey, inblock) {
      state.dump = (function() {
        if (string.length === 0) {
          return state.quotingType === QUOTING_TYPE_DOUBLE ? '""' : "''";
        }
        if (!state.noCompatMode) {
          if (DEPRECATED_BOOLEANS_SYNTAX.indexOf(string) !== -1 || DEPRECATED_BASE60_SYNTAX.test(string)) {
            return state.quotingType === QUOTING_TYPE_DOUBLE ? '"' + string + '"' : "'" + string + "'";
          }
        }
        const indent = state.indent * Math.max(1, level);
        const lineWidth = state.lineWidth === -1 ? -1 : Math.max(Math.min(state.lineWidth, 40), state.lineWidth - indent);
        const singleLineOnly = iskey || // No block styles in flow mode.
        state.flowLevel > -1 && level >= state.flowLevel;
        function testAmbiguity(string2) {
          return testImplicitResolving(state, string2);
        }
        switch (chooseScalarStyle(
          string,
          singleLineOnly,
          state.indent,
          lineWidth,
          testAmbiguity,
          state.quotingType,
          state.forceQuotes && !iskey,
          inblock
        )) {
          case STYLE_PLAIN:
            return string;
          case STYLE_SINGLE:
            return "'" + string.replace(/'/g, "''") + "'";
          case STYLE_LITERAL:
            return "|" + blockHeader(string, state.indent) + dropEndingNewline(indentString(string, indent));
          case STYLE_FOLDED:
            return ">" + blockHeader(string, state.indent) + dropEndingNewline(indentString(foldString(string, lineWidth), indent));
          case STYLE_DOUBLE:
            return '"' + escapeString(string, lineWidth) + '"';
          default:
            throw new YAMLException("impossible error: invalid scalar style");
        }
      })();
    }
    function blockHeader(string, indentPerLevel) {
      const indentIndicator = needIndentIndicator(string) ? String(indentPerLevel) : "";
      const clip = string[string.length - 1] === "\n";
      const keep = clip && (string[string.length - 2] === "\n" || string === "\n");
      const chomp = keep ? "+" : clip ? "" : "-";
      return indentIndicator + chomp + "\n";
    }
    function dropEndingNewline(string) {
      return string[string.length - 1] === "\n" ? string.slice(0, -1) : string;
    }
    function foldString(string, width) {
      const lineRe = /(\n+)([^\n]*)/g;
      let result2 = (function() {
        let nextLF = string.indexOf("\n");
        nextLF = nextLF !== -1 ? nextLF : string.length;
        lineRe.lastIndex = nextLF;
        return foldLine(string.slice(0, nextLF), width);
      })();
      let prevMoreIndented = string[0] === "\n" || string[0] === " ";
      let moreIndented;
      let match;
      while (match = lineRe.exec(string)) {
        const prefix = match[1];
        const line = match[2];
        moreIndented = line[0] === " ";
        result2 += prefix + (!prevMoreIndented && !moreIndented && line !== "" ? "\n" : "") + foldLine(line, width);
        prevMoreIndented = moreIndented;
      }
      return result2;
    }
    function foldLine(line, width) {
      if (line === "" || line[0] === " ") return line;
      const breakRe = / [^ ]/g;
      let match;
      let start = 0;
      let end;
      let curr = 0;
      let next = 0;
      let result2 = "";
      while (match = breakRe.exec(line)) {
        next = match.index;
        if (next - start > width) {
          end = curr > start ? curr : next;
          result2 += "\n" + line.slice(start, end);
          start = end + 1;
        }
        curr = next;
      }
      result2 += "\n";
      if (line.length - start > width && curr > start) {
        result2 += line.slice(start, curr) + "\n" + line.slice(curr + 1);
      } else {
        result2 += line.slice(start);
      }
      return result2.slice(1);
    }
    function escapeString(string) {
      let result2 = "";
      let char = 0;
      for (let i = 0; i < string.length; char >= 65536 ? i += 2 : i++) {
        char = codePointAt(string, i);
        const escapeSeq = ESCAPE_SEQUENCES[char];
        if (!escapeSeq && isPrintable(char)) {
          result2 += string[i];
          if (char >= 65536) result2 += string[i + 1];
        } else {
          result2 += escapeSeq || encodeHex(char);
        }
      }
      return result2;
    }
    function writeFlowSequence(state, level, object2) {
      let _result = "";
      const _tag = state.tag;
      for (let index = 0, length = object2.length; index < length; index += 1) {
        let value = object2[index];
        if (state.replacer) {
          value = state.replacer.call(object2, String(index), value);
        }
        if (writeNode(state, level, value, false, false) || typeof value === "undefined" && writeNode(state, level, null, false, false)) {
          if (_result !== "") _result += "," + (!state.condenseFlow ? " " : "");
          _result += state.dump;
        }
      }
      state.tag = _tag;
      state.dump = "[" + _result + "]";
    }
    function writeBlockSequence(state, level, object2, compact) {
      let _result = "";
      const _tag = state.tag;
      for (let index = 0, length = object2.length; index < length; index += 1) {
        let value = object2[index];
        if (state.replacer) {
          value = state.replacer.call(object2, String(index), value);
        }
        if (writeNode(state, level + 1, value, true, true, false, true) || typeof value === "undefined" && writeNode(state, level + 1, null, true, true, false, true)) {
          if (!compact || _result !== "") {
            _result += generateNextLine(state, level);
          }
          if (state.dump && CHAR_LINE_FEED === state.dump.charCodeAt(0)) {
            _result += "-";
          } else {
            _result += "- ";
          }
          _result += state.dump;
        }
      }
      state.tag = _tag;
      state.dump = _result || "[]";
    }
    function writeFlowMapping(state, level, object2) {
      let _result = "";
      const _tag = state.tag;
      const objectKeyList = Object.keys(object2);
      for (let index = 0, length = objectKeyList.length; index < length; index += 1) {
        let pairBuffer = "";
        if (_result !== "") pairBuffer += ", ";
        if (state.condenseFlow) pairBuffer += '"';
        const objectKey = objectKeyList[index];
        let objectValue = object2[objectKey];
        if (state.replacer) {
          objectValue = state.replacer.call(object2, objectKey, objectValue);
        }
        if (!writeNode(state, level, objectKey, false, false)) {
          continue;
        }
        if (state.dump.length > 1024) pairBuffer += "? ";
        pairBuffer += state.dump + (state.condenseFlow ? '"' : "") + ":" + (state.condenseFlow ? "" : " ");
        if (!writeNode(state, level, objectValue, false, false)) {
          continue;
        }
        pairBuffer += state.dump;
        _result += pairBuffer;
      }
      state.tag = _tag;
      state.dump = "{" + _result + "}";
    }
    function writeBlockMapping(state, level, object2, compact) {
      let _result = "";
      const _tag = state.tag;
      const objectKeyList = Object.keys(object2);
      if (state.sortKeys === true) {
        objectKeyList.sort();
      } else if (typeof state.sortKeys === "function") {
        objectKeyList.sort(state.sortKeys);
      } else if (state.sortKeys) {
        throw new YAMLException("sortKeys must be a boolean or a function");
      }
      for (let index = 0, length = objectKeyList.length; index < length; index += 1) {
        let pairBuffer = "";
        if (!compact || _result !== "") {
          pairBuffer += generateNextLine(state, level);
        }
        const objectKey = objectKeyList[index];
        let objectValue = object2[objectKey];
        if (state.replacer) {
          objectValue = state.replacer.call(object2, objectKey, objectValue);
        }
        if (!writeNode(state, level + 1, objectKey, true, true, true)) {
          continue;
        }
        const explicitPair = state.tag !== null && state.tag !== "?" || state.dump && state.dump.length > 1024;
        if (explicitPair) {
          if (state.dump && CHAR_LINE_FEED === state.dump.charCodeAt(0)) {
            pairBuffer += "?";
          } else {
            pairBuffer += "? ";
          }
        }
        pairBuffer += state.dump;
        if (explicitPair) {
          pairBuffer += generateNextLine(state, level);
        }
        if (!writeNode(state, level + 1, objectValue, true, explicitPair)) {
          continue;
        }
        if (state.dump && CHAR_LINE_FEED === state.dump.charCodeAt(0)) {
          pairBuffer += ":";
        } else {
          pairBuffer += ": ";
        }
        pairBuffer += state.dump;
        _result += pairBuffer;
      }
      state.tag = _tag;
      state.dump = _result || "{}";
    }
    function detectType(state, object2, explicit) {
      const typeList = explicit ? state.explicitTypes : state.implicitTypes;
      for (let index = 0, length = typeList.length; index < length; index += 1) {
        const type = typeList[index];
        if ((type.instanceOf || type.predicate) && (!type.instanceOf || typeof object2 === "object" && object2 instanceof type.instanceOf) && (!type.predicate || type.predicate(object2))) {
          if (explicit) {
            if (type.multi && type.representName) {
              state.tag = type.representName(object2);
            } else {
              state.tag = type.tag;
            }
          } else {
            state.tag = "?";
          }
          if (type.represent) {
            const style = state.styleMap[type.tag] || type.defaultStyle;
            let _result;
            if (_toString.call(type.represent) === "[object Function]") {
              _result = type.represent(object2, style);
            } else if (_hasOwnProperty.call(type.represent, style)) {
              _result = type.represent[style](object2, style);
            } else {
              throw new YAMLException("!<" + type.tag + '> tag resolver accepts not "' + style + '" style');
            }
            state.dump = _result;
          }
          return true;
        }
      }
      return false;
    }
    function writeNode(state, level, object2, block, compact, iskey, isblockseq) {
      state.tag = null;
      state.dump = object2;
      if (!detectType(state, object2, false)) {
        detectType(state, object2, true);
      }
      const type = _toString.call(state.dump);
      const inblock = block;
      if (block) {
        block = state.flowLevel < 0 || state.flowLevel > level;
      }
      const objectOrArray = type === "[object Object]" || type === "[object Array]";
      let duplicateIndex;
      let duplicate;
      if (objectOrArray) {
        duplicateIndex = state.duplicates.indexOf(object2);
        duplicate = duplicateIndex !== -1;
      }
      if (state.tag !== null && state.tag !== "?" || duplicate || state.indent !== 2 && level > 0) {
        compact = false;
      }
      if (duplicate && state.usedDuplicates[duplicateIndex]) {
        state.dump = "*ref_" + duplicateIndex;
      } else {
        if (objectOrArray && duplicate && !state.usedDuplicates[duplicateIndex]) {
          state.usedDuplicates[duplicateIndex] = true;
        }
        if (type === "[object Object]") {
          if (block && Object.keys(state.dump).length !== 0) {
            writeBlockMapping(state, level, state.dump, compact);
            if (duplicate) {
              state.dump = "&ref_" + duplicateIndex + state.dump;
            }
          } else {
            writeFlowMapping(state, level, state.dump);
            if (duplicate) {
              state.dump = "&ref_" + duplicateIndex + " " + state.dump;
            }
          }
        } else if (type === "[object Array]") {
          if (block && state.dump.length !== 0) {
            if (state.noArrayIndent && !isblockseq && level > 0) {
              writeBlockSequence(state, level - 1, state.dump, compact);
            } else {
              writeBlockSequence(state, level, state.dump, compact);
            }
            if (duplicate) {
              state.dump = "&ref_" + duplicateIndex + state.dump;
            }
          } else {
            writeFlowSequence(state, level, state.dump);
            if (duplicate) {
              state.dump = "&ref_" + duplicateIndex + " " + state.dump;
            }
          }
        } else if (type === "[object String]") {
          if (state.tag !== "?") {
            writeScalar(state, state.dump, level, iskey, inblock);
          }
        } else if (type === "[object Undefined]") {
          return false;
        } else {
          if (state.skipInvalid) return false;
          throw new YAMLException("unacceptable kind of an object to dump " + type);
        }
        if (state.tag !== null && state.tag !== "?") {
          let tagStr = encodeURI(
            state.tag[0] === "!" ? state.tag.slice(1) : state.tag
          ).replace(/!/g, "%21");
          if (state.tag[0] === "!") {
            tagStr = "!" + tagStr;
          } else if (tagStr.slice(0, 18) === "tag:yaml.org,2002:") {
            tagStr = "!!" + tagStr.slice(18);
          } else {
            tagStr = "!<" + tagStr + ">";
          }
          state.dump = tagStr + " " + state.dump;
        }
      }
      return true;
    }
    function getDuplicateReferences(object2, state) {
      const objects = [];
      const duplicatesIndexes = [];
      inspectNode(object2, objects, duplicatesIndexes);
      const length = duplicatesIndexes.length;
      for (let index = 0; index < length; index += 1) {
        state.duplicates.push(objects[duplicatesIndexes[index]]);
      }
      state.usedDuplicates = new Array(length);
    }
    function inspectNode(object2, objects, duplicatesIndexes) {
      if (object2 !== null && typeof object2 === "object") {
        const index = objects.indexOf(object2);
        if (index !== -1) {
          if (duplicatesIndexes.indexOf(index) === -1) {
            duplicatesIndexes.push(index);
          }
        } else {
          objects.push(object2);
          if (Array.isArray(object2)) {
            for (let i = 0, length = object2.length; i < length; i += 1) {
              inspectNode(object2[i], objects, duplicatesIndexes);
            }
          } else {
            const objectKeyList = Object.keys(object2);
            for (let i = 0, length = objectKeyList.length; i < length; i += 1) {
              inspectNode(object2[objectKeyList[i]], objects, duplicatesIndexes);
            }
          }
        }
      }
    }
    function dump(input, options) {
      options = options || {};
      const state = new State(options);
      if (!state.noRefs) getDuplicateReferences(input, state);
      let value = input;
      if (state.replacer) {
        value = state.replacer.call({ "": value }, "", value);
      }
      if (writeNode(state, 0, value, true, true)) return state.dump + "\n";
      return "";
    }
    module2.exports.dump = dump;
  }
});

// scripts/node_modules/js-yaml/index.js
var require_js_yaml = __commonJS({
  "scripts/node_modules/js-yaml/index.js"(exports2, module2) {
    "use strict";
    var loader = require_loader();
    var dumper = require_dumper();
    function renamed(from, to) {
      return function() {
        throw new Error("Function yaml." + from + " is removed in js-yaml 4. Use yaml." + to + " instead, which is now safe by default.");
      };
    }
    module2.exports.Type = require_type();
    module2.exports.Schema = require_schema();
    module2.exports.FAILSAFE_SCHEMA = require_failsafe();
    module2.exports.JSON_SCHEMA = require_json();
    module2.exports.CORE_SCHEMA = require_core();
    module2.exports.DEFAULT_SCHEMA = require_default();
    module2.exports.load = loader.load;
    module2.exports.loadAll = loader.loadAll;
    module2.exports.dump = dumper.dump;
    module2.exports.YAMLException = require_exception();
    module2.exports.types = {
      binary: require_binary(),
      float: require_float(),
      map: require_map(),
      null: require_null(),
      pairs: require_pairs(),
      set: require_set(),
      timestamp: require_timestamp(),
      bool: require_bool(),
      int: require_int(),
      merge: require_merge(),
      omap: require_omap(),
      seq: require_seq(),
      str: require_str()
    };
    module2.exports.safeLoad = renamed("safeLoad", "load");
    module2.exports.safeLoadAll = renamed("safeLoadAll", "loadAll");
    module2.exports.safeDump = renamed("safeDump", "dump");
  }
});

// src/domains/kernel/yaml/yaml-loader.ts
function pluginLocalScriptsRoots() {
  const own2 = findPluginRoot(__dirname);
  return [
    // The package this code shipped in, whatever the bundle depth (runtime/scripts).
    ...own2 === null ? [] : [path4.join(own2, "scripts")],
    // The bundled agent-team hook layout (hooks/agent-team/dist) sits three
    // levels under plugin/.
    path4.resolve(__dirname, "..", "..", "..", "scripts"),
    // Bundled hook layout (hooks/dist) and src/adapters both sit two levels under.
    path4.resolve(__dirname, "..", "..", "scripts"),
    // Source TS layout (src/domains/kernel/yaml) and src/adapters/model-discovery.
    path4.resolve(__dirname, "..", "..", "..", "..", "scripts")
  ];
}
function tryScriptsRoot(scriptsRoot) {
  try {
    const requireFrom = (0, import_node_module.createRequire)(path4.join(scriptsRoot, "package.json"));
    return requireFrom("js-yaml");
  } catch {
    return null;
  }
}
function loadYamlApi() {
  const tried = [];
  for (const scriptsRoot of pluginLocalScriptsRoots()) {
    tried.push(scriptsRoot);
    const api2 = tryScriptsRoot(scriptsRoot);
    if (api2) return api2;
  }
  try {
    return require_js_yaml();
  } catch {
  }
  const cwdRoot = path4.resolve(process.cwd(), "scripts");
  tried.push(cwdRoot);
  const api = tryScriptsRoot(cwdRoot);
  if (api) return api;
  throw new Error(
    `Guild needs the js-yaml package and could not resolve it. Fix: npm install --prefix <plugin-root>/scripts (roots tried: ${tried.join(", ")})`
  );
}
var import_node_module, path4;
var init_yaml_loader = __esm({
  "src/domains/kernel/yaml/yaml-loader.ts"() {
    import_node_module = require("node:module");
    path4 = __toESM(require("node:path"));
    init_plugin_root();
  }
});

// src/domains/kernel/ids/identifier-tokenize.ts
var init_identifier_tokenize = __esm({
  "src/domains/kernel/ids/identifier-tokenize.ts"() {
  }
});

// src/domains/kernel/containment/path-containment.ts
function isRefused(r) {
  return "code" in r;
}
function escapes(rel3) {
  return rel3 === ".." || rel3.startsWith(`..${path5.sep}`) || path5.isAbsolute(rel3);
}
function refuse(code, detail) {
  return Object.freeze({ contained: false, code, detail });
}
function hasParentSegment(p) {
  return p.split(/[\\/]/).includes("..");
}
function lstatOrNull(p) {
  try {
    return fs4.lstatSync(p);
  } catch {
    return null;
  }
}
function checkContained(root, target, options = {}) {
  const policy = options.policy ?? "resolve";
  let realRoot3;
  try {
    realRoot3 = fs4.realpathSync(path5.resolve(root));
  } catch {
    return refuse("root-unresolvable", `project root ${root} does not resolve`);
  }
  if (hasParentSegment(target)) {
    return refuse(
      "parent-traversal",
      `refusing a path spelled with a ".." segment (${target}) \u2014 parent traversal cannot be resolved before symlinks`
    );
  }
  const abs = path5.isAbsolute(target) ? path5.resolve(target) : path5.resolve(realRoot3, target);
  let probe = abs;
  let probeStat = null;
  for (; ; ) {
    probeStat = lstatOrNull(probe);
    if (probeStat !== null) break;
    const parent = path5.dirname(probe);
    if (parent === probe) {
      return refuse("no-existing-ancestor", `no existing ancestor of ${abs}`);
    }
    probe = parent;
  }
  if (options.requireRegularFileLeaf && probe === abs && !probeStat.isFile()) {
    const what = probeStat.isSymbolicLink() ? "symlink" : probeStat.isDirectory() ? "directory" : "special file";
    return refuse(
      "leaf-not-regular-file",
      `${abs} exists and is not a regular file (${what}); refusing to write through it`
    );
  }
  let realProbe;
  try {
    realProbe = fs4.realpathSync(probe);
  } catch {
    return refuse(
      "dangling-symlink",
      `${probe} is a symlink that does not resolve; refusing to write through it`
    );
  }
  const rel3 = path5.relative(realRoot3, realProbe);
  if (rel3 !== "" && escapes(rel3)) {
    return refuse("outside-root", `${abs} resolves outside the project root (${realProbe})`);
  }
  if (policy === "physical") {
    const parsed = path5.parse(abs);
    let walk = parsed.root;
    for (const seg of abs.slice(parsed.root.length).split(path5.sep)) {
      if (seg === "" || seg === ".") continue;
      walk = path5.join(walk, seg);
      const st = lstatOrNull(walk);
      if (st === null || !st.isSymbolicLink()) continue;
      let segReal;
      try {
        segReal = fs4.realpathSync(walk);
      } catch {
        return refuse("dangling-symlink", `${walk} is a symlink that does not resolve`);
      }
      const segRel = path5.relative(realRoot3, segReal);
      const strictlyInside = segRel !== "" && !escapes(segRel);
      if (strictlyInside) {
        return refuse("physical-symlink", `refusing \u2014 symlinked path segment: ${walk}`);
      }
    }
  }
  const tail = path5.relative(probe, abs);
  const realPath = tail === "" ? realProbe : path5.join(realProbe, tail);
  return Object.freeze({ contained: true, realRoot: realRoot3, realPath });
}
function prepareContainedWrite(root, target, options = {}) {
  if (hasParentSegment(target)) {
    return refuse(
      "parent-traversal",
      `refusing a path spelled with a ".." segment (${target}) \u2014 parent traversal cannot be resolved before symlinks`
    );
  }
  let canonRoot;
  try {
    canonRoot = fs4.realpathSync(path5.resolve(root));
  } catch {
    return refuse("root-unresolvable", `project root ${root} does not resolve`);
  }
  const abs = path5.isAbsolute(target) ? path5.resolve(target) : path5.resolve(canonRoot, target);
  const dir = path5.dirname(abs);
  const pre = checkContained(root, dir, { policy: options.policy });
  if (isRefused(pre)) return pre;
  try {
    fs4.mkdirSync(dir, { recursive: true });
  } catch (err) {
    return refuse("mkdir-failed", `could not create ${dir}: ${err?.message ?? "unknown"}`);
  }
  const post = checkContained(root, abs, options);
  if (isRefused(post)) return post;
  let realDir;
  try {
    realDir = fs4.realpathSync(dir);
  } catch {
    return refuse("dangling-symlink", `${dir} stopped resolving between the check and the write`);
  }
  return Object.freeze({
    contained: true,
    realRoot: post.realRoot,
    realPath: post.realPath,
    realDir
  });
}
var fs4, path5, CONTAINMENT_REFUSAL_CODES;
var init_path_containment = __esm({
  "src/domains/kernel/containment/path-containment.ts"() {
    fs4 = __toESM(require("node:fs"));
    path5 = __toESM(require("node:path"));
    CONTAINMENT_REFUSAL_CODES = Object.freeze([
      "root-unresolvable",
      "no-existing-ancestor",
      "dangling-symlink",
      "physical-symlink",
      "outside-root",
      "leaf-not-regular-file",
      "mkdir-failed",
      "parent-traversal",
      "destination-moved"
    ]);
  }
});

// src/domains/kernel/ports/tier-bus.ts
var BUS_TIERS, LEAD_ROLE_IDS, TIER_BUS_CONTRACT;
var init_tier_bus = __esm({
  "src/domains/kernel/ports/tier-bus.ts"() {
    init_sealed_collections();
    BUS_TIERS = frozenList(["T0", "T1", "T2"]);
    LEAD_ROLE_IDS = frozenList(["team-lead", "lead", "orchestrator"]);
    TIER_BUS_CONTRACT = deepFreeze({
      tiers: BUS_TIERS,
      upward_envelopes: { T2: "guild.handoff.v2", T1: "guild.goal_status.v1" },
      lead_roles: LEAD_ROLE_IDS,
      tier_source: "the attempt record on disk, or the run's minted binding_ref \u2014 never the payload"
    });
  }
});

// src/domains/kernel/ports/run-binding.ts
var init_run_binding = __esm({
  "src/domains/kernel/ports/run-binding.ts"() {
  }
});

// src/domains/kernel/ports/package-identity.ts
var init_package_identity = __esm({
  "src/domains/kernel/ports/package-identity.ts"() {
  }
});

// src/domains/kernel/ports/rung-env.ts
var init_rung_env = __esm({
  "src/domains/kernel/ports/rung-env.ts"() {
  }
});

// src/domains/kernel/ports/evolve-apply.ts
var init_evolve_apply = __esm({
  "src/domains/kernel/ports/evolve-apply.ts"() {
  }
});

// src/domains/kernel/ports/team-approval.ts
var init_team_approval = __esm({
  "src/domains/kernel/ports/team-approval.ts"() {
  }
});

// src/domains/kernel/ids/safe-ids.ts
var init_safe_ids = __esm({
  "src/domains/kernel/ids/safe-ids.ts"() {
  }
});

// src/domains/kernel/hash/canonical-hash.ts
var init_canonical_hash = __esm({
  "src/domains/kernel/hash/canonical-hash.ts"() {
  }
});

// src/domains/kernel/ids/reserved-identity-fields.ts
var RESERVED_IDENTITY_FIELDS;
var init_reserved_identity_fields = __esm({
  "src/domains/kernel/ids/reserved-identity-fields.ts"() {
    RESERVED_IDENTITY_FIELDS = Object.freeze([
      // logical-run
      "source_id",
      "run_id",
      "initiative_id",
      "parent_run",
      "created_at",
      "phase",
      "initial_command",
      "initial_prompt_ref",
      "controller",
      "workflow_hash",
      "settings_hash",
      "execution_refs",
      "goal_refs",
      "state",
      // execution-segment
      "lineage",
      "original_host_id",
      "host_session_id",
      "issued_controller_epoch",
      "adapter_capability_hash",
      "pins",
      "admission",
      "interval",
      "observation_manifest",
      "seal_evidence",
      // task-assignment v3
      "assignment_hash",
      "result_scope_hash",
      "grant_id",
      "goal_contributions",
      "input_refs",
      // stack task-attempt
      "assignment_ref",
      "ordinal",
      "result_refs",
      "acceptance_subject_hash",
      "accepted_by_controller_epoch",
      "receipt_loss_reconciled",
      "uncertain_effects",
      // run-binding v2
      "controller_source_id",
      "controller_host_id",
      "controller_epoch",
      "writer_grant_id",
      "writer_scope_hash",
      "logical_run_manifest_hash",
      // execution-lineage receipt
      "run_schema",
      "requested_host",
      "observed_host",
      "requested_model",
      "observed_identity",
      "authority",
      "attempt_grant_ref",
      "handoffs",
      "evidence",
      // lineage keys
      "execution_id",
      "goal_id",
      "logical_task_id",
      "attempt_id",
      "agent_instance_id",
      "request_id"
    ]);
  }
});

// src/domains/kernel/bootstrap/runtime-floor.ts
var NODE_FLOOR, RUNTIME_FLOOR_REQUIREMENT;
var init_runtime_floor = __esm({
  "src/domains/kernel/bootstrap/runtime-floor.ts"() {
    NODE_FLOOR = Object.freeze({ major: 22, minor: 13 });
    RUNTIME_FLOOR_REQUIREMENT = `Node ${NODE_FLOOR.major}.${NODE_FLOOR.minor} or later, or Bun`;
  }
});

// src/domains/kernel/ports/task-cell.ts
var TASK_CELL_STATES, TERMINAL_STATES, TERMINAL_SET, LEGAL_TRANSITIONS, ACCEPTANCE_AUTHORITIES;
var init_task_cell = __esm({
  "src/domains/kernel/ports/task-cell.ts"() {
    TASK_CELL_STATES = Object.freeze([
      "declared",
      "instantiated",
      "ready",
      "assigned",
      "assignment_acknowledged",
      "running",
      "handoff_submitted",
      "handoff_validated",
      "handoff_accepted",
      "terminating",
      "terminated",
      "failed",
      "cancelled",
      "timed_out",
      "rejected"
    ]);
    TERMINAL_STATES = Object.freeze([
      "terminated",
      "failed",
      "cancelled",
      "timed_out",
      "rejected"
    ]);
    TERMINAL_SET = new Set(TERMINAL_STATES);
    LEGAL_TRANSITIONS = Object.freeze({
      declared: Object.freeze(["instantiated", "failed", "cancelled"]),
      instantiated: Object.freeze(["ready", "failed", "cancelled", "timed_out"]),
      ready: Object.freeze(["assigned", "failed", "cancelled", "timed_out"]),
      assigned: Object.freeze(["assignment_acknowledged", "failed", "cancelled", "timed_out"]),
      // The ack gate: `running` has exactly ONE inbound edge.
      assignment_acknowledged: Object.freeze(["running", "failed", "cancelled", "timed_out"]),
      running: Object.freeze(["handoff_submitted", "failed", "cancelled", "timed_out"]),
      handoff_submitted: Object.freeze(["handoff_validated", "rejected", "failed", "cancelled", "timed_out"]),
      handoff_validated: Object.freeze(["handoff_accepted", "rejected", "failed", "cancelled", "timed_out"]),
      // Only a durable acceptance record authorizes termination (D5). After
      // acceptance the ONLY legal path is `terminating -> terminated`; there is no
      // edge to `failed` — a post-acceptance teardown problem parks in
      // `terminating` for the reaper, it never terminal-fails the accepted work.
      handoff_accepted: Object.freeze(["terminating"]),
      // A failed teardown leaves the instance HERE, orphaned, for the reaper to
      // retry until it reaches `terminated`. `terminating` therefore has no
      // `failed` edge (the reaper never abandons an accepted instance to failed).
      terminating: Object.freeze(["terminated"]),
      terminated: Object.freeze([]),
      failed: Object.freeze([]),
      cancelled: Object.freeze([]),
      timed_out: Object.freeze([]),
      rejected: Object.freeze([])
    });
    ACCEPTANCE_AUTHORITIES = Object.freeze([
      "deterministic_floor",
      "team_lead",
      "reviewer_cell"
    ]);
  }
});

// src/domains/kernel/hooks/guild-hook-event.ts
var init_guild_hook_event = __esm({
  "src/domains/kernel/hooks/guild-hook-event.ts"() {
  }
});

// src/domains/kernel/index.ts
var init_kernel = __esm({
  "src/domains/kernel/index.ts"() {
    init_module_manifest();
    init_deep_import_allowlist();
    init_yaml_loader();
    init_identifier_tokenize();
    init_sealed_collections();
    init_path_containment();
    init_tier_bus();
    init_run_binding();
    init_package_identity();
    init_rung_env();
    init_evolve_apply();
    init_team_approval();
    init_plugin_root();
    init_safe_ids();
    init_canonical_hash();
    init_reserved_identity_fields();
    init_runtime_floor();
    init_task_cell();
    init_guild_hook_event();
  }
});

// src/domains/state/storage/frontmatter.ts
function yamlApi() {
  if (loadedYaml === null) loadedYaml = loadYamlApi();
  return loadedYaml;
}
function splitFrontmatter(content) {
  if (!OPEN_FENCE.test(content)) return { frontmatter: null, body: content };
  const firstNl = content.indexOf("\n");
  const rest = content.slice(firstNl + 1);
  const close = CLOSE_FENCE.exec(rest);
  if (!close) return { frontmatter: null, body: content };
  const frontmatter = rest.slice(0, close.index);
  const body = rest.slice(close.index + close[0].length);
  return { frontmatter, body };
}
function parseYaml(text, opts = {}) {
  try {
    const yaml4 = yamlApi();
    const value = yaml4.load(text, { schema: opts.schema ?? yaml4.JSON_SCHEMA });
    return value === void 0 ? null : value;
  } catch {
    return null;
  }
}
function parseFrontmatter(content, opts = {}) {
  const { frontmatter } = splitFrontmatter(content);
  if (frontmatter === null || frontmatter.trim() === "") return null;
  const value = parseYaml(frontmatter, opts);
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return value;
}
function readScalarField(content, key) {
  const prefix = key + ":";
  for (const ln of content.split("\n")) {
    const c0 = ln.charCodeAt(0);
    if (c0 === 32 || c0 === 9) continue;
    if (!ln.startsWith(prefix)) continue;
    let v = ln.slice(prefix.length).trim();
    if (v === "") continue;
    if (v.length >= 2 && (v[0] === '"' && v[v.length - 1] === '"' || v[0] === "'" && v[v.length - 1] === "'")) {
      v = v.slice(1, -1);
    }
    return v;
  }
  return void 0;
}
var loadedYaml, OPEN_FENCE, CLOSE_FENCE;
var init_frontmatter = __esm({
  "src/domains/state/storage/frontmatter.ts"() {
    init_kernel();
    loadedYaml = null;
    OPEN_FENCE = /^---[ \t]*\r?\n/;
    CLOSE_FENCE = /\r?\n---[ \t]*(?:\r?\n|$)/;
  }
});

// src/domains/state/storage/guild-root.ts
function resolveGuildRoot(startDir) {
  const resolvedStart = path6.resolve(startDir);
  let current = resolvedStart;
  let nearestGuildDir = null;
  for (; ; ) {
    if (fs5.existsSync(path6.join(current, ".git"))) return current;
    if (nearestGuildDir === null) {
      const guildDir = path6.join(current, ".guild");
      try {
        if (fs5.existsSync(guildDir) && fs5.statSync(guildDir).isDirectory()) nearestGuildDir = current;
      } catch {
      }
    }
    const parent = path6.dirname(current);
    if (parent === current) return nearestGuildDir ?? resolvedStart;
    current = parent;
  }
}
var fs5, path6;
var init_guild_root = __esm({
  "src/domains/state/storage/guild-root.ts"() {
    fs5 = __toESM(require("node:fs"));
    path6 = __toESM(require("node:path"));
  }
});

// src/domains/state/storage/storage-policy.ts
function isUnderDurable(abs, guildDir) {
  const rel3 = path7.relative(path7.resolve(guildDir), path7.resolve(abs));
  return rel3 === "" || !rel3.startsWith("..") && !path7.isAbsolute(rel3);
}
function assertClassPlacement(storageClass, absPath, guildDir) {
  const under = isUnderDurable(absPath, guildDir);
  if (NON_DURABLE_CLASSES.has(storageClass)) {
    if (!under) return;
    throw new StoragePlacementError(
      storageClass,
      absPath,
      `guild storage: a '${storageClass}' artifact may not resolve beneath .guild/ (${absPath}). Rebuildable state belongs in the cache/state/temp root (KTD15).`
    );
  }
  if (!under) {
    throw new StoragePlacementError(
      storageClass,
      absPath,
      `guild storage: a '${storageClass}' artifact must resolve beneath .guild/ (${absPath}). Truth is never written outside the repo (KTD15).`
    );
  }
}
var path7, NON_DURABLE_CLASSES, DURABLE_CLASSES, RESOURCE_CLASSES, KTD16_FROZEN_PREFIXES, StoragePlacementError, DURABLE_SUBTREES;
var init_storage_policy = __esm({
  "src/domains/state/storage/storage-policy.ts"() {
    path7 = __toESM(require("node:path"));
    init_kernel();
    NON_DURABLE_CLASSES = sealSet(
      ["runtime", "cache", "managed-resource", "temporary"],
      "NON_DURABLE_CLASSES"
    );
    DURABLE_CLASSES = sealSet(
      ["canonical", "durable-record"],
      "DURABLE_CLASSES"
    );
    RESOURCE_CLASSES = Object.freeze([
      "wiki",
      "knowledge",
      "definitions",
      "run_record",
      "run_artifact",
      "config",
      "work_record",
      "machine_local",
      "project_tool"
    ]);
    KTD16_FROZEN_PREFIXES = deepFreeze([
      "runs",
      "analysis",
      "recommendations"
    ]);
    StoragePlacementError = class extends Error {
      constructor(storageClass, resolvedPath, detail) {
        super(detail);
        this.storageClass = storageClass;
        this.resolvedPath = resolvedPath;
        this.name = "StoragePlacementError";
      }
      storageClass;
      resolvedPath;
    };
    DURABLE_SUBTREES = deepFreeze({
      /** Canonical knowledge (KTD35/KTD70). */
      knowledge: "wiki",
      /**
       * The definition tree root is `.guild/` itself: `agents/`, `skills/` and `teams/`
       * already sit there (KTD20).
       */
      definitionsRoot: "",
      /**
       * `definition("sources", id)` — the one logical name that maps elsewhere, onto
       * the durable sources tree that already exists, so R59 does not invent a third home.
       */
      sources: path7.join("knowledge", "sources"),
      initiatives: "initiatives",
      /** KTD16 freeze. */
      runs: "runs",
      artifacts: "artifacts"
    });
  }
});

// src/domains/state/storage/storage-root-cache.ts
function guildRootCacheBase(roots, rootId) {
  return path8.join(roots.cache, "roots", rootId);
}
var path8;
var init_storage_root_cache = __esm({
  "src/domains/state/storage/storage-root-cache.ts"() {
    path8 = __toESM(require("node:path"));
  }
});

// src/domains/state/storage/storage-roots.ts
function platformStateRoot(platform, env, home) {
  if (platform === "win32") {
    const local = env.LOCALAPPDATA;
    return local ? path9.join(local, "Guild", "state") : path9.join(home, "AppData", "Local", "Guild", "state");
  }
  if (platform === "darwin") {
    return path9.join(home, "Library", "Application Support", "Guild", "state");
  }
  const xdg = env.XDG_STATE_HOME;
  return xdg ? path9.join(xdg, GUILD_NAMESPACE) : path9.join(home, ".local", "state", GUILD_NAMESPACE);
}
function platformCacheRoot(platform, env, home) {
  if (platform === "win32") {
    const local = env.LOCALAPPDATA;
    return local ? path9.join(local, "Guild", "cache") : path9.join(home, "AppData", "Local", "Guild", "cache");
  }
  if (platform === "darwin") {
    return path9.join(home, "Library", "Caches", "Guild");
  }
  const xdg = env.XDG_CACHE_HOME;
  return xdg ? path9.join(xdg, GUILD_NAMESPACE) : path9.join(home, ".cache", GUILD_NAMESPACE);
}
function guildRootId(activeRoot) {
  const abs = path9.resolve(activeRoot);
  const digest = crypto2.createHash("sha256").update(abs).digest("hex").slice(0, 12);
  const base = path9.basename(abs).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "root";
  return `${base}-${digest}`;
}
function durableGuildDir(activeRoot) {
  return path9.join(activeRoot, ".guild");
}
function resolveStorageRoots(opts) {
  const env = opts.env ?? processEnv();
  const platform = opts.platform ?? process.platform;
  const home = opts.homedir ?? os.homedir();
  const tmp = opts.tmpdir ?? os.tmpdir();
  const activeRoot = path9.resolve(opts.activeRoot);
  const override = (key) => {
    const raw = env[OVERRIDE_KEYS[key]];
    return raw && raw.trim() ? path9.resolve(raw.trim()) : null;
  };
  const state = override("state") ?? platformStateRoot(platform, env, home);
  const cache = override("cache") ?? platformCacheRoot(platform, env, home);
  return {
    durable: durableGuildDir(activeRoot),
    state,
    cache,
    worktrees: override("worktrees") ?? path9.join(cache, "worktrees"),
    temp: override("temp") ?? path9.join(tmp, GUILD_NAMESPACE)
  };
}
var crypto2, os, path9, OVERRIDE_KEYS, GUILD_NAMESPACE, GUILD_DIR_NAME;
var init_storage_roots = __esm({
  "src/domains/state/storage/storage-roots.ts"() {
    crypto2 = __toESM(require("node:crypto"));
    os = __toESM(require("node:os"));
    path9 = __toESM(require("node:path"));
    init_env();
    OVERRIDE_KEYS = {
      state: "GUILD_STATE_HOME",
      cache: "GUILD_CACHE_HOME",
      worktrees: "GUILD_WORKTREE_HOME",
      temp: "GUILD_TEMP_HOME"
    };
    GUILD_NAMESPACE = "guild";
    GUILD_DIR_NAME = ".guild";
  }
});

// src/domains/state/storage/storage-indexes.ts
function realRoot(cwd) {
  try {
    return fs6.realpathSync(cwd);
  } catch {
    return cwd;
  }
}
function readStorageLayoutVersion(root) {
  try {
    const doc = JSON.parse(fs6.readFileSync(path10.join(root, ".guild", "storage-layout.json"), "utf8"));
    return typeof doc.storage_layout_version === "number" ? doc.storage_layout_version : null;
  } catch {
    return null;
  }
}
function legacyIndexesDir(root) {
  return path10.join(root, ".guild", "indexes");
}
function knowledgeIndexesDir(root) {
  const v = readStorageLayoutVersion(root);
  if (v === null || v < 2) return legacyIndexesDir(root);
  const real = realRoot(root);
  const roots = resolveStorageRoots({ activeRoot: real });
  const abs = path10.join(guildRootCacheBase(roots, guildRootId(real)), "indexes");
  assertClassPlacement("cache", abs, roots.durable);
  return abs;
}
function knowledgeIndexesReadDir(root, probe = TREE_PROBES) {
  const primary = knowledgeIndexesDir(root);
  const legacy = legacyIndexesDir(root);
  const probes = typeof probe === "string" ? [probe] : probe;
  const has = (dir) => probes.some((n) => fs6.existsSync(path10.join(dir, n)));
  if (primary === legacy || has(primary)) return primary;
  return has(legacy) ? legacy : primary;
}
function knowledgeIndexReadPath(root, ...segments) {
  return path10.join(knowledgeIndexesReadDir(root), ...segments);
}
var fs6, path10, TREE_PROBES;
var init_storage_indexes = __esm({
  "src/domains/state/storage/storage-indexes.ts"() {
    fs6 = __toESM(require("node:fs"));
    path10 = __toESM(require("node:path"));
    init_storage_policy();
    init_storage_root_cache();
    init_storage_roots();
    TREE_PROBES = [
      "publication",
      "knowledge-graph.json",
      "knowledge-recall.json",
      "knowledge-links.json",
      "knowledge-recall-provenance.json",
      "knowledge-suppressed.json",
      "codebase-map.json",
      "understand-fingerprint.json",
      "understand-partial-graph.json",
      "kstage-fingerprint.json",
      "entry_points.json"
    ];
  }
});

// src/domains/state/storage/guild-discovery.ts
var init_guild_discovery = __esm({
  "src/domains/state/storage/guild-discovery.ts"() {
    init_guild_root();
    init_storage_indexes();
  }
});

// src/domains/state/storage/snapshot-digest.ts
var init_snapshot_digest = __esm({
  "src/domains/state/storage/snapshot-digest.ts"() {
  }
});

// src/domains/state/storage/lane-run-paths.ts
var LANE_SHARED_RUN_FILES;
var init_lane_run_paths = __esm({
  "src/domains/state/storage/lane-run-paths.ts"() {
    LANE_SHARED_RUN_FILES = Object.freeze(["assumptions.md"]);
  }
});

// src/domains/state/storage/storage-artifact-registry.ts
var STORAGE_ARTIFACT_REGISTRY, BY_ID;
var init_storage_artifact_registry = __esm({
  "src/domains/state/storage/storage-artifact-registry.ts"() {
    init_kernel();
    init_storage_policy();
    STORAGE_ARTIFACT_REGISTRY = deepFreeze([
      // ── canonical: the knowledge a user would mourn ───────────────────────────
      {
        id: "root-identity",
        storageClass: "canonical",
        resourceClass: "config",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/guild.yaml \u2014 root identity (workspace or project)."
      },
      {
        id: "project-config",
        storageClass: "canonical",
        resourceClass: "config",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/config/{project,workspace}.json, .guild/settings.json, .guild/workspace.json and .guild/workspace/** \u2014 policy-only durable config; host/model identity is refused here (KTD22)."
      },
      {
        id: "wiki-page",
        storageClass: "canonical",
        resourceClass: "wiki",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/wiki/** \u2014 synthesized knowledge, decisions, standards, glossary."
      },
      {
        id: "definition-agent",
        storageClass: "canonical",
        resourceClass: "definitions",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/agents/*.md \u2014 minted specialist profiles (KTD20); never overwritten by feedstock."
      },
      {
        id: "definition-skill",
        storageClass: "canonical",
        resourceClass: "definitions",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/skills/<name>/SKILL.md \u2014 project-authored skills (KTD20)."
      },
      {
        id: "definition-source",
        storageClass: "durable-record",
        resourceClass: "knowledge",
        scope: "project",
        shareable: false,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: 'definition("sources", <id>) \u2014 ingested blobs kept as durable sources (KTD47/R59). Replaces the retired raw sources tree.'
      },
      {
        id: "definition-tool",
        storageClass: "canonical",
        resourceClass: "definitions",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/tools/<name>/** \u2014 project tools: execution manifest and the person-written approval.json."
      },
      {
        id: "knowledge-candidate",
        storageClass: "durable-record",
        resourceClass: "knowledge",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/knowledge/candidates/** \u2014 staged wiki candidates a lane writes and the lead promotes (KTD35)."
      },
      {
        id: "memory-record",
        storageClass: "durable-record",
        resourceClass: "knowledge",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/memory/{summaries,lessons}/** \u2014 run summaries and lessons; aged into memory/_archive/."
      },
      {
        id: "initiative-record",
        storageClass: "durable-record",
        resourceClass: "work_record",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "until-archive" },
        cleanupOwner: "initiative-archive",
        description: ".guild/initiatives/{active,archived}/** \u2014 durable work records."
      },
      {
        id: "run-record",
        storageClass: "durable-record",
        resourceClass: "run_record",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "until-archive" },
        cleanupOwner: "initiative-archive",
        description: ".guild/runs/<run-id>/** except capability/** \u2014 the KTD16 frozen run record the benchmark reads: events (logs/v1.4-events.jsonl), state, ledger, provenance, close and disposition records."
      },
      {
        id: "run-artifact",
        storageClass: "durable-record",
        resourceClass: "run_artifact",
        scope: "project",
        shareable: true,
        rebuildable: true,
        retention: { kind: "until-archive" },
        cleanupOwner: "initiative-archive",
        description: ".guild/runs/<run-id>/capability/** and .guild/context/<run-id>/** \u2014 capability evidence and context bundles assembled for a run (context-manager's declared write paths)."
      },
      {
        id: "analysis-artifact",
        storageClass: "durable-record",
        resourceClass: "work_record",
        scope: "project",
        shareable: true,
        rebuildable: true,
        retention: { kind: "until-archive" },
        cleanupOwner: "initiative-archive",
        description: ".guild/analysis/** and .guild/recommendations/** \u2014 KTD16 producer outputs."
      },
      // ── runtime: needed while something runs, not truth afterwards ────────────
      {
        id: "layout-journal",
        storageClass: "runtime",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: false,
        retention: { kind: "ttl", ttl_hours: 24 * 30 },
        cleanupOwner: "cache-gc",
        description: "<state>/roots/<root-id>/journal/** \u2014 the layout-upgrade journal, deliberately OUTSIDE .guild (KTD23; T07 writes it)."
      },
      {
        id: "evolve-compact-history",
        storageClass: "runtime",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: false,
        retention: { kind: "ttl", ttl_hours: 24 * 90 },
        cleanupOwner: "cache-gc",
        description: "<state>/roots/<root-id>/evolve-history/<key>.json \u2014 guild.evolve_history.v1: the inverse span + before/after hash of each applied evolve delta. Replaces the retired per-version snapshot tree (KTD48/R60); NOT run-scoped, because rollback must work in a later session."
      },
      {
        id: "run-lease",
        storageClass: "runtime",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: false,
        retention: { kind: "run-scoped" },
        cleanupOwner: "run-close",
        description: "<state>/roots/<root-id>/runs/<run-id>/** \u2014 leases and live execution state."
      },
      // ── cache: derived, rebuildable, off the repo ─────────────────────────────
      {
        id: "codebase-map",
        storageClass: "cache",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: true,
        retention: { kind: "ttl", ttl_hours: 24 * 14 },
        cleanupOwner: "cache-gc",
        description: "CodebaseMap cheap-scan output \u2014 rebuildable by learn-map."
      },
      {
        id: "knowledge-graph",
        storageClass: "cache",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: true,
        retention: { kind: "ttl", ttl_hours: 24 * 30 },
        cleanupOwner: "cache-gc",
        description: "KnowledgeGraph + knowledge-links recall projection \u2014 rebuildable by learn-graph."
      },
      {
        id: "model-catalog",
        storageClass: "cache",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: true,
        retention: { kind: "ttl", ttl_hours: 24 * 7 },
        cleanupOwner: "cache-gc",
        description: "Provider/model catalog \u2014 refetched on miss; never durable truth (KTD22)."
      },
      // ── managed resources: things with an owner and a reaper ──────────────────
      {
        id: "lane-worktree",
        storageClass: "managed-resource",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: true,
        retention: { kind: "run-scoped" },
        cleanupOwner: "resource-reaper",
        description: "<worktrees>/<root-id>/<run-id>/<lane-id> \u2014 managed lane worktree; dirty trees are preserved."
      },
      // ── temporary: scratch, deleted on close ──────────────────────────────────
      {
        id: "run-scratch",
        storageClass: "temporary",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: true,
        retention: { kind: "run-scoped" },
        cleanupOwner: "run-close",
        description: "temporary(<run-id>) \u2014 research/experiment working files (KTD34/R51). Never a durable tree; deleted by closeRun."
      },
      {
        id: "session-scratch",
        storageClass: "temporary",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: true,
        retention: { kind: "ttl", ttl_hours: 24 },
        cleanupOwner: "scratch-janitor",
        description: "temporary() with no run \u2014 swept by the 24h janitor after a crash or reboot."
      }
    ]);
    BY_ID = new Map(STORAGE_ARTIFACT_REGISTRY.map((p) => [p.id, p]));
  }
});

// src/domains/state/storage/storage-fs.ts
function lstatSafe(p) {
  try {
    return fs7.lstatSync(p);
  } catch {
    return null;
  }
}
function readdirSafe(dir) {
  try {
    return fs7.readdirSync(dir);
  } catch {
    return [];
  }
}
function resolveContainedRealDir(abs, root) {
  const st = lstatSafe(abs);
  if (!st || !st.isDirectory() || st.isSymbolicLink()) return null;
  let real;
  let realRoot3;
  try {
    real = fs7.realpathSync(abs);
    realRoot3 = fs7.realpathSync(root);
  } catch {
    return null;
  }
  const rel3 = path11.relative(realRoot3, real);
  if (rel3 === "" || rel3.startsWith("..") || path11.isAbsolute(rel3)) return null;
  return real;
}
function isContainedRealDir(abs, root) {
  return resolveContainedRealDir(abs, root) !== null;
}
function removeContainedTree(abs, root) {
  const real = resolveContainedRealDir(abs, root);
  if (!real) return null;
  fs7.rmSync(real, { recursive: true, force: true });
  return real;
}
function removeContainedEmptyDir(abs, root) {
  const real = resolveContainedRealDir(abs, root);
  if (!real) return false;
  try {
    fs7.rmdirSync(real);
    return true;
  } catch {
    return false;
  }
}
var fs7, path11;
var init_storage_fs = __esm({
  "src/domains/state/storage/storage-fs.ts"() {
    fs7 = __toESM(require("node:fs"));
    path11 = __toESM(require("node:path"));
  }
});

// src/domains/state/storage/storage-layout.ts
var POLICY_CONFIG_FILES;
var init_storage_layout = __esm({
  "src/domains/state/storage/storage-layout.ts"() {
    init_guild_discovery();
    init_storage_indexes();
    init_storage_fs();
    init_storage_policy();
    init_storage_root_cache();
    init_storage_roots();
    POLICY_CONFIG_FILES = Object.freeze({
      project: "config/project.json",
      workspace: "config/workspace.json"
    });
  }
});

// src/domains/state/gc/storage-janitor.ts
var init_storage_janitor = __esm({
  "src/domains/state/gc/storage-janitor.ts"() {
    init_storage_layout();
    init_storage_fs();
  }
});

// src/domains/state/migrations/layout-activation.ts
var LAYOUT_3_ACTIVATION;
var init_layout_activation = __esm({
  "src/domains/state/migrations/layout-activation.ts"() {
    init_storage_indexes();
    LAYOUT_3_ACTIVATION = Object.freeze({ layout: 3, released: true });
  }
});

// src/domains/state/storage/task-cell-layout.ts
var TASK_ASSIGNMENT_V2_FIELDS;
var init_task_cell_layout = __esm({
  "src/domains/state/storage/task-cell-layout.ts"() {
    init_kernel();
    init_kernel();
    init_storage_roots();
    TASK_ASSIGNMENT_V2_FIELDS = Object.freeze([
      "schema_version",
      "run_id",
      "cell_id",
      "goal_id",
      "phase_id",
      "step_id",
      "team_id",
      "logical_task_id",
      "task_run_id",
      "attempt",
      "attempt_id",
      "previous_attempt_id",
      "retry_reason",
      "instance_id",
      "team_lead_instance_id",
      "lead_binding_id",
      "worker_role",
      "specialist_type_id",
      "specialist_type_version",
      "specialist_type_hash",
      "specialist_profile_id",
      "specialist_profile_hash",
      "context_bundle_id",
      "context_bundle_hash",
      "host_id",
      "adapter_id",
      "host_capabilities_hash",
      "objective",
      "non_goals",
      "scope_paths",
      "output_schema",
      "acceptance_tests",
      "dependencies",
      "projection",
      "autonomy_policy",
      "budgets",
      "deadline",
      "written_at",
      "assignment_path",
      "handoff_path",
      "heartbeat_path",
      "cancel_channel",
      "done_when"
    ]);
  }
});

// src/domains/state/migrations/upgrade-glossary.ts
var GLOSSARY_FEEDSTOCK;
var init_upgrade_glossary = __esm({
  "src/domains/state/migrations/upgrade-glossary.ts"() {
    GLOSSARY_FEEDSTOCK = `---
schema_version: guild.glossary.v1
title: Glossary
description: Guild operating terms. Add this project's own terms below; Guild never overwrites this file.
---

# Glossary

Terms the Guild machinery uses. The context-manager attaches matching entries to a
specialist bundle on demand \u2014 this file is never loaded whole into the always-on
prefix (KTD70).

## Guild terms

- **root** \u2014 a directory with a \`.guild/\` tree. Guild has exactly two levels: an
  umbrella workspace root and its immediate project roots.
- **durable** \u2014 content under \`.guild/\` that you would lose by deleting it. Caches,
  scratch and runtime state are NOT durable and live off the repo.
- **run** \u2014 one lifecycle execution, recorded under \`.guild/runs/<run-id>/\`.
- **lane** \u2014 one specialist's slice of a plan, dispatched as its own task cell.
- **handoff** \u2014 the compact envelope a specialist returns. The parent reads the
  envelope, never the specialist's transcript.
- **tier** \u2014 \`cheap\` | \`mid\` | \`powerful\`. A selector, never a model name; the
  host adapter maps a tier to a model at dispatch.
- **session binding** \u2014 the host and models resolved for ONE run. Session state,
  never durable config.
- **harvest** \u2014 the automatic capture of a decision into this root's wiki. The
  only unattended writer there is; everything else goes through a human.
- **class** \u2014 which of the five graphs a run follows: \`product\`, \`research\`,
  \`debug\`, \`ops\`, \`init\`. Bound once at intake, by a typed verb, or by
  \`--class=\`.
- **cursor** \u2014 where a run currently sits on its class graph. Read on crash resume.
- **working set** \u2014 the small card a phase reads first: pinned decision ids, open
  questions, and a fingerprint that says whether any of it can have changed.
- **lane bundle** \u2014 the \u22641200-token citation list a parent sees. Parents get
  citations; only the specialist reads the sources.
- **recall** \u2014 looking something up before doing it. Cheap and mandatory; research
  is what happens when recall misses.
- **redirect** \u2014 an operator correction that made the orchestrator change course.
  Three on the same agent and topic in one run fire a harvest.
- **layout version** \u2014 the integer in \`.guild/storage-layout.json\` saying which
  storage layout this root is on. Guild upgrades a root on activation.

## Project terms

Add yours here. This file is yours once it exists.
`;
  }
});

// src/domains/state/migrations/upgrade-journal.ts
var LOCK_STALE_MS;
var init_upgrade_journal = __esm({
  "src/domains/state/migrations/upgrade-journal.ts"() {
    LOCK_STALE_MS = 15 * 60 * 1e3;
  }
});

// src/domains/state/migrations/layout-v3.ts
function classifyV3Entry(name) {
  return Object.prototype.hasOwnProperty.call(LAYOUT_V3_TABLE, name) ? LAYOUT_V3_TABLE[name] : null;
}
function unknownV3Entries(guildDir, known = []) {
  let names = [];
  try {
    names = fs8.readdirSync(guildDir);
  } catch {
    return [];
  }
  return names.filter((n) => !n.startsWith(".") && !known.includes(n) && classifyV3Entry(n) === null).sort();
}
function wikiTypeMapPath(guildDir) {
  return path12.join(guildDir, "config", "wiki-types.json");
}
function readWikiTypeMap(guildDir) {
  try {
    const doc = JSON.parse(fs8.readFileSync(wikiTypeMapPath(guildDir), "utf8"));
    return Array.isArray(doc.folders) ? doc.folders.filter((f) => typeof f === "string") : [];
  } catch {
    return [];
  }
}
function unmappedWikiDirs(guildDir) {
  const wiki = path12.join(guildDir, "wiki");
  let entries = [];
  try {
    entries = fs8.readdirSync(wiki, { withFileTypes: true });
  } catch {
    return [];
  }
  const recorded = new Set(readWikiTypeMap(guildDir));
  return entries.filter((e) => e.isDirectory() && !e.name.startsWith(".") && !STANDARD_WIKI_DIRS.includes(e.name) && !recorded.has(e.name)).map((e) => e.name).sort();
}
var fs8, path12, LAYOUT_V3_TABLE, STANDARD_WIKI_DIRS, WIKI_TYPE_MAP_SCHEMA;
var init_layout_v3 = __esm({
  "src/domains/state/migrations/layout-v3.ts"() {
    fs8 = __toESM(require("node:fs"));
    path12 = __toESM(require("node:path"));
    init_kernel();
    LAYOUT_V3_TABLE = deepFreeze({
      "guild.yaml": "durable",
      "storage-layout.json": "durable",
      "settings.json": "durable",
      "adoption-manifest.json": "durable",
      config: "durable",
      agents: "durable",
      skills: "durable",
      tools: "durable",
      teams: "durable",
      team: "durable",
      graphs: "durable",
      components: "durable",
      wiki: "durable",
      memory: "durable",
      knowledge: "durable",
      programs: "durable",
      initiatives: "durable",
      runs: "durable",
      spec: "durable",
      plan: "durable",
      prd: "durable",
      context: "durable",
      reflections: "durable",
      evolve: "durable",
      artifacts: "durable",
      raw: "durable",
      feedback: "durable",
      init: "durable",
      indexes: "derived",
      "index.sqlite": "derived",
      hosts: "derived",
      "current-run-id": "derived",
      analysis: "frozen",
      recommendations: "frozen",
      loops: "retired",
      workflows: "retired",
      "workspace.json": "workspace",
      workspace: "workspace",
      "workspace-knowledge": "workspace"
    });
    STANDARD_WIKI_DIRS = deepFreeze([
      "context",
      "standards",
      "products",
      "entities",
      "concepts",
      "decisions",
      "sources",
      "_archive"
    ]);
    WIKI_TYPE_MAP_SCHEMA = "guild.wiki_types.v1";
  }
});

// src/domains/state/migrations/upgrade-steps-v3.ts
function rel(ctx, abs) {
  return path13.relative(ctx.root, abs).split(path13.sep).join("/");
}
function readIfFile(abs) {
  const st = lstatSafe(abs);
  if (!st || !st.isFile()) return null;
  try {
    return fs9.readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}
function liveHome(ctx, name) {
  if (name === "indexes") return knowledgeIndexesDir(ctx.root);
  if (name === "hosts") return ctx.storage.cache("hosts");
  return null;
}
function hasEntries(dir) {
  return readdirSafe(dir).length > 0;
}
function copyMissing(src, dest) {
  for (const name of readdirSafe(src)) {
    const from = path13.join(src, name);
    const to = path13.join(dest, name);
    const st = lstatSafe(from);
    if (!st) continue;
    if (st.isDirectory()) copyMissing(from, to);
    else if (st.isFile() && !lstatSafe(to)) {
      fs9.mkdirSync(path13.dirname(to), { recursive: true });
      fs9.copyFileSync(from, to);
    }
  }
}
function isRecallStub(text) {
  try {
    const doc = JSON.parse(text);
    if (doc === null || typeof doc !== "object" || Array.isArray(doc)) return false;
    const scalar2 = /* @__PURE__ */ new Set(["schema_version", "generated_by", "generated_at", "updated_at"]);
    return Object.entries(doc).every(
      ([k, v]) => scalar2.has(k) || Array.isArray(v) && v.length === 0 || v !== null && typeof v === "object" && Object.keys(v).length === 0
    );
  } catch {
    return false;
  }
}
function layoutV3Violations(guildDir, policyBlockNames = []) {
  const errors = [];
  for (const name of ["indexes", "index.sqlite", "hosts", "current-run-id", "runs/current-run-id"]) {
    if (lstatSafe(path13.join(guildDir, name))) errors.push(`${GUILD_DIR_NAME}/${name} is derived and still present`);
  }
  for (const name of ["loops", "workflows", LEGACY_VERSION_TREE]) {
    if (lstatSafe(path13.join(guildDir, name))) errors.push(`${GUILD_DIR_NAME}/${name}/ is retired and still present`);
  }
  if (!lstatSafe(path13.join(guildDir, "tools"))?.isDirectory()) errors.push(`${GUILD_DIR_NAME}/tools/ is missing`);
  for (const d of unmappedWikiDirs(guildDir)) errors.push(`wiki/${d}/ is neither a standard type folder nor in the type map`);
  if (policyBlockNames.length > 0) {
    let doc = {};
    try {
      doc = JSON.parse(fs9.readFileSync(path13.join(guildDir, "settings.json"), "utf8"));
    } catch {
      doc = {};
    }
    for (const k of policyBlockNames) if (!(k in doc)) errors.push(`settings.json has no ${k} block`);
  }
  return errors;
}
var fs9, path13, unknownReport, LEGACY_LEFTOVERS_STEP, legacyIndexLeftovers, scaffoldPrune, RUN_SENTINELS, runIndex, toolsDir, wikiTypes, policyBlocks, validate, V3_STEPS;
var init_upgrade_steps_v3 = __esm({
  "src/domains/state/migrations/upgrade-steps-v3.ts"() {
    fs9 = __toESM(require("node:fs"));
    path13 = __toESM(require("node:path"));
    init_storage_indexes();
    init_storage_fs();
    init_layout_v3();
    init_upgrade_steps();
    init_storage_roots();
    unknownReport = {
      id: "v3-unknown-report",
      cls: "report",
      layout: 3,
      source: "layout 3 table",
      affects: [],
      apply(ctx) {
        const notes = [];
        const unknown = unknownV3Entries(ctx.guildDir, [LEGACY_VERSION_TREE]);
        if (unknown.length > 0) notes.push(`unclassified (operator classifies; never moved): ${unknown.join(", ")}`);
        return { status: "skipped", detail: notes.length > 0 ? notes.join("; ") : "every entry is in the layout 3 table", paths: [] };
      }
    };
    LEGACY_LEFTOVERS_STEP = "v3-legacy-index-leftovers";
    legacyIndexLeftovers = {
      id: LEGACY_LEFTOVERS_STEP,
      cls: "safe-local",
      layout: 3,
      source: "layout 3 table (caches-out targets on a root stamped 2)",
      affects: [],
      apply(ctx) {
        const found = [];
        for (const name of ["indexes", "index.sqlite", "hosts"]) {
          const abs = path13.join(ctx.guildDir, name);
          if (!lstatSafe(abs)) continue;
          const home = liveHome(ctx, name);
          found.push({ name, abs, home, live: home === null || hasEntries(home) });
        }
        if (found.length === 0) return { status: "skipped", detail: `no index, sqlite or hosts copy left under ${GUILD_DIR_NAME}`, paths: [] };
        const describe = found.map((f) => `${GUILD_DIR_NAME}/${f.name} (${f.home === null ? "retired" : f.live ? "cache root holds the live data" : "moved to the cache root first"})`).join(", ");
        const paths = found.map((f) => rel(ctx, f.abs));
        if (ctx.dryRun) return { status: "completed", detail: `would remove after confirmation: ${describe}`, paths };
        if (!(ctx.confirmed ?? []).includes(LEGACY_LEFTOVERS_STEP)) {
          return {
            status: "blocked_confirm",
            detail: `derived copies still under .guild: ${describe}`,
            paths,
            question: `${LEGACY_LEFTOVERS_STEP} will remove ${describe}. These are rebuildable caches. Confirm with: guild config migrate --mode=migrate --confirm=${LEGACY_LEFTOVERS_STEP}`
          };
        }
        for (const f of found) {
          const st = lstatSafe(f.abs);
          if (st?.isDirectory()) {
            if (f.home !== null && !f.live) copyMissing(f.abs, f.home);
            removeContainedTree(f.abs, ctx.guildDir);
          } else {
            fs9.rmSync(f.abs, { force: true });
          }
        }
        return { status: "completed", detail: `removed ${describe}`, paths };
      }
    };
    scaffoldPrune = {
      id: "v3-scaffold-prune",
      cls: "safe-local",
      layout: 3,
      source: "layout 3 table",
      affects: [],
      apply(ctx) {
        const removed = [];
        const kept = [];
        for (const sub of [["knowledge", "graph"], ["knowledge", "indexes"]]) {
          const abs = path13.join(ctx.guildDir, ...sub);
          if (!isContainedRealDir(abs, ctx.guildDir)) continue;
          if (readdirSafe(abs).length > 0) {
            kept.push(`${rel(ctx, abs)} (not empty)`);
            continue;
          }
          if (!ctx.dryRun) removeContainedEmptyDir(abs, ctx.guildDir);
          removed.push(rel(ctx, abs));
        }
        const recall2 = path13.join(ctx.guildDir, "memory", "recall-index.json");
        const text = readIfFile(recall2);
        if (text !== null) {
          if (isRecallStub(text)) {
            if (!ctx.dryRun) fs9.rmSync(recall2, { force: true });
            removed.push(rel(ctx, recall2));
          } else kept.push(`${rel(ctx, recall2)} (edited)`);
        }
        if (removed.length === 0) {
          return { status: "skipped", detail: kept.length > 0 ? `kept: ${kept.join(", ")}` : "no init stub left", paths: [] };
        }
        return { status: "completed", detail: `${ctx.dryRun ? "would remove" : "removed"} ${removed.join(", ")}${kept.length > 0 ? `; kept ${kept.join(", ")}` : ""}`, paths: removed };
      }
    };
    RUN_SENTINELS = Object.freeze(["current-run-id", "runs/current-run-id"]);
    runIndex = {
      id: "v3-run-index",
      cls: "durable",
      layout: 3,
      source: "layout 3 table (runs/)",
      affects: [`${GUILD_DIR_NAME}/current-run-id`, `${GUILD_DIR_NAME}/runs/current-run-id`],
      apply(ctx) {
        const sentinels = RUN_SENTINELS.map((r) => path13.join(ctx.guildDir, r)).filter((abs) => lstatSafe(abs)?.isFile());
        const provider = ctx.runIndex;
        const pending = provider ? provider.pending(ctx.root) : [];
        if (sentinels.length === 0 && pending.length === 0) {
          return { status: "skipped", detail: provider ? "run index matches the run files; no sentinel" : "no run index provider; no sentinel", paths: [] };
        }
        const paths = sentinels.map((abs) => rel(ctx, abs));
        if (ctx.dryRun) {
          return { status: "completed", detail: `would index ${pending.length} run(s) and remove ${sentinels.length} sentinel(s)`, paths };
        }
        const result2 = provider ? provider.rebuild(ctx.root) : { written: [], legacy: [] };
        for (const abs of sentinels) fs9.rmSync(abs, { force: true });
        return {
          status: "completed",
          detail: `indexed ${result2.written.length} run(s), ${result2.legacy.length} record-less run(s) classed legacy, removed ${sentinels.length} sentinel(s); run files not rewritten`,
          paths
        };
      }
    };
    toolsDir = {
      id: "v3-tools-dir",
      cls: "durable",
      layout: 3,
      source: "layout 3 table (tools/)",
      affects: [`${GUILD_DIR_NAME}/tools`],
      apply(ctx) {
        const abs = path13.join(ctx.guildDir, "tools");
        if (lstatSafe(abs)?.isDirectory()) return { status: "skipped", detail: "tools/ exists", paths: [] };
        if (!ctx.dryRun) fs9.mkdirSync(abs, { recursive: true });
        return { status: "completed", detail: ctx.dryRun ? "would create tools/" : "created tools/", paths: [rel(ctx, abs)] };
      }
    };
    wikiTypes = {
      id: "v3-wiki-types",
      cls: "durable",
      layout: 3,
      source: "layout 3 table (wiki/)",
      affects: [`${GUILD_DIR_NAME}/config/wiki-types.json`],
      apply(ctx) {
        const missing = unmappedWikiDirs(ctx.guildDir);
        if (missing.length === 0) return { status: "skipped", detail: "every wiki folder is a standard type or recorded", paths: [] };
        const file = wikiTypeMapPath(ctx.guildDir);
        const folders = [.../* @__PURE__ */ new Set([...readWikiTypeMap(ctx.guildDir), ...missing])].sort();
        if (!ctx.dryRun) {
          fs9.mkdirSync(path13.dirname(file), { recursive: true });
          fs9.writeFileSync(file, `${JSON.stringify({ schema_version: WIKI_TYPE_MAP_SCHEMA, folders }, null, 2)}
`, "utf8");
        }
        return { status: "completed", detail: `${ctx.dryRun ? "would record" : "recorded"} wiki folder(s) ${missing.join(", ")} in the type map; nothing moved`, paths: [rel(ctx, file)] };
      }
    };
    policyBlocks = {
      id: "v3-policy-blocks",
      cls: "durable",
      layout: 3,
      source: "layout 3 table (settings.json)",
      affects: [`${GUILD_DIR_NAME}/settings.json`],
      apply(ctx) {
        const blocks = ctx.policyBlocks;
        if (!blocks || Object.keys(blocks).length === 0) return { status: "skipped", detail: "no policy defaults provided", paths: [] };
        const file = path13.join(ctx.guildDir, "settings.json");
        const text = readIfFile(file);
        let doc = {};
        if (text !== null) {
          try {
            const parsed = JSON.parse(text);
            if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
            doc = parsed;
          } catch (e) {
            return { status: "failed", detail: `settings.json does not parse as an object: ${e.message}`, paths: [rel(ctx, file)] };
          }
        }
        const added = Object.keys(blocks).filter((k) => !(k in doc));
        if (added.length === 0) return { status: "skipped", detail: `policy blocks present: ${Object.keys(blocks).join(", ")}`, paths: [] };
        if (!ctx.dryRun) {
          const next = { ...doc };
          for (const k of added) next[k] = blocks[k];
          fs9.writeFileSync(file, `${JSON.stringify(next, null, 2)}
`, "utf8");
        }
        return { status: "completed", detail: `${ctx.dryRun ? "would add" : "added"} policy block(s) ${added.join(", ")} with defaults`, paths: [rel(ctx, file)] };
      }
    };
    validate = {
      id: "v3-validate",
      cls: "gate",
      layout: 3,
      source: "layout 3 table",
      affects: [],
      apply(ctx) {
        if (ctx.dryRun) return { status: "skipped", detail: "checks the tree against the layout 3 table on migrate", paths: [] };
        const errors = layoutV3Violations(ctx.guildDir, Object.keys(ctx.policyBlocks ?? {}));
        if (errors.length > 0) return { status: "failed", detail: errors.join("; "), paths: [] };
        return { status: "skipped", detail: "every path matches the layout 3 table", paths: [] };
      }
    };
    V3_STEPS = Object.freeze([
      unknownReport,
      legacyIndexLeftovers,
      scaffoldPrune,
      runIndex,
      toolsDir,
      wikiTypes,
      policyBlocks,
      validate
    ]);
  }
});

// src/domains/state/migrations/upgrade-steps.ts
function classifyPath(relToGuild) {
  const rel3 = relToGuild.split(path14.sep).join("/");
  return DERIVED_PATTERNS.some((re) => re.test(rel3)) ? "derived" : "durable";
}
function rel2(ctx, abs) {
  return path14.relative(ctx.root, abs).split(path14.sep).join("/");
}
function knowledgeDir(ctx, ...segments) {
  const scope = ctx.storage.project ?? ctx.storage.workspace;
  if (!scope) throw new Error("root owns no durable scope: cannot name the knowledge tree");
  return scope.knowledge(...segments);
}
function readIfFile2(abs) {
  const st = lstatSafe(abs);
  if (!st || !st.isFile()) return null;
  try {
    return fs10.readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}
function writeFile(ctx, abs, text) {
  if (ctx.dryRun) return;
  fs10.mkdirSync(path14.dirname(abs), { recursive: true });
  fs10.writeFileSync(abs, text, "utf8");
}
function sha256(text) {
  return crypto3.createHash("sha256").update(text).digest("hex");
}
function filesUnder(dir, out = []) {
  for (const name of readdirSafe(dir)) {
    const abs = path14.join(dir, name);
    const st = lstatSafe(abs);
    if (!st) continue;
    if (st.isDirectory()) filesUnder(abs, out);
    else if (st.isFile()) out.push(abs);
  }
  return out;
}
function setByPath(target, dotted, value) {
  const parts = dotted.split(".");
  let node = target;
  for (const seg of parts.slice(0, -1)) {
    const next = node[seg];
    if (typeof next !== "object" || next === null || Array.isArray(next)) node[seg] = {};
    node = node[seg];
  }
  node[parts[parts.length - 1]] = value;
}
function getByPath(source, dotted) {
  let node = source;
  for (const seg of dotted.split(".")) {
    if (typeof node !== "object" || node === null) return void 0;
    node = node[seg];
  }
  return node;
}
function flatten(value, prefix = "", out = {}) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    if (prefix) out[prefix] = value;
    return out;
  }
  for (const [k, v] of Object.entries(value)) {
    flatten(v, prefix ? `${prefix}.${k}` : k, out);
  }
  return out;
}
function isPlainScalar(v) {
  return typeof v === "string" || typeof v === "number" || typeof v === "boolean";
}
function isIdentityEntry(key, raw, parsed, cfg) {
  const isDate = parsed instanceof Date || raw !== void 0 && TIMESTAMP_RE.test(raw);
  const text = raw !== void 0 ? raw : isPlainScalar(parsed) ? String(parsed) : void 0;
  const scalar2 = raw !== void 0 ? raw !== "" : isPlainScalar(parsed) && String(parsed) !== "";
  if (!scalar2) return false;
  if (text !== void 0 && text.includes("\n")) return false;
  if (PINNED_KEYS.test(key)) return true;
  if (isDate || text === void 0) return cfg.findHostIdentity(key, "") !== null;
  return cfg.findHostIdentity(key, text) !== null;
}
function expectedAfterStrip(node, cfg) {
  if (Array.isArray(node)) {
    const out2 = [];
    for (const item of node) {
      const wasNonEmptyMapping = isPlainObject(item) && Object.keys(item).length > 0;
      const next = expectedAfterStrip(item, cfg);
      if (wasNonEmptyMapping && isPlainObject(next) && Object.keys(next).length === 0) continue;
      out2.push(next);
    }
    return out2;
  }
  if (!isPlainObject(node)) return node;
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (isIdentityEntry(key, void 0, value, cfg)) continue;
    out[key] = expectedAfterStrip(value, cfg);
  }
  return out;
}
function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);
}
function sameData(a, b) {
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => sameData(item, b[i]));
  }
  if (isPlainObject(a) || isPlainObject(b)) {
    if (!isPlainObject(a) || !isPlainObject(b)) return false;
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every(
      (k) => kb.includes(k) && sameData(a[k], b[k])
    );
  }
  return a === b;
}
function splitInlineValue(rawValue) {
  if (rawValue.trimStart().startsWith("#")) return { value: "", comment: rawValue.trim() };
  const quote = /^["']/.exec(rawValue.trimStart());
  if (quote) {
    const text = rawValue.trimStart();
    const q = text[0];
    let i = 1;
    while (i < text.length) {
      if (q === '"' && text[i] === "\\") i += 2;
      else if (q === "'" && text[i] === "'" && text[i + 1] === "'") i += 2;
      else if (text[i] === q) break;
      else i += 1;
    }
    const rest = text.slice(i + 1).trim();
    return { value: text.slice(1, i), comment: rest.startsWith("#") ? rest : null };
  }
  const hash2 = rawValue.search(/[ \t]#/);
  if (hash2 >= 0) return { value: rawValue.slice(0, hash2).trim(), comment: rawValue.slice(hash2 + 1).trim() };
  return { value: rawValue.trim(), comment: null };
}
function scanLines(lines) {
  const scan = [];
  const protectedLines = /* @__PURE__ */ new Set();
  let pending = null;
  let contentIndent = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const blank = line.trim() === "";
    const indent = line.length - line.trimStart().length;
    if (pending !== null || contentIndent !== null) {
      if (blank) {
        protectedLines.add(i);
        continue;
      }
      if (contentIndent === null) {
        const base = pending.base;
        const resolved = pending.explicit !== null ? base + pending.explicit : indent;
        if (resolved <= base) {
          pending = null;
        } else {
          contentIndent = resolved;
          pending = null;
          if (indent >= contentIndent) {
            protectedLines.add(i);
            continue;
          }
          contentIndent = null;
        }
      } else if (indent >= contentIndent) {
        protectedLines.add(i);
        continue;
      } else {
        contentIndent = null;
      }
    }
    if (blank || /^\s*#/.test(line)) continue;
    const m = MAP_ENTRY.exec(line);
    if (!m) continue;
    const [, pad, dash, dashGap, key, , rawValue] = m;
    const keyCol = pad.length + (dash ? 1 + (dashGap ?? "").length : 0);
    const header = BLOCK_SCALAR.exec(line);
    if (header) {
      pending = { base: keyCol, explicit: header[1] === "" ? null : Number(header[1]) };
      contentIndent = null;
    }
    const split = rawValue === void 0 ? null : splitInlineValue(rawValue);
    scan.push({
      idx: i,
      indent: pad.length,
      dash: dash === "-",
      keyCol,
      key: key.replace(/^["'](.*)["']$/, "$1"),
      value: split === null ? void 0 : split.value,
      comment: split === null ? null : split.comment,
      rawValue: rawValue ?? ""
    });
  }
  return { scan, protectedLines };
}
function commentsIn(text) {
  const lines = text.split("\n");
  const { protectedLines } = scanLines(lines);
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (protectedLines.has(i)) continue;
    const line = lines[i];
    if (/^\s*#/.test(line)) {
      out.push(line.trim());
      continue;
    }
    const m = MAP_ENTRY.exec(line);
    if (!m) continue;
    const rawValue = m[6];
    if (rawValue === void 0) continue;
    const { comment } = splitInlineValue(rawValue);
    if (comment !== null) out.push(comment);
  }
  return out.sort();
}
function stripHostIdentityFromYaml(text, cfg, commentsOf = commentsIn) {
  const yaml4 = loadYamlApi();
  let doc;
  try {
    doc = yaml4.load(text);
  } catch (e) {
    return { next: text, removed: [], parseError: e.message };
  }
  if (doc === null || doc === void 0 || typeof doc !== "object") {
    return { next: text, removed: [] };
  }
  const lines = text.split("\n");
  const { scan, protectedLines } = scanLines(lines);
  const removed = [];
  const deleted = /* @__PURE__ */ new Set();
  const rewritten = /* @__PURE__ */ new Map();
  const promotedItems = /* @__PURE__ */ new Set();
  const keptComments = /* @__PURE__ */ new Map();
  const block = (reason, line) => ({
    next: text,
    removed: [],
    blockReason: reason,
    blockLine: line === void 0 ? void 0 : line + 1
  });
  for (let n = 0; n < scan.length; n += 1) {
    const node = scan[n];
    if (node.key === null || node.value === void 0) continue;
    const flow = /^[[{]/.test(node.rawValue.trim());
    if (flow) {
      const pairs = node.rawValue.matchAll(/([A-Za-z_][\w.-]*)\s*:\s*([^,{}[\]]+)/g);
      for (const [, k, v] of pairs) {
        if (isIdentityEntry(k, v.trim(), void 0, cfg)) {
          return block(`flow-style mapping carries host/model identity (${k}: ${v.trim()})`, node.idx);
        }
      }
      continue;
    }
    if (!isIdentityEntry(node.key, node.value, void 0, cfg)) continue;
    if (/^\t| \t/.test(lines[node.idx]) || lines.some((l, i) => !protectedLines.has(i) && /^\t/.test(l))) {
      return block("tab-indented YAML cannot be edited by line", node.idx);
    }
    if (lines.some((l, i) => i > 0 && !protectedLines.has(i) && /^(---|\.\.\.)\s*$/.test(l))) {
      return block("multi-document YAML", node.idx);
    }
    const anchorAt = lines.findIndex((l, i) => !protectedLines.has(i) && /(^|\s)(<<:|[&*][A-Za-z_])/.test(l));
    if (anchorAt >= 0) return block("anchor or alias in the document", anchorAt);
    removed.push(`${node.key}: ${node.value}`);
    if (node.comment !== null) keptComments.set(node.idx, { indent: node.indent, text: node.comment });
    if (!node.dash) {
      deleted.add(node.idx);
      continue;
    }
    const body = [];
    for (let k = n + 1; k < scan.length; k += 1) {
      if (scan[k].indent <= node.indent) break;
      if (scan[k].indent === node.keyCol) body.push(scan[k].idx);
    }
    if (body.length === 0) {
      deleted.add(node.idx);
      continue;
    }
    const promote = body[0];
    promotedItems.add(node.idx);
    const promoted = lines[promote];
    if (promoted.length - promoted.trimStart().length !== node.keyCol) {
      return block("sequence item continuation is not at the key column", promote);
    }
    const dashGap = " ".repeat(node.keyCol - node.indent - 1);
    deleted.add(node.idx);
    rewritten.set(promote, `${" ".repeat(node.indent)}-${dashGap}${promoted.trimStart()}`);
  }
  if (removed.length === 0) return { next: text, removed: [] };
  for (let n = 0; n < scan.length; n += 1) {
    const parent = scan[n];
    if (parent.key === null || parent.value !== void 0 && parent.value !== "") continue;
    if (deleted.has(parent.idx) || rewritten.has(parent.idx)) continue;
    const direct = [];
    let childIndent = null;
    for (let k = n + 1; k < scan.length; k += 1) {
      const c = scan[k];
      if (c.indent < parent.indent) break;
      if (c.indent === parent.indent && !c.dash) break;
      if (childIndent === null) childIndent = c.indent;
      if (c.indent < childIndent) break;
      if (c.indent === childIndent) direct.push(c);
    }
    if (direct.length === 0) continue;
    if (!direct.every((c) => deleted.has(c.idx) && !promotedItems.has(c.idx))) continue;
    const empty = direct[0].dash ? "[]" : "{}";
    const moved = [];
    for (const child of direct) {
      const kept = keptComments.get(child.idx);
      if (kept === void 0) continue;
      moved.push(`${" ".repeat(parent.indent)}${kept.text}`);
      keptComments.delete(child.idx);
    }
    const parentLine = lines[parent.idx];
    const parentComment = parent.comment;
    const upToComment = parentComment === null ? "" : parentLine.slice(0, parentLine.lastIndexOf(parentComment));
    const head = parentComment === null ? parentLine.replace(/:\s*$/, "") : upToComment.replace(/[:\s]*$/, "");
    const tail = parentComment === null ? "" : `${/(\s*)$/.exec(upToComment)?.[1] ?? " "}${parentComment}`;
    rewritten.set(parent.idx, [...moved, `${head}: ${empty}${tail}`].join("\n"));
  }
  const next = lines.map((line, i) => {
    if (!deleted.has(i)) return rewritten.get(i) ?? line;
    const kept = keptComments.get(i);
    return kept === void 0 ? null : `${" ".repeat(kept.indent)}${kept.text}`;
  }).filter((line) => line !== null).join("\n");
  let after;
  try {
    after = yaml4.load(next);
  } catch (e) {
    return block(`the line edit produced unparseable YAML (${e.message})`);
  }
  if (!sameData(after, expectedAfterStrip(doc, cfg))) {
    return block("the line edit would change data other than the host/model identity");
  }
  const before = commentsOf(text);
  const afterComments = commentsOf(next);
  const pool = [...afterComments];
  const lost = [];
  for (const comment of before) {
    const at = pool.indexOf(comment);
    if (at < 0) lost.push(comment);
    else pool.splice(at, 1);
  }
  if (lost.length > 0) return { next: text, removed: [], lostComments: lost };
  return { next, removed };
}
function terminalRunStatus(runYaml) {
  let doc;
  try {
    doc = loadYamlApi().load(runYaml);
  } catch {
    return null;
  }
  if (doc === null || typeof doc !== "object" || Array.isArray(doc)) return null;
  const value = doc["status"];
  if (typeof value !== "string") return null;
  const status = value.trim().toLowerCase();
  return TERMINAL_STATUSES.includes(status) ? status : null;
}
function withRetiredTrees(steps) {
  const at = steps.findIndex((st) => st.id === "v3-run-index");
  return [...steps.slice(0, at), v3RetiredTrees, ...steps.slice(at)];
}
var crypto3, fs10, path14, KNOWLEDGE_PREFIX, DERIVED_PATTERNS, v1Content, settingsPolicySplit, PINNED_KEYS, TIMESTAMP_RE, BLOCK_SCALAR, MAP_ENTRY, ktd22Strip, CACHE_TARGETS, cachesOut, TERMINAL_STATUSES, closedRunReceipts, currentRunIdRetire, LEGACY_VERSION_TREE, skillVersionsDelete, AUTHORED_REGISTRIES, DERIVED_REGISTRIES, registryYamlRetire, RETIRED_TREES_STEP, RETIRED_TREES, v3RetiredTrees, glossaryCreate, UPGRADE_STEPS, UPGRADE_STEP_IDS;
var init_upgrade_steps = __esm({
  "src/domains/state/migrations/upgrade-steps.ts"() {
    crypto3 = __toESM(require("node:crypto"));
    fs10 = __toESM(require("node:fs"));
    path14 = __toESM(require("node:path"));
    init_upgrade_glossary();
    init_upgrade_steps_v3();
    init_storage_fs();
    init_storage_policy();
    init_kernel();
    init_storage_roots();
    KNOWLEDGE_PREFIX = `${GUILD_DIR_NAME}/${DURABLE_SUBTREES.knowledge}`;
    DERIVED_PATTERNS = Object.freeze([
      /^indexes(\/|$)/,
      /^index\.sqlite$/,
      /^hosts(\/|$)/,
      /^current-run-id$/,
      /^agents\/registry\.yaml$/,
      /^skills\/registry\.yaml$/,
      /^bus\/\.lock$/,
      /(^|\/)\.tmp-[^/]+$/
    ]);
    v1Content = {
      id: "v1-content",
      cls: "durable",
      layout: 2,
      source: "proposal \xA721.7",
      affects: [GUILD_DIR_NAME],
      apply(ctx) {
        if (!ctx.v1) {
          return {
            status: "skipped",
            detail: "no v1 converter provided by this entry point; legacy content left untouched",
            paths: []
          };
        }
        const r = ctx.v1({ root: ctx.root, dryRun: ctx.dryRun });
        const complaints = [r.error, ...r.warnings ?? []].filter((m) => typeof m === "string" && m !== "");
        if (complaints.length > 0 || r.action === "error" || r.action === "corrupt-blocked") {
          return {
            status: "failed",
            detail: `v1 converter reported ${complaints.length || 1} problem(s): ${complaints.join("; ") || r.action}`,
            paths: []
          };
        }
        if (r.classification === "v2" || r.classification === "none" || r.action === "v2-noop" || r.action === "none") {
          return { status: "skipped", detail: `v1 converter: ${r.classification}/${r.action} \u2014 nothing to convert`, paths: [] };
        }
        return {
          status: "completed",
          detail: `v1 converter: ${r.classification}/${r.action}, ${r.changed} artifact(s)`,
          paths: [GUILD_DIR_NAME]
        };
      }
    };
    settingsPolicySplit = {
      id: "settings-policy-split",
      cls: "durable",
      layout: 2,
      source: "proposal \xA721.6",
      affects: [`${GUILD_DIR_NAME}/settings.json`, `${GUILD_DIR_NAME}/config`],
      apply(ctx) {
        const legacy = readIfFile2(path14.join(ctx.guildDir, "settings.json"));
        if (legacy === null) return { status: "skipped", detail: `no ${GUILD_DIR_NAME}/settings.json to split`, paths: [] };
        let parsed;
        try {
          parsed = JSON.parse(legacy);
        } catch {
          return { status: "skipped", detail: `${GUILD_DIR_NAME}/settings.json is not parseable JSON \u2014 preserved, not split`, paths: [] };
        }
        if (!ctx.policy) {
          return { status: "failed", detail: "no policy classifier injected; settings.json left unsplit", paths: [] };
        }
        const cfg = ctx.policy;
        const flat = flatten(parsed);
        const policy = {};
        let dropped = 0;
        for (const [key, value] of Object.entries(flat)) {
          const canonical = cfg.canonicalPolicyKey(key);
          if (!cfg.isPolicyKey(canonical)) {
            dropped += 1;
            continue;
          }
          if (cfg.findHostIdentity(canonical, value) !== null) {
            dropped += 1;
            continue;
          }
          setByPath(policy, canonical, value);
        }
        const targets = [];
        if (ctx.storage.project) targets.push(ctx.storage.project.config());
        if (ctx.storage.workspace) targets.push(ctx.storage.workspace.config());
        if (targets.length === 0) return { status: "skipped", detail: "root owns no durable config scope", paths: [] };
        const written = [];
        for (const target of targets) {
          const existing = readIfFile2(target);
          let base = {};
          if (existing !== null) {
            try {
              const value = JSON.parse(existing);
              if (value === null || typeof value !== "object" || Array.isArray(value)) {
                throw new Error("top level is not a JSON object");
              }
              base = value;
            } catch (e) {
              const where = rel2(ctx, target);
              return {
                status: "blocked_confirm",
                detail: `${where} is not parseable JSON (${e.message}) \u2014 left byte-identical, not replaced`,
                paths: [where],
                question: `settings-policy-split cannot read ${where}: ${e.message}. Fix or remove that file, then re-run the upgrade. Replace it with a fresh policy file?`
              };
            }
          }
          let added = 0;
          for (const [key, value] of Object.entries(flatten(policy))) {
            if (getByPath(base, key) !== void 0) continue;
            setByPath(base, key, value);
            added += 1;
          }
          if (added === 0) continue;
          writeFile(ctx, target, `${JSON.stringify(base, null, 2)}
`);
          written.push(rel2(ctx, target));
        }
        if (written.length === 0) {
          return { status: "skipped", detail: "policy keys already present in every scoped config file", paths: [] };
        }
        return {
          status: "completed",
          detail: `split ${Object.keys(flatten(policy)).length} policy key(s) into ${written.join(" + ")}` + (dropped > 0 ? `; ${dropped} non-policy/inventory key(s) not transferred (KTD22)` : "") + (written.length === 2 ? "; hybrid root \u2014 the legacy dual-role file was split into both scopes" : ""),
          paths: written
        };
      }
    };
    PINNED_KEYS = /^(host|host_id|host_family|model|model_id|model_name|models)$/;
    TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}([Tt ].*)?$/;
    BLOCK_SCALAR = /:\s*[|>]([0-9]?)[+-]?\s*(#.*)?$/;
    MAP_ENTRY = /^(\s*)(?:(-)(\s+))?("[^"]*"|'[^']*'|[^\s#][^:]*?):(?:(\s+)(.*))?$/;
    ktd22Strip = {
      id: "ktd22-host-identity-strip",
      cls: "durable",
      layout: 2,
      source: "KTD22 / R38",
      affects: [`${GUILD_DIR_NAME}/initiatives`, `${GUILD_DIR_NAME}/team`, `${GUILD_DIR_NAME}/teams`],
      apply(ctx) {
        if (!ctx.policy) {
          return { status: "failed", detail: "no policy classifier injected; host/model pins left in place", paths: [] };
        }
        const cfg = ctx.policy;
        const roots = ["initiatives", "team", "teams"].map((d) => path14.join(ctx.guildDir, d));
        const touched = [];
        let removedTotal = 0;
        for (const dir of roots) {
          if (!isContainedRealDir(dir, ctx.guildDir)) continue;
          for (const abs of filesUnder(dir)) {
            if (!/\.ya?ml$/.test(abs)) continue;
            const text = readIfFile2(abs);
            if (text === null) continue;
            const { next, removed, parseError, blockReason, blockLine, lostComments } = stripHostIdentityFromYaml(text, cfg);
            if (parseError !== void 0) {
              const where = rel2(ctx, abs);
              return {
                status: "blocked_confirm",
                detail: `${where} is not parseable YAML (${parseError}) \u2014 left byte-identical, not rewritten`,
                paths: [where],
                question: `ktd22-host-identity-strip cannot parse ${where}: ${parseError}. Fix that file, then re-run the upgrade. Skip it and continue?`
              };
            }
            if (lostComments !== void 0 && lostComments.length > 0) {
              return {
                status: "failed",
                detail: `${rel2(ctx, abs)}: the strip would drop ${lostComments.length} comment(s) (${lostComments.join(" / ")}) \u2014 nothing was written`,
                paths: [rel2(ctx, abs)]
              };
            }
            if (blockReason !== void 0) {
              const where = blockLine === void 0 ? rel2(ctx, abs) : `${rel2(ctx, abs)}:${blockLine}`;
              return {
                status: "blocked_confirm",
                detail: `${where} carries host/model identity this step cannot remove by line (${blockReason}) \u2014 left byte-identical`,
                paths: [rel2(ctx, abs)],
                question: `ktd22-host-identity-strip cannot safely edit ${where}: ${blockReason}. Remove the host/model identity there by hand, then re-run the upgrade. Skip it and continue?`
              };
            }
            if (removed.length === 0) continue;
            writeFile(ctx, abs, next);
            touched.push(rel2(ctx, abs));
            removedTotal += removed.length;
          }
        }
        if (touched.length === 0) {
          return { status: "skipped", detail: "no host or model identity pinned in durable initiative/team files", paths: [] };
        }
        return {
          status: "completed",
          detail: `stripped ${removedTotal} host/model pin(s) from ${touched.length} durable file(s)`,
          paths: touched
        };
      }
    };
    CACHE_TARGETS = Object.freeze(["indexes", "index.sqlite", "hosts"]);
    cachesOut = {
      id: "caches-out",
      cls: "safe-local",
      layout: 2,
      source: "proposal \xA721.11",
      affects: [],
      apply(ctx) {
        const removed = [];
        for (const name of CACHE_TARGETS) {
          const abs = path14.join(ctx.guildDir, name);
          const st = lstatSafe(abs);
          if (!st) continue;
          if (classifyPath(name) !== "derived") {
            return {
              status: "blocked_confirm",
              detail: `refusing to remove non-derived path ${GUILD_DIR_NAME}/${name}`,
              paths: [rel2(ctx, abs)],
              question: `caches-out wants to delete ${GUILD_DIR_NAME}/${name}, which is not classified derived. Delete it?`
            };
          }
          if (ctx.dryRun) {
            removed.push(rel2(ctx, abs));
            continue;
          }
          if (st.isDirectory()) {
            if (removeContainedTree(abs, ctx.guildDir) !== null) removed.push(rel2(ctx, abs));
          } else {
            fs10.rmSync(abs, { force: true });
            removed.push(rel2(ctx, abs));
          }
        }
        if (removed.length === 0) return { status: "skipped", detail: `no derived cache left under ${GUILD_DIR_NAME}`, paths: [] };
        return {
          status: "completed",
          detail: `removed ${removed.length} derived cache path(s); V2 rebuilds them on the platform cache root`,
          paths: removed
        };
      }
    };
    TERMINAL_STATUSES = Object.freeze([
      "closed",
      "complete",
      "completed",
      "done",
      "failed",
      "aborted",
      "cancelled",
      "canceled"
    ]);
    closedRunReceipts = {
      id: "closed-run-receipts",
      cls: "durable",
      layout: 2,
      source: "proposal \xA721.10",
      affects: [`${GUILD_DIR_NAME}/runs`],
      apply(ctx) {
        const runsDir = path14.join(ctx.guildDir, "runs");
        if (!isContainedRealDir(runsDir, ctx.guildDir)) {
          return { status: "skipped", detail: `no ${GUILD_DIR_NAME}/runs tree`, paths: [] };
        }
        const written = [];
        let open = 0;
        for (const name of readdirSafe(runsDir)) {
          if (name.startsWith("_")) continue;
          const runDir2 = path14.join(runsDir, name);
          if (!isContainedRealDir(runDir2, ctx.guildDir)) continue;
          const receipt = path14.join(runDir2, "receipt.json");
          if (lstatSafe(receipt)) continue;
          const runYaml = readIfFile2(path14.join(runDir2, "run.yaml"));
          if (runYaml === null) continue;
          const status = terminalRunStatus(runYaml);
          if (status === null) {
            open += 1;
            continue;
          }
          writeFile(
            ctx,
            receipt,
            `${JSON.stringify(
              {
                schema_version: "guild.run_receipt.v1",
                run_id: name,
                status,
                source: "layout-upgrade",
                generated_at: ctx.now()
              },
              null,
              2
            )}
`
          );
          written.push(rel2(ctx, receipt));
        }
        if (written.length === 0) {
          return {
            status: "skipped",
            detail: `every legacy run already has a receipt or is not terminal (${open} left open)`,
            paths: []
          };
        }
        return {
          status: "completed",
          detail: `wrote ${written.length} run receipt(s); ${open} non-terminal run(s) left untouched (never falsely closed)`,
          paths: written
        };
      }
    };
    currentRunIdRetire = {
      id: "current-run-id-retire",
      cls: "safe-local",
      layout: 2,
      source: "proposal \xA721.10",
      affects: [],
      apply(ctx) {
        const abs = path14.join(ctx.guildDir, "current-run-id");
        const text = readIfFile2(abs);
        if (text === null) return { status: "skipped", detail: "no current-run-id sentinel", paths: [] };
        const captured = text.trim();
        if (classifyPath("current-run-id") !== "derived") {
          return {
            status: "blocked_confirm",
            detail: "current-run-id is not classified derived",
            paths: [rel2(ctx, abs)],
            question: `current-run-id-retire wants to delete ${GUILD_DIR_NAME}/current-run-id. Delete it?`
          };
        }
        if (!ctx.dryRun) fs10.rmSync(abs, { force: true });
        return {
          status: "completed",
          detail: `captured run binding "${captured}" and retired the singleton sentinel; V2 writers never recreate it`,
          paths: [rel2(ctx, abs)]
        };
      }
    };
    LEGACY_VERSION_TREE = "skill-versions";
    skillVersionsDelete = {
      id: "skill-versions-delete",
      cls: "safe-local",
      layout: 2,
      source: "proposal \xA721.12 / R60",
      affects: [],
      apply(ctx) {
        const dir = path14.join(ctx.guildDir, LEGACY_VERSION_TREE);
        if (!isContainedRealDir(dir, ctx.guildDir)) {
          return { status: "skipped", detail: `no leftover ${LEGACY_VERSION_TREE} tree`, paths: [] };
        }
        const snapshots = filesUnder(dir);
        if (snapshots.length === 0) {
          if (!ctx.dryRun) removeContainedTree(dir, ctx.guildDir);
          return { status: "completed", detail: `removed the empty ${LEGACY_VERSION_TREE} tree`, paths: [rel2(ctx, dir)] };
        }
        const live = /* @__PURE__ */ new Set();
        const skillsDir = path14.join(ctx.guildDir, "skills");
        if (isContainedRealDir(skillsDir, ctx.guildDir)) {
          for (const abs of filesUnder(skillsDir)) {
            const text = readIfFile2(abs);
            if (text !== null) live.add(sha256(text));
          }
        }
        const unique = snapshots.filter((abs) => {
          const text = readIfFile2(abs);
          return text === null || !live.has(sha256(text));
        });
        if (unique.length > 0) {
          return {
            status: "blocked_confirm",
            detail: `${unique.length} legacy snapshot(s) carry content no live skill body has`,
            paths: unique.slice(0, 10).map((abs) => rel2(ctx, abs)),
            question: `skill-versions-delete found ${unique.length} snapshot(s) under ${GUILD_DIR_NAME}/${LEGACY_VERSION_TREE}/ whose content is NOT in any live ${GUILD_DIR_NAME}/skills/** body, so they are not derived. Review them and either keep the tree or remove it yourself, then re-run \`config migrate --mode=migrate\`.`
          };
        }
        if (!ctx.dryRun) removeContainedTree(dir, ctx.guildDir);
        return {
          status: "completed",
          detail: `removed ${snapshots.length} redundant snapshot(s); every one matched a live skill body`,
          paths: [rel2(ctx, dir)]
        };
      }
    };
    AUTHORED_REGISTRIES = Object.freeze(["loops/registry.yaml", "workflows/registry.yaml"]);
    DERIVED_REGISTRIES = Object.freeze(["agents/registry.yaml", "skills/registry.yaml"]);
    registryYamlRetire = {
      id: "registry-yaml-retire",
      cls: "durable",
      layout: 2,
      source: "KTD56 / R68",
      affects: [`${GUILD_DIR_NAME}/loops`, `${GUILD_DIR_NAME}/workflows`, `${GUILD_DIR_NAME}/agents/registry.yaml`, `${GUILD_DIR_NAME}/skills/registry.yaml`],
      apply(ctx) {
        const changed = [];
        for (const relPath2 of DERIVED_REGISTRIES) {
          const abs = path14.join(ctx.guildDir, relPath2);
          if (!lstatSafe(abs)) continue;
          if (classifyPath(relPath2) !== "derived") continue;
          if (!ctx.dryRun) fs10.rmSync(abs, { force: true });
          changed.push(rel2(ctx, abs));
        }
        for (const relPath2 of AUTHORED_REGISTRIES) {
          const abs = path14.join(ctx.guildDir, relPath2);
          const text = readIfFile2(abs);
          if (text === null) continue;
          const target = path14.join(ctx.guildDir, "artifacts", "legacy", relPath2.replace("/", "-"));
          if (lstatSafe(target)) {
            if (readIfFile2(target) !== text) {
              return {
                status: "blocked_confirm",
                detail: `${GUILD_DIR_NAME}/${relPath2} differs from its preserved copy ${rel2(ctx, target)}`,
                paths: [rel2(ctx, abs), rel2(ctx, target)],
                question: `registry-yaml-retire found ${GUILD_DIR_NAME}/${relPath2} and a different preserved copy at ${rel2(ctx, target)}. Keep which one?`
              };
            }
            if (!ctx.dryRun) fs10.rmSync(abs, { force: true });
            changed.push(`${rel2(ctx, abs)} (already preserved at ${rel2(ctx, target)})`);
            continue;
          }
          writeFile(ctx, target, text);
          if (!ctx.dryRun) fs10.rmSync(abs, { force: true });
          changed.push(`${rel2(ctx, abs)} \u2192 ${rel2(ctx, target)}`);
        }
        if (changed.length === 0) {
          return { status: "skipped", detail: "no registry YAML left to retire", paths: [] };
        }
        return {
          status: "completed",
          detail: `retired ${changed.length} registry file(s); authored ones were preserved under artifacts/legacy/, not deleted`,
          paths: changed
        };
      }
    };
    RETIRED_TREES_STEP = "v3-retired-trees";
    RETIRED_TREES = Object.freeze(["loops", "workflows", LEGACY_VERSION_TREE]);
    v3RetiredTrees = {
      id: RETIRED_TREES_STEP,
      cls: "durable",
      layout: 3,
      source: "KTD48 / KTD56 (layout 3 table)",
      affects: RETIRED_TREES.map((t) => `${GUILD_DIR_NAME}/${t}`),
      apply(ctx) {
        const trees = RETIRED_TREES.map((t) => ({ name: t, abs: path14.join(ctx.guildDir, t) })).filter((t) => lstatSafe(t.abs));
        if (trees.length === 0) return { status: "skipped", detail: "no retired tree left", paths: [] };
        const live = /* @__PURE__ */ new Set();
        const skillsDir = path14.join(ctx.guildDir, "skills");
        if (isContainedRealDir(skillsDir, ctx.guildDir)) {
          for (const abs of filesUnder(skillsDir)) {
            const text = readIfFile2(abs);
            if (text !== null) live.add(sha256(text));
          }
        }
        const keep = [];
        let dropped = 0;
        for (const t of trees) {
          if (!isContainedRealDir(t.abs, ctx.guildDir)) {
            return {
              status: "blocked_confirm",
              detail: `${GUILD_DIR_NAME}/${t.name} is not a plain directory`,
              paths: [rel2(ctx, t.abs)],
              question: `${RETIRED_TREES_STEP} found ${GUILD_DIR_NAME}/${t.name} as a link or file. Remove or move it yourself, then re-run \`config migrate --mode=migrate\`.`
            };
          }
          for (const abs of filesUnder(t.abs)) {
            const text = readIfFile2(abs);
            if (text === null) continue;
            if (t.name === LEGACY_VERSION_TREE && live.has(sha256(text))) {
              dropped += 1;
              continue;
            }
            const relPath2 = path14.relative(t.abs, abs).split(path14.sep).join("-");
            const to = path14.join(ctx.guildDir, "artifacts", "legacy", `${t.name}-${relPath2}`);
            const existing = readIfFile2(to);
            if (existing !== null && existing !== text) {
              return {
                status: "blocked_confirm",
                detail: `${rel2(ctx, abs)} differs from its preserved copy ${rel2(ctx, to)}`,
                paths: [rel2(ctx, abs), rel2(ctx, to)],
                question: `${RETIRED_TREES_STEP} found ${rel2(ctx, abs)} and a different preserved copy at ${rel2(ctx, to)}. Keep which one?`
              };
            }
            if (existing === null) keep.push({ from: abs, to, text });
          }
        }
        for (const k of keep) writeFile(ctx, k.to, k.text);
        if (!ctx.dryRun) for (const t of trees) removeContainedTree(t.abs, ctx.guildDir);
        const names = trees.map((t) => `${GUILD_DIR_NAME}/${t.name}/`).join(", ");
        return {
          status: "completed",
          detail: `${ctx.dryRun ? "would remove" : "removed"} ${names}; ${keep.length} file(s) preserved under artifacts/legacy/, ${dropped} snapshot(s) matching a live skill body dropped`,
          paths: [...trees.map((t) => rel2(ctx, t.abs)), ...keep.map((k) => rel2(ctx, k.to))]
        };
      }
    };
    glossaryCreate = {
      id: "glossary-create",
      cls: "durable",
      layout: 2,
      source: "R80 / KTD70",
      // The KNOWLEDGE TREE, not just the file: a durable step must not write into a
      // tree whose tracked pages are dirty, even when its own target does not exist yet.
      affects: [KNOWLEDGE_PREFIX],
      apply(ctx) {
        const abs = knowledgeDir(ctx, "glossary.md");
        if (lstatSafe(abs)) {
          return {
            status: "skipped",
            detail: "project glossary already exists \u2014 feedstock never replaces it (R80)",
            paths: []
          };
        }
        writeFile(ctx, abs, GLOSSARY_FEEDSTOCK);
        return { status: "completed", detail: "created the root glossary page from plugin feedstock", paths: [rel2(ctx, abs)] };
      }
    };
    UPGRADE_STEPS = deepFreeze([
      v1Content,
      settingsPolicySplit,
      ktd22Strip,
      cachesOut,
      closedRunReceipts,
      currentRunIdRetire,
      skillVersionsDelete,
      registryYamlRetire,
      glossaryCreate,
      ...withRetiredTrees(V3_STEPS)
    ]);
    UPGRADE_STEP_IDS = Object.freeze(UPGRADE_STEPS.map((s) => s.id));
  }
});

// src/domains/state/migrations/upgrade-runner.ts
var init_upgrade_runner = __esm({
  "src/domains/state/migrations/upgrade-runner.ts"() {
    init_storage_layout();
    init_storage_roots();
    init_storage_fs();
    init_storage_policy();
    init_upgrade_journal();
    init_upgrade_steps();
  }
});

// src/domains/state/workspace/detect.ts
var init_detect = __esm({
  "src/domains/state/workspace/detect.ts"() {
    init_storage_roots();
    init_storage_indexes();
  }
});

// src/domains/state/workspace/federated-query.ts
var init_federated_query = __esm({
  "src/domains/state/workspace/federated-query.ts"() {
    init_storage_roots();
  }
});

// src/domains/state/workspace/promote-upstream.ts
var init_promote_upstream = __esm({
  "src/domains/state/workspace/promote-upstream.ts"() {
    init_storage_roots();
  }
});

// src/domains/state/workspace/write-manifest.ts
var init_write_manifest = __esm({
  "src/domains/state/workspace/write-manifest.ts"() {
    init_detect();
    init_atomic_write();
    init_storage_roots();
  }
});

// src/domains/state/io/process-liveness.ts
function currentHost() {
  return os2.hostname();
}
function currentProcessStartedAt() {
  return PROCESS_STARTED_AT;
}
function linuxBootTime() {
  if (linuxBootTimeMs !== void 0) return linuxBootTimeMs;
  try {
    const m = /^btime\s+(\d+)\s*$/m.exec(fs11.readFileSync("/proc/stat", "utf8"));
    linuxBootTimeMs = m ? Number(m[1]) * 1e3 : null;
  } catch {
    linuxBootTimeMs = null;
  }
  return linuxBootTimeMs;
}
function startProviderFor(platform = process.platform) {
  if (platform === "linux") return linuxStartProvider;
  if (platform === "win32") return windowsStartProvider;
  if (platform === "darwin" || platform === "freebsd" || platform === "openbsd" || platform === "sunos" || platform === "aix") {
    return psStartProvider;
  }
  return unknownStartProvider;
}
function processExists(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = err.code;
    if (code === "ESRCH") return false;
    if (code === "EPERM") return true;
    return null;
  }
}
function holderLiveness(holder, opts = {}) {
  if (!Number.isInteger(holder.pid) || holder.pid <= 0) return "unknown";
  if (typeof holder.host !== "string" || holder.host !== (opts.host ?? currentHost())) return "unknown";
  const exists = processExists(holder.pid);
  if (exists === false) return "dead";
  if (exists === null) return "unknown";
  const probe = (opts.provider ?? startProviderFor()).probe(holder.pid);
  if (probe === null || !Number.isFinite(holder.acquired_at)) return "unknown";
  if ("zombie" in probe) return "dead";
  return probe.started_at > holder.acquired_at + START_TIME_TOLERANCE_MS ? "dead" : "alive";
}
var import_node_child_process, fs11, os2, START_TIME_TOLERANCE_MS, PROCESS_STARTED_AT, linuxBootTimeMs, linuxStartProvider, psStartProvider, windowsStartProvider, unknownStartProvider;
var init_process_liveness = __esm({
  "src/domains/state/io/process-liveness.ts"() {
    import_node_child_process = require("node:child_process");
    fs11 = __toESM(require("node:fs"));
    os2 = __toESM(require("node:os"));
    START_TIME_TOLERANCE_MS = 2e3;
    PROCESS_STARTED_AT = Math.round(Date.now() - process.uptime() * 1e3);
    linuxStartProvider = {
      platform: "linux",
      probe(pid) {
        let stat;
        try {
          stat = fs11.readFileSync(`/proc/${pid}/stat`, "utf8");
        } catch {
          return null;
        }
        const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
        if (fields[0] === "Z" || fields[0] === "X") return { zombie: true };
        const ticks = Number(fields[19]);
        const boot = linuxBootTime();
        if (!Number.isFinite(ticks) || boot === null) return null;
        return { started_at: boot + Math.round(ticks / 100 * 1e3) };
      }
    };
    psStartProvider = {
      platform: "darwin",
      probe(pid) {
        const r = (0, import_node_child_process.spawnSync)("ps", ["-o", "stat=,lstart=", "-p", String(pid)], {
          encoding: "utf8",
          timeout: 2e3,
          env: { ...process.env, LC_ALL: "C", LANG: "C" }
        });
        if (r.status !== 0 || typeof r.stdout !== "string") return null;
        const text = r.stdout.trim().replace(/\s+/g, " ");
        if (text === "") return null;
        const space = text.indexOf(" ");
        if (space < 0) return null;
        if (text.startsWith("Z")) return { zombie: true };
        const ms = Date.parse(text.slice(space + 1));
        return Number.isFinite(ms) ? { started_at: ms } : null;
      }
    };
    windowsStartProvider = {
      platform: "win32",
      probe(pid) {
        const r = (0, import_node_child_process.spawnSync)(
          "powershell.exe",
          [
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            `(Get-Process -Id ${pid} -ErrorAction Stop).StartTime.ToUniversalTime().ToString('o')`
          ],
          { encoding: "utf8", timeout: 5e3, windowsHide: true }
        );
        if (r.status !== 0 || typeof r.stdout !== "string") return null;
        const ms = Date.parse(r.stdout.trim());
        return Number.isFinite(ms) ? { started_at: ms } : null;
      }
    };
    unknownStartProvider = {
      platform: "other",
      probe: () => null
    };
  }
});

// src/domains/state/storage/stable-lock.ts
function stableLockPath(runDir2) {
  return (0, import_node_path.join)(runDir2, "logs", ".lock");
}
function exclusionSentinelPath(runDir2) {
  return (0, import_node_path.join)(runDir2, "logs", ".lock.exclusion");
}
function breakFilePath(exclusionPath) {
  return `${exclusionPath}.break`;
}
function clearLockCommand(exclusionPath) {
  return `guild run-lock clear ${JSON.stringify(exclusionPath)}`;
}
function initStableLockfile(runDir2) {
  const path45 = stableLockPath(runDir2);
  (0, import_node_fs.mkdirSync)((0, import_node_path.dirname)(path45), { recursive: true });
  if ((0, import_node_fs.existsSync)(path45)) return;
  try {
    (0, import_node_fs.closeSync)((0, import_node_fs.openSync)(path45, "wx"));
  } catch (err) {
    if (err?.code !== "EEXIST") throw err;
  }
}
function newHolder() {
  return {
    schema_version: LOCK_HOLDER_SCHEMA,
    pid: process.pid,
    host: currentHost(),
    started_at: currentProcessStartedAt(),
    acquired_at: Date.now(),
    token: crypto4.randomBytes(12).toString("hex")
  };
}
function parseLockHolder(text) {
  let v;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (v === null || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v;
  if (o["schema_version"] !== LOCK_HOLDER_SCHEMA) return null;
  if (!Number.isInteger(o["pid"]) || o["pid"] <= 0) return null;
  if (typeof o["host"] !== "string" || o["host"] === "") return null;
  if (!Number.isFinite(o["started_at"]) || !Number.isFinite(o["acquired_at"])) return null;
  if (typeof o["token"] !== "string" || !/^[a-f0-9]{8,64}$/.test(o["token"])) return null;
  return {
    schema_version: LOCK_HOLDER_SCHEMA,
    pid: o["pid"],
    host: o["host"],
    started_at: o["started_at"],
    acquired_at: o["acquired_at"],
    token: o["token"]
  };
}
function readLockHolder(path45) {
  let text;
  try {
    text = (0, import_node_fs.readFileSync)(path45, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return { state: "absent" };
    throw err;
  }
  const holder = parseLockHolder(text);
  return holder ? { state: "held", holder } : { state: "no-identity", text };
}
function describeReason(reason, holder) {
  const who = holder ? `pid ${holder.pid} on ${holder.host}` : "an unidentified holder";
  switch (reason) {
    case "live-holder":
      return `held by live ${who}.`;
    case "unknown-holder":
      return `held by ${who} whose liveness cannot be determined.`;
    case "other-host":
      return `held by ${who}, another host.`;
    case "no-identity":
      return "the exclusion file carries no holder identity.";
    case "live-breaker":
      return `a dead holder is being cleared by live ${who}.`;
    case "stuck-breaker":
      return `a break file was left by ${who}, which is not alive.`;
  }
}
function createWithIdentity(path45, holder, faults) {
  (0, import_node_fs.mkdirSync)((0, import_node_path.dirname)(path45), { recursive: true });
  const body = JSON.stringify(holder) + "\n";
  const tmp = `${path45}.${holder.pid}.${holder.token}.tmp`;
  const fd = (0, import_node_fs.openSync)(tmp, "wx", 384);
  try {
    (0, import_node_fs.writeSync)(fd, body);
  } finally {
    (0, import_node_fs.closeSync)(fd);
  }
  try {
    (faults?.link ?? import_node_fs.linkSync)(tmp, path45);
    return true;
  } catch (err) {
    const code = err.code ?? "";
    if (code === "EEXIST") return false;
    if (!LINK_UNSUPPORTED.has(code)) throw err;
  } finally {
    try {
      (0, import_node_fs.unlinkSync)(tmp);
    } catch {
    }
  }
  let fd2;
  try {
    fd2 = (0, import_node_fs.openSync)(path45, "wx", 384);
  } catch (err) {
    if (err.code === "EEXIST") return false;
    throw err;
  }
  try {
    (0, import_node_fs.writeSync)(fd2, body);
  } finally {
    (0, import_node_fs.closeSync)(fd2);
  }
  return true;
}
function removeIfToken(path45, token) {
  const read = readLockHolder(path45);
  if (read.state !== "held" || read.holder.token !== token) return false;
  try {
    (0, import_node_fs.unlinkSync)(path45);
    return true;
  } catch {
    return false;
  }
}
function releaseExclusion(handle) {
  try {
    return removeIfToken(handle.path, handle.holder.token);
  } catch {
    return false;
  }
}
function judge(state, holder) {
  if (holder.host !== currentHost()) return "unknown";
  const seen = state.aliveSeen.get(holder.token);
  if (seen !== void 0 && Date.now() - seen < ALIVE_CACHE_MS && holderPidExists(holder.pid)) return "alive";
  const verdict = state.liveness(holder);
  if (verdict === "alive") state.aliveSeen.set(holder.token, Date.now());
  else state.aliveSeen.delete(holder.token);
  return verdict;
}
function holderPidExists(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}
function unknownReason(holder) {
  return holder.host === currentHost() ? "unknown-holder" : "other-host";
}
function breakDeadHolder(path45, dead, state) {
  const breakPath = breakFilePath(path45);
  const me = newHolder();
  if (!createWithIdentity(breakPath, me, state.faults)) {
    const b = readLockHolder(breakPath);
    if (b.state === "absent") return { kind: "retry" };
    if (b.state === "no-identity") return { kind: "wait", reason: "stuck-breaker", holder: null };
    return judge(state, b.holder) === "alive" ? { kind: "wait", reason: "live-breaker", holder: b.holder } : { kind: "wait", reason: "stuck-breaker", holder: b.holder };
  }
  try {
    state.faults?.whileBreakHeld?.();
    const again = readLockHolder(path45);
    if (again.state === "held" && again.holder.token === dead.token) {
      try {
        (0, import_node_fs.unlinkSync)(path45);
      } catch (err) {
        if (err.code !== "ENOENT") throw err;
      }
    }
  } finally {
    removeIfToken(breakPath, me.token);
  }
  return { kind: "retry" };
}
function attemptOnce(path45, state) {
  const me = newHolder();
  if (createWithIdentity(path45, me, state.faults)) return { kind: "held", handle: { path: path45, holder: me } };
  const read = readLockHolder(path45);
  if (read.state === "absent") return { kind: "retry" };
  if (read.state === "no-identity") return { kind: "wait", reason: "no-identity", holder: null };
  const verdict = judge(state, read.holder);
  if (verdict === "alive") return { kind: "wait", reason: "live-holder", holder: read.holder };
  if (verdict === "unknown") return { kind: "wait", reason: unknownReason(read.holder), holder: read.holder };
  state.faults?.afterDeadHolderSeen?.(read.holder);
  return breakDeadHolder(path45, read.holder, state);
}
function plan(opts) {
  return {
    state: { liveness: opts.liveness ?? ((h) => holderLiveness(h)), faults: opts.faults, aliveSeen: /* @__PURE__ */ new Map() },
    timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    backoff: opts.backoffMs ?? DEFAULT_BACKOFF_MS
  };
}
function timeoutError(path45, timeoutMs, last) {
  const reported = REPORTED_LOCK_REASONS.includes(last.reason);
  return new StableLockTimeoutError(path45, timeoutMs, last.reason, last.holder, reported ? clearLockCommand(path45) : null);
}
function sleepSyncMs(ms) {
  Atomics.wait(SLEEP_CELL, 0, 0, ms);
}
function acquireExclusion(path45, opts = {}) {
  const { state, timeoutMs, backoff } = plan(opts);
  const start = Date.now();
  let attempt = 0;
  let retries = 0;
  for (; ; ) {
    const r = attemptOnce(path45, state);
    if (r.kind === "held") return r.handle;
    if (r.kind === "retry" && ++retries <= MAX_IMMEDIATE_RETRIES) continue;
    const last = r.kind === "wait" ? r : { kind: "wait", reason: "live-holder", holder: null };
    if (Date.now() - start >= timeoutMs) throw timeoutError(path45, timeoutMs, last);
    sleepSyncMs(backoff[Math.min(attempt, backoff.length - 1)]);
    attempt += 1;
    retries = 0;
  }
}
function holdsExclusionSync(path45) {
  return (HELD_SYNC.get(path45) ?? 0) > 0;
}
function withExclusion(path45, fn, opts = {}) {
  const depth = HELD_SYNC.get(path45) ?? 0;
  if (depth > 0) {
    HELD_SYNC.set(path45, depth + 1);
    try {
      return fn();
    } finally {
      HELD_SYNC.set(path45, depth);
    }
  }
  const handle = acquireExclusion(path45, opts);
  HELD_SYNC.set(path45, 1);
  try {
    return fn();
  } finally {
    HELD_SYNC.delete(path45);
    releaseExclusion(handle);
  }
}
function withStableLock(runDir2, fn, opts = {}) {
  initStableLockfile(runDir2);
  return withExclusion(exclusionSentinelPath(runDir2), fn, opts);
}
var crypto4, import_node_fs, import_node_path, LOCK_HOLDER_SCHEMA, REPORTED_LOCK_REASONS, StableLockTimeoutError, DEFAULT_BACKOFF_MS, DEFAULT_TIMEOUT_MS, ALIVE_CACHE_MS, LINK_UNSUPPORTED, MAX_IMMEDIATE_RETRIES, SLEEP_CELL, HELD_SYNC;
var init_stable_lock = __esm({
  "src/domains/state/storage/stable-lock.ts"() {
    crypto4 = __toESM(require("node:crypto"));
    import_node_fs = require("node:fs");
    import_node_path = require("node:path");
    init_process_liveness();
    LOCK_HOLDER_SCHEMA = "guild.lock_holder.v1";
    REPORTED_LOCK_REASONS = Object.freeze([
      "unknown-holder",
      "other-host",
      "no-identity",
      "stuck-breaker"
    ]);
    StableLockTimeoutError = class extends Error {
      constructor(path45, timeoutMs, reason, holder, clearCommand) {
        super(
          `v1.4-lock: timed out waiting for ${path45} (${timeoutMs}ms): ${describeReason(reason, holder)}` + (clearCommand ? ` Reported, not cleared automatically. Once no process holds it, run: ${clearCommand}` : "")
        );
        this.path = path45;
        this.timeoutMs = timeoutMs;
        this.reason = reason;
        this.holder = holder;
        this.clearCommand = clearCommand;
        this.name = "StableLockTimeoutError";
      }
      path;
      timeoutMs;
      reason;
      holder;
      clearCommand;
      code = "stable-lock-timeout";
    };
    DEFAULT_BACKOFF_MS = [2, 5, 10, 25, 50, 100, 200];
    DEFAULT_TIMEOUT_MS = 5e3;
    ALIVE_CACHE_MS = 1e3;
    LINK_UNSUPPORTED = /* @__PURE__ */ new Set(["EPERM", "ENOTSUP", "EOPNOTSUPP", "ENOSYS", "EXDEV", "EMLINK"]);
    MAX_IMMEDIATE_RETRIES = 64;
    SLEEP_CELL = new Int32Array(new SharedArrayBuffer(4));
    HELD_SYNC = /* @__PURE__ */ new Map();
  }
});

// src/domains/state/storage/run-write-guard.ts
function closeMayWrite(runDir2, rel3) {
  return (CLOSE_WRITES.get(path15.resolve(runDir2)) ?? 0) > 0 && (rel3 === RUN_CLOSE_RECORD_FILE || WRITES_ALLOWED_AFTER_CLOSE.has(rel3));
}
function runOfTarget(target) {
  const m = RUN_TARGET.exec(path15.resolve(target));
  if (m === null) return null;
  return { run_dir: m[1], run_id: m[2], rel: (m[3] ?? "").split(path15.sep).join("/") };
}
function guardRunWrite(target, change) {
  const run = runOfTarget(target);
  if (run === null || !fs12.existsSync(run.run_dir)) return change();
  const check = () => {
    if (!closeMayWrite(run.run_dir, run.rel) && fs12.existsSync(path15.join(run.run_dir, RUN_CLOSE_RECORD_FILE))) {
      throw new RunClosedError(run.run_id);
    }
    return change();
  };
  if (holdsExclusionSync(exclusionSentinelPath(run.run_dir))) return check();
  return withStableLock(run.run_dir, check);
}
var fs12, path15, RUN_CLOSE_RECORD_FILE, WRITES_ALLOWED_AFTER_CLOSE, RunClosedError, RUN_TARGET, CLOSE_WRITES;
var init_run_write_guard = __esm({
  "src/domains/state/storage/run-write-guard.ts"() {
    fs12 = __toESM(require("node:fs"));
    path15 = __toESM(require("node:path"));
    init_kernel();
    init_stable_lock();
    RUN_CLOSE_RECORD_FILE = "provenance.json";
    WRITES_ALLOWED_AFTER_CLOSE = sealSet([
      "run.yaml",
      "logs/v1.4-events.jsonl",
      "binding.json",
      "disposition.json",
      "logs/.lock",
      "logs/.lock.exclusion",
      "logs/.lock.exclusion.break"
    ], "WRITES_ALLOWED_AFTER_CLOSE");
    RunClosedError = class extends Error {
      constructor(run_id) {
        super(`run_closed: ${run_id} has a close record; no write performed`);
        this.run_id = run_id;
        this.name = "RunClosedError";
      }
      run_id;
      diagnostic = "run_closed";
    };
    RUN_TARGET = /^(.*[\\/]\.guild[\\/]runs[\\/](run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}))(?:[\\/](.*))?$/;
    CLOSE_WRITES = /* @__PURE__ */ new Map();
  }
});

// src/domains/state/storage/run-locator.ts
var init_run_locator = __esm({
  "src/domains/state/storage/run-locator.ts"() {
    init_storage_roots();
  }
});

// src/domains/state/storage/runtime-tree-guard.ts
var RUNTIME_SUBTREE_SEGMENTS;
var init_runtime_tree_guard = __esm({
  "src/domains/state/storage/runtime-tree-guard.ts"() {
    init_kernel();
    RUNTIME_SUBTREE_SEGMENTS = sealSet(
      [
        "skills",
        "agents",
        "commands",
        "hooks",
        ".claude-plugin",
        "dist",
        "src",
        "templates"
      ],
      "RUNTIME_SUBTREE_SEGMENTS"
    );
  }
});

// src/domains/state/storage/run-kind.ts
var path16, RUN_KIND_V2_MANIFEST_RELPATH;
var init_run_kind = __esm({
  "src/domains/state/storage/run-kind.ts"() {
    path16 = __toESM(require("node:path"));
    init_kernel();
    RUN_KIND_V2_MANIFEST_RELPATH = path16.join("lineage", "logical-run.json");
  }
});

// src/domains/state/io/run-dir-override.ts
var init_run_dir_override = __esm({
  "src/domains/state/io/run-dir-override.ts"() {
  }
});

// src/domains/state/storage/definition-artifact-resolver.ts
var init_definition_artifact_resolver = __esm({
  "src/domains/state/storage/definition-artifact-resolver.ts"() {
  }
});

// src/domains/state/storage/guild-managed.ts
var init_guild_managed = __esm({
  "src/domains/state/storage/guild-managed.ts"() {
    init_storage_roots();
  }
});

// src/domains/state/storage/replay-rundir.ts
var init_replay_rundir = __esm({
  "src/domains/state/storage/replay-rundir.ts"() {
  }
});

// src/domains/state/storage/runs-gitignore.ts
var init_runs_gitignore = __esm({
  "src/domains/state/storage/runs-gitignore.ts"() {
    init_storage_roots();
  }
});

// src/domains/state/workspace/workspace-project-root.ts
var init_workspace_project_root = __esm({
  "src/domains/state/workspace/workspace-project-root.ts"() {
    init_kernel();
    init_storage_roots();
  }
});

// src/domains/state/storage/ensure-storage-layout.ts
function markerPath(root) {
  return path17.join(root, ".guild", "storage-layout.json");
}
function detectLayout(cwd = process.cwd()) {
  const root = resolveGuildRoot(cwd);
  const marker = markerPath(root);
  if (!fs13.existsSync(path17.join(root, ".guild"))) {
    return { state: "absent", version: null, root, marker };
  }
  let version = null;
  try {
    const parsed = JSON.parse(fs13.readFileSync(marker, "utf8"));
    if (typeof parsed.storage_layout_version === "number") version = parsed.storage_layout_version;
  } catch {
    version = null;
  }
  if (version === null) return { state: "unmarked", version, root, marker };
  if (version === CURRENT_LAYOUT_VERSION) return { state: "current", version, root, marker };
  return { state: version > CURRENT_LAYOUT_VERSION ? "future" : "stale", version, root, marker };
}
function upgradeChain() {
  if (upgradeChunk === null) {
    const candidates2 = [
      path17.join(__dirname, "upgrade-chain.js"),
      // Source tree: the cold half is a runtime entry (it composes config and lifecycle).
      path17.join(__dirname, "..", "..", "..", "runtime", "cli", "upgrade-chain")
    ];
    const spec = candidates2.find((c) => fs13.existsSync(c) || fs13.existsSync(`${c}.ts`)) ?? candidates2[1];
    upgradeChunk = require(spec);
  }
  return upgradeChunk;
}
function ensureStorageLayout(cwd = process.cwd(), opts = {}) {
  const status = detectLayout(cwd);
  if (status.state === "current" && opts.recheck !== true) return status;
  if (status.state === "future") {
    throw new Error(
      `guild: .guild/ is layout ${status.version}, this build understands ${CURRENT_LAYOUT_VERSION}. Upgrade Guild; a newer layout is never down-migrated (${status.marker}). Every member of a team must run a plugin that understands layout ${status.version} before it is committed.`
    );
  }
  if (status.state === "absent" || opts.detectOnly === true) return status;
  const chain = upgradeChain();
  const result2 = chain.runLayoutUpgrade({
    root: status.root,
    fromVersion: status.version,
    toVersion: CURRENT_LAYOUT_VERSION,
    dryRun: opts.dryRun === true,
    fresh: opts.recheck === true,
    confirmed: opts.confirm ?? []
  });
  const after = detectLayout(cwd);
  return { ...after, upgrade: result2 };
}
var fs13, path17, CURRENT_LAYOUT_VERSION, upgradeChunk;
var init_ensure_storage_layout = __esm({
  "src/domains/state/storage/ensure-storage-layout.ts"() {
    fs13 = __toESM(require("node:fs"));
    path17 = __toESM(require("node:path"));
    init_guild_root();
    init_storage_roots();
    CURRENT_LAYOUT_VERSION = 3;
    upgradeChunk = null;
  }
});

// src/domains/state/storage/init-config-copy.ts
var init_init_config_copy = __esm({
  "src/domains/state/storage/init-config-copy.ts"() {
  }
});

// src/domains/state/storage/init-scaffold-manifest.ts
var STANDARD_ROOT_FLOOR, WORKSPACE_EXTRAS, singleProject, workspaceRoot, repairRequired;
var init_init_scaffold_manifest = __esm({
  "src/domains/state/storage/init-scaffold-manifest.ts"() {
    init_kernel();
    init_state();
    STANDARD_ROOT_FLOOR = deepFreeze([
      {
        path: `${GUILD_DIR_NAME}/guild.yaml`,
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: true,
        version: "guild.root.v1",
        description: "Guild root identity and kind (workspace or project)."
      },
      {
        path: `${GUILD_DIR_NAME}/init/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Holds per-run init records (.guild/init/<slug>.md). The dir is the requirement; the slug file is per-run."
      },
      {
        path: `${GUILD_DIR_NAME}/wiki/index.md`,
        kind: "file",
        source: "template",
        clobber: "never",
        repair_required: false,
        version: "guild.wiki_index.v1",
        lazy: true,
        description: "Wiki entrypoint; user-authored knowledge accretes here."
      },
      {
        path: `${GUILD_DIR_NAME}/knowledge/sources/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: 'Ingested source blobs \u2014 GuildStorage.definition("sources", <id>) (KTD47/R59). Replaces the retired raw tree.'
      },
      {
        path: `${GUILD_DIR_NAME}/config/project.json`,
        kind: "file",
        source: "generated",
        clobber: "reconcile-only",
        repair_required: true,
        version: "guild.policy_config.v1",
        description: "Project POLICY config \u2014 the closed key set only (KTD22). Host family, host id, and concrete model names are refused here at write AND at read; they are session state on the run record."
      },
      {
        path: `${GUILD_DIR_NAME}/settings.json`,
        kind: "file",
        source: "generated",
        clobber: "reconcile-only",
        repair_required: true,
        version: "guild.settings.v2",
        description: "Project settings. ONLY config reconcile/sync/repair + scoped write APIs may change it (never init/repair wholesale)."
      },
      {
        path: `${GUILD_DIR_NAME}/knowledge/candidates/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Human-gated knowledge promotion candidates."
      },
      {
        path: `${GUILD_DIR_NAME}/memory/summaries/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Durable summarized memory promoted from runs."
      },
      {
        path: `${GUILD_DIR_NAME}/memory/lessons/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Reusable lessons promoted from reflections and run analysis."
      },
      {
        path: `${GUILD_DIR_NAME}/initiatives/active/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Active initiative records."
      },
      {
        path: `${GUILD_DIR_NAME}/initiatives/archived/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Archived initiative records."
      },
      {
        path: `${GUILD_DIR_NAME}/initiatives/registry.yaml`,
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: false,
        version: "guild.initiatives_registry.v1",
        lazy: true,
        description: "Initiative registry for this Guild root."
      },
      {
        path: `${GUILD_DIR_NAME}/runs/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Run records and replay evidence."
      },
      {
        path: `${GUILD_DIR_NAME}/teams/registry.yaml`,
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: false,
        version: "guild.teams_registry.v1",
        lazy: true,
        description: "Reusable team composition registry."
      },
      {
        path: `${GUILD_DIR_NAME}/artifacts/reports/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Shared reports not yet promoted to wiki/memory."
      },
      {
        path: `${GUILD_DIR_NAME}/artifacts/audits/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Shared audit outputs."
      },
      {
        path: `${GUILD_DIR_NAME}/artifacts/handoffs/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Shared handoff artifacts."
      },
      {
        path: `${GUILD_DIR_NAME}/artifacts/generated/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Generated artifacts reviewed for sharing."
      },
      {
        path: `${GUILD_DIR_NAME}/workspace/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Workspace relationship files; inert for standalone projects."
      },
      {
        path: `${GUILD_DIR_NAME}/tools/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Project tool definitions (tool.yaml + script), run by guild tool run after approval."
      },
      {
        path: `${GUILD_DIR_NAME}/programs/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Multi-wave program manifests (programs/<slug>/manifest.json)."
      }
    ]);
    WORKSPACE_EXTRAS = deepFreeze([
      {
        path: `${GUILD_DIR_NAME}/config/workspace.json`,
        kind: "file",
        source: "generated",
        clobber: "reconcile-only",
        repair_required: true,
        version: "guild.policy_config.v1",
        description: "Workspace POLICY config \u2014 the closed key set only (KTD22), inherited by children. Host and model identity are refused here; they are bound per session on the run record."
      },
      {
        path: `${GUILD_DIR_NAME}/workspace.json`,
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: true,
        version: "guild.workspace.v1",
        description: "Workspace federation manifest. Its presence + is_workspace:true is what makes this root a workspace_root."
      },
      {
        path: `${GUILD_DIR_NAME}/workspace/workspace.yaml`,
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: true,
        version: "guild.workspace_root.v1",
        description: "Human-readable workspace root descriptor."
      },
      {
        path: `${GUILD_DIR_NAME}/workspace/children.yaml`,
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: false,
        version: "guild.workspace_children.v1",
        lazy: true,
        description: "Workspace child project registry."
      },
      {
        path: `${GUILD_DIR_NAME}/workspace/relationships.yaml`,
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: false,
        version: "guild.workspace_relationships.v1",
        lazy: true,
        description: "Cross-project relationship and release-coupling registry."
      },
      {
        path: `${GUILD_DIR_NAME}/workspace-knowledge/`,
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Cross-project coordination knowledge (workspace-only)."
      }
    ]);
    singleProject = Object.freeze([...STANDARD_ROOT_FLOOR]);
    workspaceRoot = Object.freeze([...STANDARD_ROOT_FLOOR, ...WORKSPACE_EXTRAS]);
    repairRequired = Object.freeze(
      STANDARD_ROOT_FLOOR.filter((e) => e.repair_required)
    );
  }
});

// src/domains/state/workspace/workspace-manifest.ts
var init_workspace_manifest = __esm({
  "src/domains/state/workspace/workspace-manifest.ts"() {
    init_state();
  }
});

// src/domains/state/storage/guild-artifact-paths.ts
var init_guild_artifact_paths = __esm({
  "src/domains/state/storage/guild-artifact-paths.ts"() {
    init_guild_discovery();
    init_plugin_install_guard();
  }
});

// src/domains/state/workspace/self-build.ts
var init_self_build = __esm({
  "src/domains/state/workspace/self-build.ts"() {
  }
});

// src/domains/state/storage/durable-once.ts
var MAX_RECORD_BYTES;
var init_durable_once = __esm({
  "src/domains/state/storage/durable-once.ts"() {
    init_kernel();
    MAX_RECORD_BYTES = 1 << 20;
  }
});

// src/domains/state/index.ts
var init_state = __esm({
  "src/domains/state/index.ts"() {
    init_atomic_write();
    init_frontmatter();
    init_guild_discovery();
    init_guild_root();
    init_snapshot_digest();
    init_lane_run_paths();
    init_storage_artifact_registry();
    init_storage_fs();
    init_storage_janitor();
    init_storage_indexes();
    init_storage_layout();
    init_layout_activation();
    init_storage_policy();
    init_storage_roots();
    init_task_cell_layout();
    init_upgrade_glossary();
    init_upgrade_journal();
    init_upgrade_runner();
    init_upgrade_steps();
    init_upgrade_steps_v3();
    init_layout_v3();
    init_detect();
    init_federated_query();
    init_promote_upstream();
    init_write_manifest();
    init_stable_lock();
    init_process_liveness();
    init_env();
    init_run_write_guard();
    init_run_locator();
    init_runtime_tree_guard();
    init_run_kind();
    init_run_dir_override();
    init_definition_artifact_resolver();
    init_guild_managed();
    init_replay_rundir();
    init_runs_gitignore();
    init_workspace_project_root();
    init_ensure_storage_layout();
    init_init_config_copy();
    init_init_scaffold_manifest();
    init_workspace_manifest();
    init_guild_artifact_paths();
    init_self_build();
    init_durable_once();
  }
});

// scripts/learn/lib/schema.ts
function normalizeEntityName(name) {
  return name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9\-/]/g, "");
}
function makeTopicId(memberIds) {
  const sorted = [...memberIds].sort();
  return `topic:${sha8Hash(sorted.join("|"))}`;
}
function makeClaimId(anchor, text) {
  const normalized = text.trim().toLowerCase();
  return `claim:${anchor}:${sha8Hash(normalized + "\0" + anchor)}`;
}
function makeEntityId(name) {
  return `entity:${normalizeEntityName(name)}`;
}
function makeWikiPageId(relpath) {
  return `wiki_page:${relpath}`;
}
function makeDiagramId(anchor) {
  return `diagram:${anchor}`;
}
function makeConceptId(anchor, text) {
  const normalized = text.trim().toLowerCase();
  return `concept:${anchor}:${sha8Hash(normalized + "\0" + anchor)}`;
}
function sha8Hash(input) {
  return crypto5.createHash("sha256").update(input).digest("hex").slice(0, 8);
}
function sanitize(d) {
  const r = { ...d };
  if (d.tour == null) r.tour = [];
  if (d.layers == null) r.layers = [];
  if (d.edges == null) r.edges = [];
  if (Array.isArray(d.nodes)) {
    r.nodes = d.nodes.map((n) => {
      if (typeof n !== "object" || n === null) return n;
      const x = { ...n };
      if (x.source_refs === null) delete x.source_refs;
      if (x.confidence === null) delete x.confidence;
      if (typeof x.type === "string") x.type = x.type.toLowerCase();
      return x;
    });
  }
  if (Array.isArray(d.edges)) {
    r.edges = d.edges.map((e) => {
      if (typeof e !== "object" || e === null) return e;
      const x = { ...e };
      if (x.description === null) delete x.description;
      if (typeof x.type === "string") x.type = x.type.toLowerCase();
      if (typeof x.direction === "string") x.direction = x.direction.toLowerCase();
      return x;
    });
  }
  return r;
}
function normalize(d) {
  const r = { ...d };
  if (Array.isArray(d.nodes)) {
    r.nodes = d.nodes.map(
      (n) => n && typeof n.type === "string" && n.type in NODE_TYPE_ALIASES ? { ...n, type: NODE_TYPE_ALIASES[n.type] } : n
    );
  }
  if (Array.isArray(d.edges)) {
    r.edges = d.edges.map((e) => {
      if (!e || typeof e !== "object") return e;
      let x = e;
      if (typeof e.type === "string" && e.type in EDGE_TYPE_ALIASES) {
        x = { ...x, type: EDGE_TYPE_ALIASES[e.type] };
      }
      if (typeof x.direction === "string" && x.direction in DIRECTION_ALIASES) {
        x = { ...x, direction: DIRECTION_ALIASES[x.direction] };
      }
      return x;
    });
  }
  return r;
}
function autoFix(d) {
  const issues = [];
  const r = { ...d };
  if (Array.isArray(d.nodes)) {
    r.nodes = d.nodes.map((n, i) => {
      if (typeof n !== "object" || n === null) return n;
      const x = { ...n };
      const label = x.name || x.id || `index ${i}`;
      if (!x.type || typeof x.type !== "string") {
        x.type = "file";
        issues.push({ level: "auto-corrected", category: "missing-field", message: `nodes[${i}] ("${label}"): type defaulted to "file"` });
      }
      if (!Array.isArray(x.source_refs)) {
        x.source_refs = [];
        issues.push({ level: "auto-corrected", category: "missing-field", message: `nodes[${i}] ("${label}"): source_refs defaulted to []` });
      }
      if (typeof x.confidence !== "string" || !CONFIDENCE.has(x.confidence)) {
        x.confidence = "low";
        issues.push({ level: "auto-corrected", category: "missing-field", message: `nodes[${i}] ("${label}"): confidence defaulted to "low"` });
      }
      if (typeof x.name !== "string" || x.name === "") {
        x.name = x.id || `node-${i}`;
        issues.push({ level: "auto-corrected", category: "missing-field", message: `nodes[${i}]: name defaulted to id` });
      }
      return x;
    });
  }
  if (Array.isArray(d.edges)) {
    r.edges = d.edges.map((e, i) => {
      if (typeof e !== "object" || e === null) return e;
      const x = { ...e };
      if (!x.type || typeof x.type !== "string") {
        x.type = "depends_on";
        issues.push({ level: "auto-corrected", category: "missing-field", message: `edges[${i}]: type defaulted to "depends_on"` });
      }
      if (typeof x.direction !== "string" || !DIRECTIONS.has(x.direction)) {
        x.direction = "out";
        issues.push({ level: "auto-corrected", category: "missing-field", message: `edges[${i}]: direction defaulted to "out"` });
      }
      if (x.weight === void 0 || x.weight === null) {
        x.weight = 0.5;
        issues.push({ level: "auto-corrected", category: "missing-field", message: `edges[${i}]: weight defaulted to 0.5` });
      } else if (typeof x.weight === "string") {
        const p = parseFloat(x.weight);
        x.weight = isNaN(p) ? 0.5 : p;
        issues.push({ level: "auto-corrected", category: "type-coercion", message: `edges[${i}]: weight coerced from string` });
      }
      if (typeof x.weight === "number" && (x.weight < 0 || x.weight > 1)) {
        const o = x.weight;
        x.weight = Math.max(0, Math.min(1, x.weight));
        issues.push({ level: "auto-corrected", category: "out-of-range", message: `edges[${i}]: weight ${o} clamped to ${x.weight}` });
      }
      return x;
    });
  }
  return { data: r, issues };
}
function validateGraph(input) {
  if (typeof input !== "object" || input === null) {
    return { success: false, issues: [], fatal: "Invalid input: not an object" };
  }
  const sanitized = sanitize(input);
  const normalized = normalize(sanitized);
  const { data: fixed, issues } = autoFix(normalized);
  for (const c of ["nodes", "edges", "layers", "tour"]) {
    if (c in fixed && fixed[c] !== void 0 && !Array.isArray(fixed[c])) {
      return { success: false, issues, fatal: `"${c}" must be an array when present` };
    }
  }
  const project = fixed.project;
  if (!project || typeof project !== "object" || typeof project.name !== "string") {
    return { success: false, issues, fatal: "Missing or invalid project metadata" };
  }
  const validNodes = [];
  for (let i = 0; i < (fixed.nodes ?? []).length; i++) {
    const n = fixed.nodes[i];
    if (n && typeof n.id === "string" && typeof n.type === "string" && NODE_TYPES.has(n.type) && typeof n.name === "string") {
      validNodes.push(n);
    } else {
      issues.push({ level: "dropped", category: "invalid-node", message: `nodes[${i}]: invalid (id/type/name) \u2014 removed` });
    }
  }
  if (validNodes.length === 0) {
    return { success: false, issues, fatal: "No valid nodes found in knowledge graph" };
  }
  const ids = new Set(validNodes.map((n) => n.id));
  const validEdges = [];
  for (let i = 0; i < (fixed.edges ?? []).length; i++) {
    const e = fixed.edges[i];
    if (!e || typeof e.source !== "string" || typeof e.target !== "string") {
      issues.push({ level: "dropped", category: "invalid-edge", message: `edges[${i}]: missing source/target \u2014 removed` });
      continue;
    }
    if (typeof e.type !== "string" || !EDGE_TYPES.has(e.type)) {
      issues.push({ level: "dropped", category: "invalid-edge", message: `edges[${i}]: unknown type "${e.type}" \u2014 removed` });
      continue;
    }
    if (!ids.has(e.source)) {
      issues.push({ level: "dropped", category: "invalid-reference", message: `edges[${i}]: source "${e.source}" not in nodes \u2014 removed` });
      continue;
    }
    if (!ids.has(e.target)) {
      issues.push({ level: "dropped", category: "invalid-reference", message: `edges[${i}]: target "${e.target}" not in nodes \u2014 removed` });
      continue;
    }
    validEdges.push(e);
  }
  const validLayers = [];
  for (let i = 0; i < (fixed.layers ?? []).length; i++) {
    const l = fixed.layers[i];
    if (l && typeof l.id === "string" && typeof l.name === "string" && Array.isArray(l.nodeIds)) {
      validLayers.push({
        id: l.id,
        name: l.name,
        description: typeof l.description === "string" ? l.description : "",
        nodeIds: l.nodeIds.filter((x) => ids.has(x))
      });
    } else {
      issues.push({ level: "dropped", category: "invalid-layer", message: `layers[${i}]: invalid \u2014 removed` });
    }
  }
  const validTour = [];
  for (let i = 0; i < (fixed.tour ?? []).length; i++) {
    const t = fixed.tour[i];
    if (t && typeof t.title === "string" && Array.isArray(t.nodeIds)) {
      validTour.push({
        order: typeof t.order === "number" ? t.order : i,
        title: t.title,
        description: typeof t.description === "string" ? t.description : "",
        nodeIds: t.nodeIds.filter((x) => ids.has(x)),
        ...typeof t.languageLesson === "string" ? { languageLesson: t.languageLesson } : {}
      });
    } else {
      issues.push({ level: "dropped", category: "invalid-tour-step", message: `tour[${i}]: invalid \u2014 removed` });
    }
  }
  const graph = {
    version: typeof fixed.version === "string" ? fixed.version : "guild.knowledge_graph.v1",
    ...fixed.kind === "knowledge" || fixed.kind === "codebase" ? { kind: fixed.kind } : { kind: "codebase" },
    generated_from_commit: typeof fixed.generated_from_commit === "string" ? fixed.generated_from_commit : "unknown",
    project: {
      name: project.name,
      description: typeof project.description === "string" ? project.description : ""
    },
    nodes: validNodes,
    edges: validEdges,
    layers: validLayers,
    tour: validTour
  };
  return { success: true, data: graph, issues };
}
function anchorToPath(anchor) {
  const hashIdx = anchor.indexOf("#");
  return hashIdx === -1 ? anchor : anchor.slice(0, hashIdx);
}
function anchorFragment(anchor) {
  const hashIdx = anchor.indexOf("#");
  return hashIdx === -1 ? void 0 : anchor.slice(hashIdx + 1);
}
function resolveAnchor(repoRoot, anchor) {
  if (!anchor || typeof anchor !== "string") return false;
  const relPath2 = anchorToPath(anchor);
  if (!relPath2) return false;
  const absPath = path18.resolve(repoRoot, relPath2);
  try {
    if (!fs14.existsSync(absPath)) return false;
  } catch {
    return false;
  }
  const fragment = anchorFragment(anchor);
  if (!fragment) {
    return true;
  }
  let content;
  try {
    content = fs14.readFileSync(absPath, "utf8");
  } catch {
    return false;
  }
  if (fragment === "svg") {
    if (!relPath2.toLowerCase().endsWith(".svg")) return false;
    return /<svg[\s>]/i.test(content);
  }
  if (relPath2.toLowerCase().endsWith(".svg")) {
    const idPattern = new RegExp(`\\bid=["']${fragment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`);
    return idPattern.test(content);
  }
  const lineRangeMatch = fragment.match(/^L(\d+)-L(\d+)$/);
  if (lineRangeMatch) {
    const start = parseInt(lineRangeMatch[1], 10);
    const end = parseInt(lineRangeMatch[2], 10);
    const lines = content.split("\n");
    const lineCount = lines.length;
    return start >= 1 && end >= start && end <= lineCount;
  }
  const mermaidMatch = fragment.match(/^mermaid-(\d+)$/);
  if (mermaidMatch) {
    const idx = parseInt(mermaidMatch[1], 10);
    let count = 0;
    const mermaidFenceRe = /^```mermaid\b/m;
    let searchStart = 0;
    while (true) {
      const found = content.indexOf("```mermaid", searchStart);
      if (found === -1) break;
      if (count === idx) return true;
      count++;
      searchStart = found + 1;
    }
    return false;
  }
  const headingRe = /^#{1,6}\s+(.+)$/gm;
  let match;
  while ((match = headingRe.exec(content)) !== null) {
    const raw = match[1].trim();
    const slug = raw.toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
    if (slug === fragment) return true;
  }
  return false;
}
function validateSubtopicGraph(edges, nodeIds, maxDepth, maxBranching) {
  const childToParents = /* @__PURE__ */ new Map();
  const parentToChildren = /* @__PURE__ */ new Map();
  for (const e of edges) {
    if (e.type !== "subtopic_of") continue;
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target)) continue;
    if (!childToParents.has(e.source)) childToParents.set(e.source, /* @__PURE__ */ new Set());
    childToParents.get(e.source).add(e.target);
    if (!parentToChildren.has(e.target)) parentToChildren.set(e.target, /* @__PURE__ */ new Set());
    parentToChildren.get(e.target).add(e.source);
  }
  for (const [child, parents] of childToParents.entries()) {
    if (parents.size > 1) {
      return `subtopic_of multi-parent violation: node "${child}" has ${parents.size} parents [${[...parents].sort().join(", ")}] \u2014 tree contract requires exactly one parent (SC-2)`;
    }
  }
  const childToParent = /* @__PURE__ */ new Map();
  for (const [child, parents] of childToParents.entries()) {
    childToParent.set(child, [...parents][0]);
  }
  for (const [parentId, children] of parentToChildren.entries()) {
    if (children.size > maxBranching) {
      return `subtopic_of fan-out violation: node "${parentId}" has ${children.size} children, exceeding maxBranching ${maxBranching} (SC-2)`;
    }
  }
  const visited = /* @__PURE__ */ new Set();
  const inStack = /* @__PURE__ */ new Set();
  function hasCycle(nodeId) {
    if (inStack.has(nodeId)) return true;
    if (visited.has(nodeId)) return false;
    inStack.add(nodeId);
    const parent = childToParent.get(nodeId);
    if (parent && nodeIds.has(parent)) {
      if (hasCycle(parent)) return true;
    }
    inStack.delete(nodeId);
    visited.add(nodeId);
    return false;
  }
  for (const id2 of nodeIds) {
    if (!visited.has(id2)) {
      if (hasCycle(id2)) {
        return `subtopic_of cycle detected \u2014 v2 invariant violation (SC-2)`;
      }
    }
  }
  const depths = /* @__PURE__ */ new Map();
  function getDepth2(nodeId, callStack) {
    if (depths.has(nodeId)) return depths.get(nodeId);
    if (callStack.has(nodeId)) return 0;
    const parent = childToParent.get(nodeId);
    if (!parent || !nodeIds.has(parent)) {
      depths.set(nodeId, 0);
      return 0;
    }
    callStack.add(nodeId);
    const d = getDepth2(parent, callStack) + 1;
    callStack.delete(nodeId);
    depths.set(nodeId, d);
    return d;
  }
  for (const id2 of nodeIds) {
    const d = getDepth2(id2, /* @__PURE__ */ new Set());
    if (d > maxDepth) {
      return `subtopic_of depth ${d} exceeds maxDepth ${maxDepth} at node "${id2}" \u2014 SC-2 violation`;
    }
  }
  return null;
}
function canonicalSortNodes(nodes) {
  return [...nodes].sort((a, b) => {
    const aid = typeof a.id === "string" ? a.id : "";
    const bid = typeof b.id === "string" ? b.id : "";
    return aid < bid ? -1 : aid > bid ? 1 : 0;
  });
}
function canonicalSortEdges(edges) {
  return [...edges].sort((a, b) => {
    const ak = `${a.type ?? ""}|${a.source ?? ""}|${a.target ?? ""}`;
    const bk = `${b.type ?? ""}|${b.source ?? ""}|${b.target ?? ""}`;
    return ak < bk ? -1 : ak > bk ? 1 : 0;
  });
}
function validateGraphV2(input, opts) {
  if (typeof input === "object" && input !== null) {
    const raw2 = input;
    if (raw2.version !== "guild.knowledge_graph.v2") {
      return validateGraph(input);
    }
  }
  const cfg = { ...KNOWLEDGE_CONFIG_DEFAULTS, ...opts.config ?? {} };
  const { repoRoot } = opts;
  if (typeof input !== "object" || input === null) {
    return { success: false, issues: [], fatal: "Invalid input: not an object" };
  }
  const raw = input;
  const sanitized = sanitize(raw);
  const r = { ...sanitized };
  if (Array.isArray(sanitized.edges)) {
    r.edges = sanitized.edges.map((e) => {
      if (!e || typeof e !== "object") return e;
      let x = e;
      if (typeof e.type === "string" && !EDGE_TYPES_V2.has(e.type) && e.type in EDGE_TYPE_ALIASES) {
        x = { ...x, type: EDGE_TYPE_ALIASES[e.type] };
      }
      if (typeof x.direction === "string" && x.direction in DIRECTION_ALIASES) {
        x = { ...x, direction: DIRECTION_ALIASES[x.direction] };
      }
      return x;
    });
  }
  const { data: fixed, issues } = autoFix(r);
  for (const c of ["nodes", "edges", "layers", "tour"]) {
    if (c in fixed && fixed[c] !== void 0 && !Array.isArray(fixed[c])) {
      return { success: false, issues, fatal: `"${c}" must be an array when present` };
    }
  }
  const project = fixed.project;
  if (!project || typeof project !== "object" || typeof project.name !== "string") {
    return { success: false, issues, fatal: "Missing or invalid project metadata" };
  }
  const sortedRawNodes = canonicalSortNodes(
    Array.isArray(fixed.nodes) ? fixed.nodes : []
  );
  const sortedRawEdges = canonicalSortEdges(
    Array.isArray(fixed.edges) ? fixed.edges : []
  );
  const seenNodeIds = /* @__PURE__ */ new Set();
  const validNodes = [];
  for (let i = 0; i < sortedRawNodes.length; i++) {
    const n = sortedRawNodes[i];
    if (!n || typeof n.id !== "string" || typeof n.type !== "string" || typeof n.name !== "string") {
      issues.push({ level: "dropped", category: "invalid-node", message: `node at sorted-index ${i}: invalid (id/type/name) \u2014 removed` });
      continue;
    }
    if (!NODE_TYPES_V2.has(n.type)) {
      issues.push({ level: "dropped", category: "invalid-node", message: `node "${n.id}": unknown type "${n.type}" for v2 \u2014 removed` });
      continue;
    }
    if (seenNodeIds.has(n.id)) {
      issues.push({ level: "dropped", category: "duplicate-node", message: `node "${n.id}": duplicate id \u2014 removed (canonical-first wins)` });
      continue;
    }
    const isKnowledgeNode = KNOWLEDGE_NODE_TYPES_V2.has(n.type);
    if (isKnowledgeNode) {
      if (n.category === void 0 || n.category === null) {
        issues.push({ level: "dropped", category: "missing-category", message: `node "${n.id}" (${n.type}): category is required on v2 knowledge nodes \u2014 removed` });
        continue;
      }
      if (typeof n.category !== "string" || !NODE_CATEGORIES.has(n.category)) {
        issues.push({ level: "dropped", category: "invalid-category", message: `node "${n.id}" (${n.type}): invalid category "${n.category}" \u2014 removed` });
        continue;
      }
    }
    if (n.type === "topic") {
      if (typeof n.importance_score !== "number") {
        issues.push({ level: "dropped", category: "missing-importance-score", message: `topic node "${n.id}": importance_score (numeric 0-1) is required on topic nodes \u2014 removed` });
        continue;
      }
      if (n.importance_score < cfg.minTopicImportance) {
        issues.push({ level: "dropped", category: "below-importance-threshold", message: `topic node "${n.id}": importance_score ${n.importance_score} < minTopicImportance ${cfg.minTopicImportance} \u2014 removed (SC-2)` });
        continue;
      }
    }
    if (isKnowledgeNode) {
      const refs = Array.isArray(n.source_refs) ? n.source_refs : [];
      if (refs.length === 0) {
        issues.push({ level: "dropped", category: "missing-anchor", message: `node "${n.id}" (${n.type}): knowledge nodes require at least one source_ref anchor \u2014 removed (SC-12)` });
        continue;
      }
      let allResolved = true;
      for (const ref of refs) {
        if (!resolveAnchor(repoRoot, ref)) {
          allResolved = false;
          issues.push({ level: "dropped", category: "unresolvable-anchor", message: `node "${n.id}": anchor "${ref}" does not resolve at repoRoot \u2014 SC-12 violation` });
        }
      }
      if (!allResolved) {
        continue;
      }
    }
    seenNodeIds.add(n.id);
    validNodes.push(n);
  }
  if (validNodes.length === 0) {
    return { success: false, issues, fatal: "No valid nodes found in knowledge graph" };
  }
  const nodeIds = new Set(validNodes.map((n) => n.id));
  const nodeById = /* @__PURE__ */ new Map();
  for (const node of validNodes) {
    nodeById.set(node.id, node);
  }
  const seenEdgeKeys = /* @__PURE__ */ new Set();
  const validEdges = [];
  for (let i = 0; i < sortedRawEdges.length; i++) {
    const e = sortedRawEdges[i];
    if (!e || typeof e.source !== "string" || typeof e.target !== "string") {
      issues.push({ level: "dropped", category: "invalid-edge", message: `edge at sorted-index ${i}: missing source/target \u2014 removed` });
      continue;
    }
    if (typeof e.type !== "string" || !EDGE_TYPES_V2.has(e.type)) {
      issues.push({ level: "dropped", category: "invalid-edge", message: `edge "${e.type}|${e.source}|${e.target}": unknown type for v2 \u2014 removed` });
      continue;
    }
    if (!nodeIds.has(e.source)) {
      issues.push({ level: "dropped", category: "invalid-reference", message: `edge "${e.type}|${e.source}|${e.target}": source not in nodes \u2014 removed` });
      continue;
    }
    if (!nodeIds.has(e.target)) {
      const label = e.type === "evidenced_by" ? " (SC-4)" : "";
      issues.push({ level: "dropped", category: "invalid-reference", message: `edge "${e.type}|${e.source}|${e.target}": target not in nodes \u2014 removed${label}` });
      continue;
    }
    if (e.type === "evidenced_by") {
      const targetNode = nodeById.get(e.target);
      if (targetNode) {
        const refs = Array.isArray(targetNode.source_refs) ? targetNode.source_refs : [];
        let targetAnchorResolved = refs.length === 0;
        if (KNOWLEDGE_NODE_TYPES_V2.has(targetNode.type)) {
          targetAnchorResolved = refs.some((ref) => resolveAnchor(repoRoot, ref));
        } else {
          if (refs.length > 0) {
            targetAnchorResolved = resolveAnchor(repoRoot, refs[0]);
          } else {
            targetAnchorResolved = true;
          }
        }
        if (!targetAnchorResolved) {
          issues.push({ level: "dropped", category: "evidenced-by-anchor-broken", message: `edge evidenced_by target "${e.target}": no source_ref resolves at repoRoot \u2014 removed (SC-4 global)` });
          continue;
        }
      }
    }
    const eKey = `${e.type}|${e.source}|${e.target}`;
    if (seenEdgeKeys.has(eKey)) {
      issues.push({ level: "dropped", category: "duplicate-edge", message: `edge "${eKey}": duplicate \u2014 removed (canonical-first wins)` });
      continue;
    }
    seenEdgeKeys.add(eKey);
    validEdges.push(e);
  }
  const subtopicErr = validateSubtopicGraph(validEdges, nodeIds, cfg.maxDepth, cfg.maxBranching);
  if (subtopicErr !== null) {
    return {
      success: false,
      issues: [...issues, { level: "fatal", category: "invariant-violation", message: subtopicErr }],
      fatal: subtopicErr
    };
  }
  const flowStepEdges = validEdges.filter((e) => e.type === "flow_step");
  if (flowStepEdges.length > 1) {
    const neighbours = /* @__PURE__ */ new Map();
    for (const edge of flowStepEdges) {
      if (!neighbours.has(edge.source)) neighbours.set(edge.source, /* @__PURE__ */ new Set());
      if (!neighbours.has(edge.target)) neighbours.set(edge.target, /* @__PURE__ */ new Set());
      neighbours.get(edge.source).add(edge.target);
      neighbours.get(edge.target).add(edge.source);
    }
    const componentByNode = /* @__PURE__ */ new Map();
    let component = 0;
    for (const start of neighbours.keys()) {
      if (componentByNode.has(start)) continue;
      const queue = [start];
      componentByNode.set(start, component);
      for (let cursor = 0; cursor < queue.length; cursor++) {
        const node = queue[cursor];
        for (const neighbour of neighbours.get(node) ?? []) {
          if (!componentByNode.has(neighbour)) {
            componentByNode.set(neighbour, component);
            queue.push(neighbour);
          }
        }
      }
      component++;
    }
    const componentEdges = /* @__PURE__ */ new Map();
    for (let i = 0; i < flowStepEdges.length; i++) {
      const edge = flowStepEdges[i];
      const componentId = componentByNode.get(edge.source);
      const entries = componentEdges.get(componentId) ?? [];
      entries.push({ edge, position: i });
      componentEdges.set(componentId, entries);
    }
    for (const [componentId, entries] of componentEdges) {
      const outDegree = /* @__PURE__ */ new Map();
      for (const { edge } of entries) {
        outDegree.set(edge.source, (outDegree.get(edge.source) ?? 0) + 1);
      }
      if ([...outDegree.values()].some((degree) => degree > 1)) continue;
      for (let i = 1; i < entries.length; i++) {
        const previous = entries[i - 1];
        const current = entries[i];
        if (current.edge.weight < previous.edge.weight) {
          const msg = `flow_step edges are not monotone in linear flow component ${componentId}: weight at position ${current.position} (${current.edge.weight}) < position ${previous.position} (${previous.edge.weight}) \u2014 v2 invariant violation`;
          return {
            success: false,
            issues: [...issues, { level: "fatal", category: "non-monotone-flow-step", message: msg }],
            fatal: msg
          };
        }
      }
    }
  }
  const validLayers = [];
  const nodeInLayer = /* @__PURE__ */ new Map();
  for (let i = 0; i < (fixed.layers ?? []).length; i++) {
    const l = fixed.layers[i];
    if (l && typeof l.id === "string" && typeof l.name === "string" && Array.isArray(l.nodeIds)) {
      const filteredNodeIds = [];
      for (const nid of l.nodeIds) {
        if (!nodeIds.has(nid)) continue;
        const node = nodeById.get(nid);
        if (node && node.type === "file") {
          if (nodeInLayer.has(nid)) {
            issues.push({
              level: "dropped",
              category: "file-in-multiple-layers",
              message: `file node "${nid}" appears in layer "${l.id}" but already assigned to layer "${nodeInLayer.get(nid)}" \u2014 removed from second layer`
            });
            continue;
          }
          nodeInLayer.set(nid, l.id);
        }
        filteredNodeIds.push(nid);
      }
      validLayers.push({
        id: l.id,
        name: l.name,
        description: typeof l.description === "string" ? l.description : "",
        nodeIds: filteredNodeIds
      });
    } else {
      issues.push({ level: "dropped", category: "invalid-layer", message: `layers[${i}]: invalid \u2014 removed` });
    }
  }
  for (const node of validNodes) {
    if (node.type === "file" && !nodeInLayer.has(node.id)) {
      const msg = `file node "${node.id}" is not assigned to any layer \u2014 file-in-exactly-one-layer invariant violated`;
      return {
        success: false,
        issues: [...issues, { level: "fatal", category: "file-in-zero-layers", message: msg }],
        fatal: msg
      };
    }
  }
  const validTour = [];
  for (let i = 0; i < (fixed.tour ?? []).length; i++) {
    const t = fixed.tour[i];
    if (t && typeof t.title === "string" && Array.isArray(t.nodeIds)) {
      validTour.push({
        order: typeof t.order === "number" ? t.order : i,
        title: t.title,
        description: typeof t.description === "string" ? t.description : "",
        nodeIds: t.nodeIds.filter((x) => nodeIds.has(x)),
        ...typeof t.languageLesson === "string" ? { languageLesson: t.languageLesson } : {}
      });
    } else {
      issues.push({ level: "dropped", category: "invalid-tour-step", message: `tour[${i}]: invalid \u2014 removed` });
    }
  }
  const graph = {
    version: "guild.knowledge_graph.v2",
    kind: "knowledge",
    generated_from_commit: typeof fixed.generated_from_commit === "string" ? fixed.generated_from_commit : "unknown",
    project: {
      name: project.name,
      description: typeof project.description === "string" ? project.description : ""
    },
    nodes: validNodes,
    edges: validEdges,
    layers: validLayers,
    tour: validTour
  };
  if (isKnowledgeTierRecord(raw.knowledge_tier)) graph.knowledge_tier = raw.knowledge_tier;
  return { success: true, data: graph, issues };
}
function isKnowledgeTierRecord(x) {
  const r = x;
  return !!r && typeof r === "object" && Array.isArray(r.node_ids) && r.node_ids.every((id2) => typeof id2 === "string") && Array.isArray(r.edges) && r.edges.every((e) => Array.isArray(e) && e.length === 3 && e.every((s) => typeof s === "string"));
}
function normalizeEdgeTypeV2(type) {
  const t = typeof type === "string" ? type.toLowerCase() : type;
  const mapped = typeof t === "string" && !EDGE_TYPES_V2.has(t) && t in EDGE_TYPE_ALIASES ? EDGE_TYPE_ALIASES[t] : t;
  return typeof mapped === "string" && mapped !== "" ? mapped : "depends_on";
}
var fs14, path18, crypto5, NODE_TYPES, NODE_TYPES_V2, EDGE_TYPES, EDGE_TYPES_V2, NODE_CATEGORIES, KNOWLEDGE_CONFIG_DEFAULTS, DIRECTIONS, CONFIDENCE, NODE_TYPE_ALIASES, EDGE_TYPE_ALIASES, DIRECTION_ALIASES, KNOWLEDGE_NODE_TYPES_V2;
var init_schema = __esm({
  "scripts/learn/lib/schema.ts"() {
    fs14 = __toESM(require("fs"));
    init_kernel();
    path18 = __toESM(require("path"));
    crypto5 = __toESM(require("crypto"));
    NODE_TYPES = sealSet([
      "file",
      "function",
      "class",
      "module",
      "concept",
      "config",
      "document",
      "service",
      "table",
      "endpoint",
      "pipeline",
      "schema",
      "resource",
      "domain",
      "flow",
      "step",
      "article",
      "entity",
      "topic",
      "claim",
      "source"
    ], "NODE_TYPES");
    NODE_TYPES_V2 = sealSet([
      ...NODE_TYPES,
      "wiki_page",
      // first-class in v2; v1 aliased this to article — alias removed
      "diagram"
      // new in v2: fenced mermaid blocks, .svg files
    ], "NODE_TYPES_V2");
    EDGE_TYPES = sealSet([
      // Structural
      "imports",
      "exports",
      "contains",
      "inherits",
      "implements",
      "implemented_by",
      // Behavioral
      "calls",
      "subscribes",
      "publishes",
      "middleware",
      // Data flow
      "reads_from",
      "writes_to",
      "transforms",
      "validates",
      // Dependencies
      "depends_on",
      "tested_by",
      "configures",
      // Semantic
      "related",
      "similar_to",
      // Infrastructure
      "deploys",
      "serves",
      "provisions",
      "triggers",
      // Schema/Data
      "migrates",
      "documents",
      "routes",
      "defines_schema",
      // Domain
      "contains_flow",
      "flow_step",
      "cross_domain",
      // Knowledge
      "cites",
      "contradicts",
      "builds_on",
      "exemplifies",
      "categorized_under",
      "authored_by"
    ], "EDGE_TYPES");
    EDGE_TYPES_V2 = sealSet([
      ...EDGE_TYPES,
      "subtopic_of",
      // hierarchy; acyclic, tree (single-parent), depth-monotone (SC-2)
      "relates_to",
      // weighted, LLM-judged (SC-3)
      "evidenced_by",
      // knowledge→artifact, cross-modal (SC-4)
      "belongs_to_domain",
      // topic→domain membership (SC-5)
      "mentions",
      // modality bridge (SC-3)
      "defines"
      // modality bridge (first-class v2 — NOT aliased to defines_schema)
      // NOTE: "related" is already in v1 EDGE_TYPES (wikilink edges use it)
    ], "EDGE_TYPES_V2");
    NODE_CATEGORIES = sealSet([
      // Code structure
      "function",
      "class",
      "module",
      "config",
      "endpoint",
      "pipeline",
      "schema",
      // Knowledge
      "concept",
      "fact",
      "claim",
      "principle",
      "definition",
      "example",
      // Documentation
      "guide",
      "tutorial",
      "reference",
      "overview",
      "changelog",
      "architecture",
      // Organizational
      "decision",
      "standard",
      "recipe",
      "checklist",
      // Content
      "component",
      "domain",
      "diagram",
      "index",
      "note"
    ], "NODE_CATEGORIES");
    KNOWLEDGE_CONFIG_DEFAULTS = {
      maxDepth: 8,
      // hard ceiling on subtopic_of tree depth
      maxBranching: 12,
      // per-node subtopic_of fan-out limit
      minTopicImportance: 0.4,
      // numeric importance_score threshold; below → fold into parent
      relMinConf: 0.5,
      // min confidence for LLM-judged relates_to/evidenced_by edges
      maxFiles: 3e3,
      // cost gate: max files per K-stage run
      maxTokens: 1e6,
      // cost gate: max LLM output tokens per run
      batchSize: 20
      // files per LLM batch
    };
    DIRECTIONS = sealSet(["out", "in", "bi"], "DIRECTIONS");
    CONFIDENCE = sealSet(["high", "medium", "low"], "CONFIDENCE");
    NODE_TYPE_ALIASES = {
      func: "function",
      fn: "function",
      method: "function",
      interface: "class",
      struct: "class",
      mod: "module",
      pkg: "module",
      package: "module",
      container: "service",
      deployment: "service",
      pod: "service",
      doc: "document",
      readme: "document",
      docs: "document",
      job: "pipeline",
      ci: "pipeline",
      route: "endpoint",
      api: "endpoint",
      query: "endpoint",
      mutation: "endpoint",
      setting: "config",
      env: "config",
      configuration: "config",
      infra: "resource",
      infrastructure: "resource",
      terraform: "resource",
      migration: "table",
      database: "table",
      db: "table",
      view: "table",
      proto: "schema",
      protobuf: "schema",
      definition: "schema",
      typedef: "schema",
      business_domain: "domain",
      business_flow: "flow",
      business_process: "flow",
      task: "step",
      business_step: "step",
      note: "article",
      page: "article",
      // v1 alias: wiki_page → article (v1 read path ONLY; v2 makes wiki_page first-class)
      wiki_page: "article",
      person: "entity",
      actor: "entity",
      organization: "entity",
      tag: "topic",
      category: "topic",
      theme: "topic",
      assertion: "claim",
      decision: "claim",
      thesis: "claim",
      reference: "source",
      raw: "source",
      paper: "source"
    };
    EDGE_TYPE_ALIASES = {
      extends: "inherits",
      invokes: "calls",
      invoke: "calls",
      uses: "depends_on",
      requires: "depends_on",
      relates_to: "related",
      related_to: "related",
      similar: "similar_to",
      import: "imports",
      export: "exports",
      contain: "contains",
      publish: "publishes",
      subscribe: "subscribes",
      describes: "documents",
      documented_by: "documents",
      creates: "provisions",
      exposes: "serves",
      listens: "serves",
      deploys_to: "deploys",
      migrates_to: "migrates",
      routes_to: "routes",
      triggers_on: "triggers",
      fires: "triggers",
      defines: "defines_schema",
      has_flow: "contains_flow",
      next_step: "flow_step",
      interacts_with: "cross_domain",
      references: "cites",
      cites_source: "cites",
      conflicts_with: "contradicts",
      disagrees_with: "contradicts",
      refines: "builds_on",
      elaborates: "builds_on",
      illustrates: "exemplifies",
      instance_of: "exemplifies",
      example_of: "exemplifies",
      belongs_to: "categorized_under",
      tagged_with: "categorized_under",
      written_by: "authored_by",
      created_by: "authored_by"
      // NOTE (LOCKED invariant): "implemented_by" is intentionally NOT aliased —
      // aliasing it to "implements" would invert edge direction.
    };
    DIRECTION_ALIASES = {
      // Frozen Guild direction enum is out|in|bi (NOT UA's forward/backward/...).
      forward: "out",
      outbound: "out",
      to: "out",
      out_: "out",
      backward: "in",
      inbound: "in",
      from: "in",
      bidirectional: "bi",
      both: "bi",
      mutual: "bi",
      "bi-directional": "bi"
    };
    KNOWLEDGE_NODE_TYPES_V2 = /* @__PURE__ */ new Set([
      "topic",
      "concept",
      "claim",
      "entity",
      "wiki_page",
      "diagram"
    ]);
  }
});

// scripts/learn/cross-link.ts
var cross_link_exports = {};
__export(cross_link_exports, {
  buildCrossLinks: () => buildCrossLinks,
  distinctLowerKeyTerms: () => distinctLowerKeyTerms,
  escapeRegex: () => escapeRegex,
  extractHeadingTexts: () => extractHeadingTexts,
  extractKeyTerms: () => extractKeyTerms,
  fileFromSourceRef: () => fileFromSourceRef,
  funcNameFromId: () => funcNameFromId,
  nameSlugTokens: () => nameSlugTokens,
  proposeCandidates: () => proposeCandidates,
  sharedPrefixLen: () => sharedPrefixLen,
  wordBoundaryRegex: () => wordBoundaryRegex
});
function fileFromSourceRef(ref) {
  const hashIdx = ref.indexOf("#");
  return hashIdx === -1 ? ref : ref.slice(0, hashIdx);
}
function funcNameFromId(nodeId) {
  if (!nodeId.startsWith("function:")) return null;
  const parts = nodeId.split(":");
  return parts.length >= 3 ? parts[parts.length - 1] : null;
}
function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function wordBoundaryRegex(term, flags = "") {
  return new RegExp(`\\b${escapeRegex(term)}\\b`, flags);
}
function nameSlugTokens(name) {
  return name.toLowerCase().split(/[\s\-_]+/).filter((t) => t.length > 0);
}
function sharedPrefixLen(a, b) {
  const min = Math.min(a.length, b.length);
  let i = 0;
  while (i < min && a[i] === b[i]) i++;
  return i;
}
function extractKeyTerms(text) {
  return text.replace(/[^a-zA-Z\s]/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !STOPWORDS.has(w.toLowerCase()));
}
function distinctLowerKeyTerms(text) {
  return [...new Set(extractKeyTerms(text).map((w) => w.toLowerCase()))];
}
function extractHeadingTexts(content) {
  const out = [];
  const headingRe = /^#{1,6}\s+(.+)$/gm;
  let m;
  while ((m = headingRe.exec(content)) !== null) out.push(m[1].trim());
  return out;
}
function safeReadFile(repoRoot, relPath2) {
  try {
    return fs21.readFileSync(path25.join(repoRoot, relPath2), "utf-8");
  } catch {
    return null;
  }
}
function proposeCandidates(repoRoot, nodes, _existingEdges) {
  const seen = /* @__PURE__ */ new Set();
  const unsorted = [];
  function addIfNew(c) {
    const key = `${c.source}\u2192${c.target}:${c.type}`;
    if (!seen.has(key)) {
      seen.add(key);
      unsorted.push(c);
    }
  }
  const claims = nodes.filter((n) => n.type === "claim");
  const functions = nodes.filter((n) => n.type === "function");
  const topics = nodes.filter((n) => n.type === "topic");
  const entities = nodes.filter((n) => n.type === "entity");
  const wikiPages = nodes.filter((n) => n.type === "wiki_page");
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const filesA = (a.source_refs ?? []).map(fileFromSourceRef);
      const filesB = (b.source_refs ?? []).map(fileFromSourceRef);
      const sharesFile = filesA.some((f) => f && filesB.includes(f));
      if (sharesFile) {
        addIfNew({ source: a.id, target: b.id, type: "evidenced_by", reason: "shared_file" });
        addIfNew({ source: b.id, target: a.id, type: "evidenced_by", reason: "shared_file" });
      }
    }
  }
  for (const fn of functions) {
    const fnName = funcNameFromId(fn.id);
    if (!fnName) continue;
    const fnRe = wordBoundaryRegex(fnName, "");
    for (const doc of [...claims, ...topics, ...wikiPages]) {
      const ref = (doc.source_refs ?? [])[0];
      if (!ref) continue;
      const content = safeReadFile(repoRoot, fileFromSourceRef(ref));
      if (content && fnRe.test(content)) {
        addIfNew({ source: doc.id, target: fn.id, type: "evidenced_by", reason: "func_in_doc" });
      }
    }
  }
  for (const claim of claims) {
    const terms = extractKeyTerms(claim.name ?? "");
    if (terms.length === 0) continue;
    for (const fn of functions) {
      const ref = (fn.source_refs ?? [])[0];
      if (!ref) continue;
      const content = safeReadFile(repoRoot, fileFromSourceRef(ref));
      if (!content) continue;
      const matchCount = terms.filter((t) => wordBoundaryRegex(t, "").test(content)).length;
      if (matchCount >= 2) {
        addIfNew({
          source: claim.id,
          target: fn.id,
          type: "evidenced_by",
          reason: "claim_term_in_code"
        });
      }
    }
  }
  for (const fn of functions) {
    const ref = (fn.source_refs ?? [])[0];
    if (!ref) continue;
    const content = safeReadFile(repoRoot, fileFromSourceRef(ref));
    if (!content) continue;
    for (const entity of entities) {
      const entityName = (entity.name ?? "").trim();
      if (!entityName) continue;
      if (wordBoundaryRegex(entityName, "i").test(content)) {
        addIfNew({
          source: fn.id,
          target: entity.id,
          type: "mentions",
          reason: "entity_in_code"
        });
      }
    }
  }
  for (const entity of entities) {
    const entityTokens = nameSlugTokens(entity.name ?? "");
    if (entityTokens.length === 0) continue;
    for (const topic of topics) {
      const topicTokens = nameSlugTokens(topic.name ?? "");
      if (topicTokens.length === 0) continue;
      const hasOverlap = entityTokens.some(
        (et) => topicTokens.some((tt) => sharedPrefixLen(et, tt) >= 4)
      );
      if (hasOverlap) {
        addIfNew({
          source: entity.id,
          target: topic.id,
          type: "relates_to",
          reason: "name_token_overlap"
        });
      }
    }
  }
  const topicTermIndex = topics.map((t) => {
    const tp = t.topic_path ?? [];
    const ownLeaf = tp.length > 0 ? tp[tp.length - 1] : "";
    return {
      id: t.id,
      idTerms: distinctLowerKeyTerms(`${t.name ?? ""} ${ownLeaf}`),
      sourceContent: (t.source_refs ?? []).map((r) => safeReadFile(repoRoot, fileFromSourceRef(r)) ?? "").join("\n")
    };
  });
  const wikiTermIndex = wikiPages.map((w) => {
    const bodyRef = (w.source_refs ?? [])[0];
    const body = bodyRef ? safeReadFile(repoRoot, fileFromSourceRef(bodyRef)) ?? "" : "";
    const headings = extractHeadingTexts(body);
    return {
      id: w.id,
      idTerms: distinctLowerKeyTerms(
        `${w.name ?? ""} ${headings.join(" ")} ${(w.labels ?? []).join(" ")}`
      ),
      body
    };
  });
  if (topicTermIndex.length > 0 && wikiTermIndex.length > 0) {
    const T2 = topicTermIndex.length;
    const W = wikiTermIndex.length;
    const N = T2 + W;
    const DF_RATIO = 0.5;
    const DF_MIN_ABS = 3;
    const TOP_K = 3;
    const inText = (term, text) => wordBoundaryRegex(term, "i").test(text);
    const idDf = /* @__PURE__ */ new Map();
    for (const t of topicTermIndex)
      for (const term of t.idTerms) idDf.set(term, (idDf.get(term) ?? 0) + 1);
    for (const w of wikiTermIndex)
      for (const term of w.idTerms) idDf.set(term, (idDf.get(term) ?? 0) + 1);
    const wikiBodyDf = /* @__PURE__ */ new Map();
    for (const t of topicTermIndex) {
      for (const term of t.idTerms) {
        if (wikiBodyDf.has(term)) continue;
        let c = 0;
        for (const w of wikiTermIndex) if (inText(term, w.body)) c++;
        wikiBodyDf.set(term, c);
      }
    }
    const topicSrcDf = /* @__PURE__ */ new Map();
    for (const w of wikiTermIndex) {
      for (const term of w.idTerms) {
        if (topicSrcDf.has(term)) continue;
        let c = 0;
        for (const t of topicTermIndex) if (inText(term, t.sourceContent)) c++;
        topicSrcDf.set(term, c);
      }
    }
    const isBoilerplate = (df, term, corpus) => {
      const d = df.get(term) ?? 0;
      return d >= DF_MIN_ABS && d > corpus * DF_RATIO;
    };
    const TOP_K_TOPIC = Math.max(TOP_K, Math.ceil(W / 2));
    const wikiHasDiscriminative = /* @__PURE__ */ new Set();
    const perWikiRanked = /* @__PURE__ */ new Map();
    for (const w of wikiTermIndex) {
      const wikiIdSet = new Set(w.idTerms);
      const scored = [];
      for (const t of topicTermIndex) {
        const bridge = /* @__PURE__ */ new Set();
        let idSharedCount = 0;
        for (const tt of t.idTerms) {
          if (wikiIdSet.has(tt) && !isBoilerplate(idDf, tt, N)) {
            bridge.add(tt);
            idSharedCount++;
          }
        }
        for (const tt of t.idTerms) {
          if (!isBoilerplate(wikiBodyDf, tt, W) && inText(tt, w.body)) {
            bridge.add(tt);
          }
        }
        for (const ww of w.idTerms) {
          if (!isBoilerplate(topicSrcDf, ww, T2) && inText(ww, t.sourceContent)) {
            bridge.add(ww);
          }
        }
        if (idSharedCount >= 1 && bridge.size >= 2) {
          scored.push({ topicId: t.id, score: idSharedCount * 100 + bridge.size });
        }
      }
      scored.sort(
        (a, b) => b.score !== a.score ? b.score - a.score : a.topicId < b.topicId ? -1 : a.topicId > b.topicId ? 1 : 0
      );
      if (scored.length > 0) {
        wikiHasDiscriminative.add(w.id);
        perWikiRanked.set(w.id, scored.slice(0, TOP_K));
      }
    }
    const intended = /* @__PURE__ */ new Map();
    const pageDegree = /* @__PURE__ */ new Map();
    const topicLoad = /* @__PURE__ */ new Map();
    for (const [wikiId, ranked] of perWikiRanked) {
      for (const r of ranked) {
        const key = `${r.topicId}\u2192${wikiId}`;
        if (intended.has(key)) continue;
        intended.set(key, { topicId: r.topicId, wikiId, score: r.score });
        pageDegree.set(wikiId, (pageDegree.get(wikiId) ?? 0) + 1);
        topicLoad.set(r.topicId, (topicLoad.get(r.topicId) ?? 0) + 1);
      }
    }
    const dropped = /* @__PURE__ */ new Set();
    const overCapTopics = [...topicLoad.keys()].filter((t) => (topicLoad.get(t) ?? 0) > TOP_K_TOPIC).sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
    for (const topicId of overCapTopics) {
      const edges = [...intended.values()].filter(
        (e) => e.topicId === topicId && !dropped.has(`${topicId}\u2192${e.wikiId}`)
      ).sort(
        (a, b) => a.score !== b.score ? a.score - b.score : a.wikiId < b.wikiId ? 1 : a.wikiId > b.wikiId ? -1 : 0
      );
      for (const e of edges) {
        if ((topicLoad.get(topicId) ?? 0) <= TOP_K_TOPIC) break;
        if ((pageDegree.get(e.wikiId) ?? 0) > 1) {
          dropped.add(`${topicId}\u2192${e.wikiId}`);
          pageDegree.set(e.wikiId, (pageDegree.get(e.wikiId) ?? 0) - 1);
          topicLoad.set(topicId, (topicLoad.get(topicId) ?? 0) - 1);
        }
      }
    }
    for (const [key, e] of intended) {
      if (dropped.has(key)) continue;
      addIfNew({
        source: e.topicId,
        target: e.wikiId,
        type: "evidenced_by",
        reason: "wiki_topic_term_overlap"
      });
    }
    const emittedTopicLoad = /* @__PURE__ */ new Map();
    for (const [key, e] of intended) {
      if (dropped.has(key)) continue;
      emittedTopicLoad.set(
        e.topicId,
        (emittedTopicLoad.get(e.topicId) ?? 0) + 1
      );
    }
    const topicsById = [...topicTermIndex].sort(
      (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    );
    const orphanWikis = wikiTermIndex.filter((w) => !wikiHasDiscriminative.has(w.id)).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const loadOf = (id2) => emittedTopicLoad.get(id2) ?? 0;
    const byPreference = (a, b) => b.raw !== a.raw ? b.raw - a.raw : loadOf(a.topicId) !== loadOf(b.topicId) ? loadOf(a.topicId) - loadOf(b.topicId) : a.topicId < b.topicId ? -1 : a.topicId > b.topicId ? 1 : 0;
    for (const w of orphanWikis) {
      const wikiIdSet = new Set(w.idTerms);
      const ranked = topicsById.map((t) => {
        const raw = /* @__PURE__ */ new Set();
        for (const tt of t.idTerms) {
          if (wikiIdSet.has(tt)) raw.add(tt);
          if (inText(tt, w.body)) raw.add(tt);
        }
        for (const ww of w.idTerms) {
          if (inText(ww, t.sourceContent)) raw.add(ww);
        }
        return { topicId: t.id, raw: raw.size };
      });
      const positives = ranked.filter((r) => r.raw > 0).sort(byPreference);
      let chosen = null;
      for (const r of positives) {
        if (loadOf(r.topicId) < TOP_K_TOPIC) {
          chosen = r.topicId;
          break;
        }
      }
      if (!chosen && positives.length > 0) chosen = positives[0].topicId;
      if (!chosen) {
        const spread = [...ranked].sort(byPreference);
        chosen = spread.length > 0 ? spread[0].topicId : null;
      }
      if (chosen) {
        addIfNew({
          source: chosen,
          target: w.id,
          type: "evidenced_by",
          reason: "wiki_topic_term_overlap"
        });
        emittedTopicLoad.set(chosen, loadOf(chosen) + 1);
      }
    }
  }
  return unsorted.sort((a, b) => {
    if (a.source !== b.source) return a.source < b.source ? -1 : 1;
    if (a.target !== b.target) return a.target < b.target ? -1 : 1;
    return a.type < b.type ? -1 : 1;
  });
}
async function buildCrossLinks(repoRoot, input, opts) {
  if (!opts || !opts.confirmCrossLinks) {
    throw new Error(
      "cross-link: LLM adapter (confirmCrossLinks) is required but was not provided. Inject a ConfirmCrossLinksFn via opts.confirmCrossLinks."
    );
  }
  const relMinConf = opts.relMinConf ?? 0.5;
  const candidates2 = proposeCandidates(repoRoot, input.nodes, input.edges);
  const candidateKeys = new Set(
    candidates2.map((c) => `${c.source}\u2192${c.target}:${c.type}`)
  );
  const rawEdges = await opts.confirmCrossLinks(input.nodes, candidates2, { relMinConf });
  const existingKeys = new Set(
    input.edges.map((e) => `${e.source}\u2192${e.target}:${e.type}`)
  );
  const nodeById = new Map(input.nodes.map((n) => [n.id, n]));
  const result2 = [];
  for (const edge of rawEdges) {
    const edgeKey2 = `${edge.source}\u2192${edge.target}:${edge.type}`;
    if (!candidateKeys.has(edgeKey2)) continue;
    if (edge.weight < relMinConf) continue;
    if (existingKeys.has(edgeKey2)) continue;
    if (edge.type === "evidenced_by") {
      const targetNode = nodeById.get(edge.target);
      if (!targetNode) continue;
      const refs = targetNode.source_refs ?? [];
      const anyResolves = refs.some((r) => resolveAnchor(repoRoot, r));
      if (!anyResolves) continue;
    }
    result2.push(edge);
    existingKeys.add(edgeKey2);
  }
  return { edges: result2 };
}
var fs21, path25, STOPWORDS;
var init_cross_link = __esm({
  "scripts/learn/cross-link.ts"() {
    fs21 = __toESM(require("fs"));
    path25 = __toESM(require("path"));
    init_schema();
    STOPWORDS = /* @__PURE__ */ new Set([
      // Linguistic stop-words
      "a",
      "an",
      "the",
      "is",
      "are",
      "was",
      "were",
      "be",
      "been",
      "it",
      "its",
      "of",
      "in",
      "to",
      "for",
      "on",
      "at",
      "by",
      "and",
      "or",
      "not",
      "so",
      "no",
      "never",
      "every",
      "all",
      "any",
      "each",
      "that",
      "this",
      "these",
      "those",
      "has",
      "have",
      "had",
      "do",
      "does",
      "did",
      "will",
      "would",
      "could",
      "should",
      "may",
      "might",
      "must",
      "can",
      "with",
      "from",
      "before",
      "after",
      "once",
      "which",
      "what",
      "when",
      "where",
      "who",
      "how",
      "as",
      "only",
      // Generic tech terms — too common to be a discriminative signal
      "event",
      "events",
      "data",
      "type",
      "types",
      "valid",
      "check",
      "error",
      "value",
      "object",
      "input",
      "output",
      "result",
      "handle",
      "create",
      "update",
      "delete",
      "process",
      "service",
      "request",
      "response",
      "method",
      "class",
      "function",
      "return",
      "param",
      "item",
      "list",
      "node",
      "file",
      // Structural / pronoun fillers — too common to discriminate a wiki↔topic link
      // (Rule 6). Added per L14: "module" appears in every auto-named topic ("X
      // Module"), "wiki"/"page" in every wiki node, and the pronoun set survives the
      // 4-char floor without carrying signal.
      "module",
      "modules",
      "wiki",
      "page",
      "pages",
      "they",
      "them",
      "their",
      "there",
      "then",
      "than",
      "here",
      "such",
      "into",
      "your",
      "our",
      "also"
    ]);
  }
});

// src/domains/security/policy/safe-object.ts
var PROTO_POISON_KEYS;
var init_safe_object = __esm({
  "src/domains/security/policy/safe-object.ts"() {
    init_kernel();
    PROTO_POISON_KEYS = sealSet(["__proto__", "prototype", "constructor"], "PROTO_POISON_KEYS");
  }
});

// src/domains/security/injection/injection-guard.ts
var init_injection_guard = __esm({
  "src/domains/security/injection/injection-guard.ts"() {
  }
});

// src/domains/security/policy/authorization.ts
function buildTable() {
  const rows = [];
  for (const actor of ACTOR_KINDS) {
    for (const resource of RESOURCE_CLASSES) {
      rows.push({ id: `${actor}.${resource}.read`, actor, resource, operation: "read", cell: allow("reads are not governed by the table") });
      rows.push({ id: `${actor}.${resource}.write`, actor, resource, operation: "write", cell: WRITES[actor][resource] });
      const isTool = resource === "project_tool";
      rows.push({
        id: `${actor}.${resource}.call`,
        actor,
        resource,
        operation: "call",
        cell: isTool ? CALLS[actor] : deny("only project tools are called")
      });
      rows.push({
        id: `${actor}.${resource}.approve`,
        actor,
        resource,
        operation: "approve",
        cell: isTool ? APPROVE : deny("only project tools are approved")
      });
    }
  }
  return Object.freeze(rows.map((r) => Object.freeze(r)));
}
var ACTOR_KINDS, OPERATIONS, PREDICATES, AUTHORIZATION_SWITCHES, allow, ask, deny, allowIf, WRITES, CALLS, APPROVE, AUTHORIZATION_TABLE, BY_KEY, MACHINERY_AGENTS, LANE_ENV_VARS;
var init_authorization = __esm({
  "src/domains/security/policy/authorization.ts"() {
    init_state();
    ACTOR_KINDS = Object.freeze(["lead", "lane", "machinery"]);
    OPERATIONS = Object.freeze(["read", "write", "call", "approve"]);
    PREDICATES = Object.freeze([
      "own_run",
      "own_lane_files",
      "machinery_contract",
      "context_manager_path",
      "not_tool_approval",
      "approval_pin_matches",
      "definition_lists_tool"
    ]);
    AUTHORIZATION_SWITCHES = Object.freeze({
      /** The lead writes the wiki only through the journaled wiki write (`wiki-write`, commitWikiPage). */
      lead_wiki_direct_write_deny: true
    });
    allow = (reason) => Object.freeze({ effect: "allow", reason });
    ask = (reason) => Object.freeze({ effect: "ask", reason });
    deny = (reason, sw) => Object.freeze({ effect: "deny", reason, ...sw ? { switch: sw } : {} });
    allowIf = (reason, ...predicates) => Object.freeze({ effect: "allow_if", predicates: Object.freeze(predicates), reason });
    WRITES = {
      lead: {
        wiki: deny("the lead writes the wiki only through the journaled wiki write (`wiki-write`, commitWikiPage)", "lead_wiki_direct_write_deny"),
        knowledge: allow("the lead writes candidates and memory"),
        definitions: allowIf("agents, skills and tools are written by the creation skills; a tool's approval is a person's step", "not_tool_approval"),
        run_record: allowIf("the lead writes its own run", "own_run"),
        run_artifact: allowIf("the lead writes its own run's evidence", "own_run"),
        config: ask("durable config changes are confirmed by the operator"),
        work_record: allow("the lead writes initiatives and analysis"),
        machine_local: allow("machine-local state is Guild's own"),
        project_tool: deny("a project tool is changed through its definition, not written directly")
      },
      lane: {
        wiki: deny("a lane worker may not write the wiki; it stages a candidate for the lead to promote (KTD35)"),
        knowledge: allow("a lane worker stages candidates and memory"),
        definitions: deny("a lane worker does not write agents, skills or tools"),
        run_record: allowIf("a lane worker writes only its own lane's files", "own_lane_files"),
        run_artifact: allowIf("a lane worker writes only its own lane's files", "own_lane_files"),
        config: deny("a lane worker does not change durable config"),
        work_record: allow("a lane worker may record its work"),
        machine_local: allow("machine-local state is Guild's own"),
        project_tool: deny("a project tool is changed through its definition, not written directly")
      },
      machinery: {
        wiki: deny("machinery agents never write the wiki"),
        knowledge: allowIf("machinery agents write knowledge only as their contract allows", "machinery_contract"),
        definitions: deny("machinery agents never write agents, skills or tools"),
        run_record: deny("machinery agents read the run record, never write it"),
        run_artifact: allowIf("machinery agents write run evidence only under context-manager's declared paths", "context_manager_path"),
        config: deny("machinery agents never change config"),
        work_record: allowIf("machinery agents write work records only as their contract allows", "machinery_contract"),
        machine_local: allow("machine-local state is Guild's own"),
        project_tool: deny("a project tool is changed through its definition, not written directly")
      }
    };
    CALLS = {
      lead: allowIf("the lead runs a project tool whose approval pin matches its definition", "approval_pin_matches"),
      lane: allowIf("a lane worker runs only pinned project tools its definition lists", "approval_pin_matches", "definition_lists_tool"),
      machinery: deny("machinery agents run no project tools")
    };
    APPROVE = deny("a tool's approval.json is written only by `guild tool approve`, run by a person at a terminal");
    AUTHORIZATION_TABLE = Object.freeze(buildTable());
    BY_KEY = new Map(AUTHORIZATION_TABLE.map((r) => [`${r.actor}|${r.resource}|${r.operation}`, r]));
    MACHINERY_AGENTS = Object.freeze(["advisor", "context-manager", "developer", "team-lead"]);
    LANE_ENV_VARS = Object.freeze(["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID"]);
  }
});

// src/domains/security/scrub/redact-log.ts
function redactTokenShapes(input) {
  let out = input;
  for (const re of TOKEN_SHAPE_PATTERNS) {
    out = out.replace(new RegExp(re.source, re.flags), TOKEN_REDACTED);
  }
  return out;
}
function redactHomeDirPaths(input) {
  return input.replace(HOME_DIR_PATTERN, (_match, root, dir) => {
    return `${root}/${dir}/${PATH_REDACTED}`;
  });
}
function redactKeyValueSecrets(input) {
  return input.replace(
    KV_SECRET_PATTERN,
    (_match, key, sep16) => `${key}${sep16}${KV_REDACTED}`
  );
}
function allWordsWordish(words) {
  let opaqueBudget = 1;
  for (const word of words) {
    if (word.length === 0 || word.length >= 20) return false;
    let upper = 0;
    let lower = 0;
    let digits = 0;
    for (const ch of word) {
      if (ch >= "a" && ch <= "z") lower++;
      else if (ch >= "A" && ch <= "Z") upper++;
      else digits++;
    }
    if (lower === 0) {
      if (word.length > 8) return false;
      if (word.length > 2 && --opaqueBudget < 0) return false;
    } else if (upper > 3 || digits > 4) {
      return false;
    }
  }
  return true;
}
function isSafeDotGuildToken(token) {
  const normalized = token.replace(/^(?:\.{1,2}\/)?\.guild\//, "");
  const root = normalized.split("/", 1)[0] ?? "";
  if (!DOT_GUILD_ROOTS.has(root)) return false;
  const runNormalized = normalized.replace(
    /(^|\/)run-\d{8}-\d{6}-/g,
    "$1run-"
  );
  const words = runNormalized.split(/[/._-]+/).filter(Boolean);
  let opaqueBudget = 1;
  let numericWords = 0;
  for (const word of words) {
    if (word.length === 0 || word.length >= 20) return false;
    if (/^[a-z][a-z0-9]*$/.test(word)) continue;
    if (/^\d+$/.test(word)) {
      numericWords += 1;
      if (numericWords > 3) return false;
      if (word.length > 2 && --opaqueBudget < 0) return false;
      continue;
    }
    if (/^[A-Z][A-Z0-9]{0,7}$/.test(word)) {
      if (word.length > 2 && --opaqueBudget < 0) return false;
      continue;
    }
    return false;
  }
  return true;
}
function isRelativePathToken(candidate, fullInput, matchIndex) {
  if (candidate.includes("+") || candidate.includes("=")) return false;
  let start = matchIndex;
  const startFloor = Math.max(0, matchIndex - MAX_PATH_TOKEN_LEN);
  while (start > startFloor && PATH_TOKEN_CHAR.test(fullInput[start - 1])) start--;
  if (start === startFloor && start > 0 && PATH_TOKEN_CHAR.test(fullInput[start - 1])) {
    return false;
  }
  let end = matchIndex + candidate.length;
  const endCeil = Math.min(fullInput.length, end + MAX_PATH_TOKEN_LEN);
  while (end < endCeil && PATH_TOKEN_CHAR.test(fullInput[end])) end++;
  if (end === endCeil && end < fullInput.length && PATH_TOKEN_CHAR.test(fullInput[end])) {
    return false;
  }
  const token = fullInput.slice(start, end);
  if (token.length > MAX_PATH_TOKEN_LEN) return false;
  const isDotGuildPath = DOT_GUILD_PATH_SHAPE.test(token);
  if (!PATH_SHAPE.test(token) && !isDotGuildPath) return false;
  const slashCount = token.split("/").length - 1;
  if (slashCount < 2 && !PATH_EXTENSION.test(token)) return false;
  if (isDotGuildPath) return isSafeDotGuildToken(token);
  return allWordsWordish(token.split(/[/._-]+/).filter(Boolean));
}
function isWhitelistedHighEntropy(candidate, fullInput, matchIndex) {
  if (matchIndex >= 4 && fullInput.slice(matchIndex - 4, matchIndex) === "run-") {
    return true;
  }
  const lookBackStart = Math.max(0, matchIndex - 16);
  const before = fullInput.slice(lookBackStart, matchIndex).toLowerCase();
  if (/\b(commit|sha|tree|parent|head|merge|object|branch)\s*[:=]?\s*$/.test(before)) {
    return true;
  }
  if (/^[0-9a-f]{40}$/.test(candidate) || /^[0-9a-f]{64}$/.test(candidate)) {
    return true;
  }
  if (isRelativePathToken(candidate, fullInput, matchIndex)) {
    return true;
  }
  return false;
}
function redactHighEntropy(input) {
  return input.replace(HIGH_ENTROPY_PATTERN, (match, offset) => {
    if (isWhitelistedHighEntropy(match, input, offset)) {
      return match;
    }
    return HIGH_ENTROPY_REDACTED;
  });
}
function truncateToCap(input, cap = FIELD_SIZE_CAP_BYTES) {
  const byteLen = Buffer.byteLength(input, "utf8");
  if (byteLen <= cap) return input;
  const buf = Buffer.from(input, "utf8");
  const truncated = buf.slice(0, cap).toString("utf8");
  const cleaned = truncated.replace(/\uFFFD+$/u, "");
  return cleaned + TRUNCATION_SUFFIX;
}
function redactField(input, cap = FIELD_SIZE_CAP_BYTES) {
  if (typeof input !== "string") return input;
  let out = redactTokenShapes(input);
  out = redactHomeDirPaths(out);
  out = redactKeyValueSecrets(out);
  out = redactHighEntropy(out);
  out = truncateToCap(out, cap);
  return out;
}
var TOKEN_REDACTED, PATH_REDACTED, KV_REDACTED, HIGH_ENTROPY_REDACTED, TRUNCATION_SUFFIX, FIELD_SIZE_CAP_BYTES, TOKEN_SHAPE_PATTERNS, SENSITIVE_HOME_DIRS, HOME_DIR_PATTERN, KV_SECRET_PATTERN, PATH_TOKEN_CHAR, PATH_SHAPE, DOT_GUILD_PATH_SHAPE, DOT_GUILD_ROOTS, PATH_EXTENSION, MAX_PATH_TOKEN_LEN, HIGH_ENTROPY_PATTERN, REDACTABLE_FIELD_NAMES, REDACTABLE_FIELDS;
var init_redact_log = __esm({
  "src/domains/security/scrub/redact-log.ts"() {
    init_kernel();
    TOKEN_REDACTED = "[REDACTED_TOKEN]";
    PATH_REDACTED = "[REDACTED]";
    KV_REDACTED = "[REDACTED]";
    HIGH_ENTROPY_REDACTED = "<HIGH_ENTROPY_REDACTED>";
    TRUNCATION_SUFFIX = "... [TRUNCATED]";
    FIELD_SIZE_CAP_BYTES = 4 * 1024;
    TOKEN_SHAPE_PATTERNS = Object.freeze([
      Object.freeze(/Authorization:\s*Bearer\s+[A-Za-z0-9._\-+/=]+/g),
      Object.freeze(/\bBearer\s+[A-Za-z0-9._\-+/=]{16,}/g),
      Object.freeze(/\bsk-(ant-)?[A-Za-z0-9_-]{20,}/g),
      Object.freeze(/\bghp_[A-Za-z0-9]{36}\b/g),
      Object.freeze(/\bgh[suor]_[A-Za-z0-9]{36}\b/g),
      Object.freeze(/\bgithub_pat_[A-Za-z0-9_]{82}\b/g),
      Object.freeze(/\bxox[bp]-[A-Za-z0-9-]{10,}/g),
      Object.freeze(/\bAKIA[0-9A-Z]{16}\b/g),
      Object.freeze(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g),
      // Guild session tokens, by form, and the value given to --session.
      Object.freeze(/\bgst_[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/g),
      Object.freeze(/(?<=--session(?:=|\s+))(?!\x5BREDACTED)["']?[^\s"'\x5B]+/g)
    ]);
    SENSITIVE_HOME_DIRS = Object.freeze([
      ".claude",
      ".codex",
      ".ssh",
      ".aws",
      ".gnupg"
    ]);
    HOME_DIR_PATTERN = /(~|\/Users\/[^/\s]+|\/home\/[^/\s]+)\/(\.claude|\.codex|\.ssh|\.aws|\.gnupg)\/[^\s'"]+/g;
    KV_SECRET_PATTERN = /\b(password|token|api[_-]?key|secret|authorization|bearer)(\s*[:=]\s*)(\S+)/gi;
    PATH_TOKEN_CHAR = /[A-Za-z0-9._/-]/;
    PATH_SHAPE = /^(?:\.{1,2}\/)?[A-Za-z0-9_][A-Za-z0-9._-]*(?:\/[A-Za-z0-9._-]+)+$/;
    DOT_GUILD_PATH_SHAPE = /^(?:\.{1,2}\/)?\.guild(?:\/[A-Za-z0-9._-]+)+$/;
    DOT_GUILD_ROOTS = /* @__PURE__ */ new Set([
      "agents",
      "artifacts",
      "context",
      "evolve",
      "indexes",
      "init",
      "initiatives",
      "knowledge",
      "loops",
      "memory",
      "plan",
      "prd",
      "raw",
      "reflections",
      "runs",
      "skills",
      "spec",
      "team",
      "teams",
      "wiki",
      "workflows",
      "workspace",
      "workspace-knowledge"
    ]);
    PATH_EXTENSION = /\.[A-Za-z0-9]{1,8}$/;
    MAX_PATH_TOKEN_LEN = 512;
    HIGH_ENTROPY_PATTERN = /[A-Za-z0-9+/=]{20,}/g;
    REDACTABLE_FIELD_NAMES = Object.freeze([
      "command_redacted",
      "result_excerpt_redacted",
      "payload_excerpt_redacted",
      "prompt_excerpt",
      "assumption_text",
      "result"
    ]);
    REDACTABLE_FIELDS = sealSet(REDACTABLE_FIELD_NAMES, "REDACTABLE_FIELDS");
  }
});

// src/domains/security/scrub/secrets.ts
function applySecretsPolicy(value, policy, opts) {
  if (typeof value !== "string") {
    return { value: typeof value === "string" ? value : String(value ?? ""), ok: true, failures: [] };
  }
  let out = redactField(value, opts?.noTruncate ? Number.POSITIVE_INFINITY : void 0);
  const failures = [];
  for (const pat of policy.redaction_patterns) {
    let re;
    try {
      re = new RegExp(pat, "g");
    } catch (err) {
      failures.push(`${pat}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    try {
      out = out.replace(re, "[REDACTED]");
    } catch (err) {
      failures.push(`${pat}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { value: out, ok: failures.length === 0, failures };
}
var init_secrets = __esm({
  "src/domains/security/scrub/secrets.ts"() {
    init_redact_log();
  }
});

// src/domains/security/policy/config.ts
function securityDefaults() {
  return {
    bypass_permissions_policy: "audit",
    secrets_policy: {
      env_allowlist: [],
      redaction_patterns: [],
      fail_mode_durable: "closed",
      fail_mode_telemetry: "open"
    },
    tool_description_hashes: {},
    mcp_availability: {
      stdio_available: true,
      http_available: false,
      bridge_package: null
    },
    allowed_tools: []
  };
}
function isPlainObject2(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function isStringArray(v) {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}
function parseSecurityConfig(parsed) {
  const out = securityDefaults();
  if (!isPlainObject2(parsed)) return out;
  if (isPlainObject2(parsed["security"])) {
    const bpp = parsed["security"]["bypass_permissions_policy"];
    if (bpp === "deny" || bpp === "audit" || bpp === "allow") {
      out.bypass_permissions_policy = bpp;
    }
  }
  if (isPlainObject2(parsed["secrets_policy"])) {
    const sp = parsed["secrets_policy"];
    if (isStringArray(sp["env_allowlist"])) out.secrets_policy.env_allowlist = sp["env_allowlist"];
    if (isStringArray(sp["redaction_patterns"])) {
      out.secrets_policy.redaction_patterns = sp["redaction_patterns"];
    }
    if (sp["fail_mode_durable"] === "closed" || sp["fail_mode_durable"] === "open") {
      out.secrets_policy.fail_mode_durable = sp["fail_mode_durable"];
    }
    if (sp["fail_mode_telemetry"] === "open" || sp["fail_mode_telemetry"] === "closed") {
      out.secrets_policy.fail_mode_telemetry = sp["fail_mode_telemetry"];
    }
  }
  if (isPlainObject2(parsed["defaults"])) {
    const defs = parsed["defaults"];
    if (isStringArray(defs["allowed_tools"])) {
      out.allowed_tools = defs["allowed_tools"];
    }
  }
  if (isPlainObject2(parsed["mcp"])) {
    const mcp = parsed["mcp"];
    if (isPlainObject2(mcp["tool_description_hashes"])) {
      const hashes = {};
      for (const [k, v] of Object.entries(mcp["tool_description_hashes"])) {
        if (typeof v === "string") hashes[k] = v;
      }
      out.tool_description_hashes = hashes;
    }
    if (typeof mcp["stdio_available"] === "boolean") {
      out.mcp_availability.stdio_available = mcp["stdio_available"];
    }
    if (typeof mcp["http_available"] === "boolean") {
      out.mcp_availability.http_available = mcp["http_available"];
    }
    if (mcp["bridge_package"] === null || typeof mcp["bridge_package"] === "string") {
      out.mcp_availability.bridge_package = mcp["bridge_package"];
    }
  }
  return out;
}
function readSecurityConfig(cwd) {
  const settingsPath = path29.join(durableGuildDir(resolveGuildRoot(cwd)), "settings.json");
  let raw;
  try {
    raw = fs24.readFileSync(settingsPath, "utf8");
  } catch {
    return securityDefaults();
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return securityDefaults();
  }
  return parseSecurityConfig(parsed);
}
var fs24, path29;
var init_config = __esm({
  "src/domains/security/policy/config.ts"() {
    fs24 = __toESM(require("node:fs"));
    path29 = __toESM(require("node:path"));
    init_state();
    init_state();
  }
});

// src/domains/security/events/events.ts
function normalizeSecurityHostId(value) {
  const s = value.trim();
  if (KNOWN_GUILD_HOST_ID_SET.has(s)) return s;
  return LEGACY_HOST_ALIASES[s] ?? null;
}
function resolveHostResolution(env) {
  const explicit = (env["GUILD_HOST_ID"] ?? "").trim();
  if (explicit.length > 0) return { id: explicit, degraded: false, rawUnknown: "" };
  const rawHost = (env["GUILD_HOST"] ?? "").trim().toLowerCase();
  if (rawHost.length === 0) return { id: "claude-code-cli", degraded: false, rawUnknown: "" };
  const normalized = normalizeSecurityHostId(rawHost);
  if (normalized) return { id: normalized, degraded: false, rawUnknown: "" };
  return { id: rawHost, degraded: true, rawUnknown: rawHost };
}
function resolveHostId() {
  return resolveHostResolution(processEnv()).id;
}
function buildSecurityEvent(input) {
  const rec = {
    schema_version: SECURITY_EVENT_SCHEMA_VERSION,
    ts: (/* @__PURE__ */ new Date()).toISOString(),
    run_id: input.run_id,
    event_type: input.event_type,
    decision: input.decision,
    tool: input.tool,
    detail: redactField(input.detail ?? ""),
    host: typeof input.host === "string" && input.host.length > 0 ? input.host : resolveHostId()
  };
  if (typeof input.lane_id === "string" && input.lane_id.length > 0) rec.lane_id = input.lane_id;
  if (input.policy !== void 0) rec.policy = input.policy;
  if (typeof input.permission_mode === "string" && input.permission_mode.length > 0) {
    rec.permission_mode = input.permission_mode;
  }
  if (typeof input.dispatch_rung === "string" && input.dispatch_rung.length > 0) {
    rec.dispatch_rung = input.dispatch_rung;
  }
  return rec;
}
function appendSecurityEvent(runDir2, record) {
  try {
    const logsDir = path30.join(runDir2, "logs");
    const target = path30.join(logsDir, "security-events.jsonl");
    guardRunWrite(target, () => {
      fs25.mkdirSync(logsDir, { recursive: true });
      fs25.appendFileSync(target, JSON.stringify(record) + "\n", "utf8");
    });
    return true;
  } catch (err) {
    process.stderr.write(
      `warn: [security-events] write failed: ${err instanceof Error ? err.message : String(err)}
`
    );
    return false;
  }
}
var fs25, path30, SECURITY_EVENT_TYPES, SECURITY_EVENT_SCHEMA_VERSION, KNOWN_GUILD_HOST_KINDS, KNOWN_GUILD_HOST_ID_SET, LEGACY_HOST_ALIASES;
var init_events = __esm({
  "src/domains/security/events/events.ts"() {
    fs25 = __toESM(require("node:fs"));
    path30 = __toESM(require("node:path"));
    init_state();
    init_redact_log();
    init_state();
    SECURITY_EVENT_TYPES = Object.freeze([
      "capability_scope_violation",
      "capability_scope_degrade",
      "bypass_permission_allowed",
      "mcp_description_mismatch",
      "mcp_description_unverifiable",
      "mcp_description_unpinned",
      "secret_scrub_failure",
      "injection_attempt_detected",
      "secret_scrub_blocked",
      "recall_quarantine",
      "dispatch_attribution_missing",
      "backend_degradation",
      "tier_dispatch_untiered",
      "harvest_promoted",
      "harvest_refused",
      "playbook_auto_replace",
      "wiki_cas_conflict",
      "harvest_reverted",
      "lane_wiki_write_refused",
      "queue_drain_refused"
    ]);
    SECURITY_EVENT_SCHEMA_VERSION = "guild.security_event.v1";
    KNOWN_GUILD_HOST_KINDS = Object.freeze([
      "claude-code-cli",
      "codex-cli",
      "pi-cli",
      "antigravity-cli",
      "agents-file",
      "claude-code-app",
      "claude-code-web",
      "codex-app",
      "claude-ai-connector"
    ]);
    KNOWN_GUILD_HOST_ID_SET = new Set(KNOWN_GUILD_HOST_KINDS);
    LEGACY_HOST_ALIASES = {
      claude: "claude-code-cli",
      "claude-code-desktop": "claude-code-app",
      codex: "codex-cli",
      "codex-plugin": "codex-cli",
      agents: "agents-file",
      ".agents": "agents-file",
      pi: "pi-cli",
      antigravity: "antigravity-cli",
      "antigravity-2": "antigravity-cli"
    };
  }
});

// src/domains/security/scrub/secret-patterns.ts
var SECRET_PATTERNS;
var init_secret_patterns = __esm({
  "src/domains/security/scrub/secret-patterns.ts"() {
    SECRET_PATTERNS = Object.freeze([
      // NOTE: labels deliberately drop the `=` so the redaction replacement
      // (e.g. `<REDACTED:password-assignment>`) cannot itself re-match the pattern
      // on a subsequent scrub pass. Idempotency depends on this — every label below
      // is checked against every pattern above it, and none re-matches.
      Object.freeze([Object.freeze(/password\s*=\s*["']?[^\s"']{6,}/), "password-assignment"]),
      Object.freeze([Object.freeze(/api_key\s*=\s*["']?[^\s"']{6,}/i), "api_key-assignment"]),
      Object.freeze([Object.freeze(/secret\s*=\s*["']?[^\s"']{8,}/i), "secret-assignment"]),
      Object.freeze([Object.freeze(/AKIA[0-9A-Z]{16}/), "AWS access key"]),
      Object.freeze([Object.freeze(/AIza[0-9A-Za-z_-]{35}/), "GCP API key"]),
      Object.freeze([Object.freeze(/ghp_[0-9A-Za-z]{36}/), "GitHub personal access token"]),
      Object.freeze([Object.freeze(/ghs_[0-9A-Za-z]{36}/), "GitHub server token"]),
      Object.freeze([Object.freeze(/-----BEGIN (?:RSA |EC )?PRIVATE KEY/), "PEM private key block"]),
      // ── Provider credential / bearer-token forms (T6B-R1-B1) ─────────────────
      // Round-1 review proved the list above blind to the shapes an inspection
      // surface is most likely to echo out of a persisted artifact: an
      // `Authorization: Bearer …` header, a `sk-…` provider key, and the
      // `<something>_token = …` assignment family. A display surface that renders
      // a persisted evidence string verbatim leaked all three past the applier.
      //
      // Every pattern is anchored on the CREDENTIAL PREFIX (not on entropy) so it
      // stays specific, and each replacement label is inert against every pattern
      // in this list (no whitespace/`:`/`=` follows the trigger word in a label),
      // which is what keeps `redact` idempotent.
      Object.freeze([Object.freeze(/\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/i), "bearer-token"]),
      Object.freeze([Object.freeze(/\bauthorization\s*:\s*["']?[A-Za-z0-9._~+/=-]{12,}/i), "authorization-header"]),
      Object.freeze([Object.freeze(/\b(?:auth|access|refresh|id|api|bearer|session)[-_]?token\s*[:=]\s*["']?[^\s"',]{8,}/i), "token-assignment"]),
      // OpenAI/Anthropic-style provider keys: sk-…, sk-proj-…, sk-ant-….
      Object.freeze([Object.freeze(/\bsk-[A-Za-z0-9_-]{12,}/), "provider-api-key"]),
      Object.freeze([Object.freeze(/\bxox[abprs]-[A-Za-z0-9-]{10,}/), "Slack token"]),
      Object.freeze([Object.freeze(/\bgh[uor]_[0-9A-Za-z]{36}/), "GitHub token"]),
      Object.freeze([Object.freeze(/\bglpat-[0-9A-Za-z_-]{20}/), "GitLab personal access token"]),
      Object.freeze([Object.freeze(/\bnpm_[0-9A-Za-z]{36}/), "npm token"]),
      Object.freeze([Object.freeze(/\bhf_[0-9A-Za-z]{34}/), "HuggingFace token"]),
      // ── Personally identifying forms retained by public evidence projections ─
      // Task objectives and handoff prose are operator-authored and can contain
      // direct contact details or tenant identifiers. Those artifacts are copied
      // into migration evidence, so the share scrubber must recognize them before
      // publication. Keep the patterns prefix-shaped and their labels inert so the
      // redaction remains deterministic and idempotent.
      Object.freeze([Object.freeze(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i), "email-address"]),
      Object.freeze([Object.freeze(/\b(?:acct|cus|cust|usr)_[A-Za-z0-9][A-Za-z0-9_-]{4,}\b/i), "customer-identifier"]),
      Object.freeze([Object.freeze(/\b(?:customer|account|user)[_-]?id\s*[:=]\s*["']?[A-Za-z0-9][A-Za-z0-9._-]{3,}/i), "customer-identifier"]),
      // Guild session tokens: matched on their fixed form alone, so neither the
      // long-hex exemption nor an entropy heuristic decides them. The value after
      // --session is matched too, whatever it looks like.
      Object.freeze([Object.freeze(/\bgst_[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/), "Guild session token"]),
      Object.freeze([Object.freeze(/--session(?:=|\s+)(?!<REDACTED)["']?[^\s"'<]+/), "Guild session argument"]),
      // High-entropy string heuristic: 40+ hex chars (SHA-like)
      Object.freeze([Object.freeze(/\b[0-9a-f]{40,}\b/), "high-entropy hex string (potential secret)"])
    ]);
  }
});

// src/domains/security/scrub/scrub-redact.ts
var init_scrub_redact = __esm({
  "src/domains/security/scrub/scrub-redact.ts"() {
    init_secret_patterns();
    init_state();
  }
});

// src/domains/security/policy/share-set.ts
var path31, SHARED_SCRUBBED_NAMES, CANONICAL_RUN_LOG, UNSHARED_RUN_CONTAINERS;
var init_share_set = __esm({
  "src/domains/security/policy/share-set.ts"() {
    path31 = __toESM(require("path"));
    init_kernel();
    init_scrub_redact();
    SHARED_SCRUBBED_NAMES = sealSet([
      "verify.md",
      "review.md",
      "provenance.json",
      "summary.md",
      "run.yaml",
      "run-meta.json",
      "run-state.json",
      // 3.4.0 lifetime and gate records: what a shared run concluded, and from what.
      "disposition.json",
      "transitions.jsonl",
      "assumptions.md"
    ], "SHARED_SCRUBBED_NAMES");
    CANONICAL_RUN_LOG = path31.join("logs", "v1.4-events.jsonl");
    UNSHARED_RUN_CONTAINERS = sealSet(["_failed-start", "_archive"], "UNSHARED_RUN_CONTAINERS");
  }
});

// src/domains/security/scrub/prose-scrub.ts
function isProseScrubTarget(surface, absPath) {
  return surface !== null && PROSE_SURFACES.has(surface) && PROSE_EXTENSION.test(absPath);
}
function lineStarts(content) {
  const starts = [0];
  for (let i = 0; i < content.length; i++) if (content[i] === "\n") starts.push(i + 1);
  return starts;
}
function locate(starts, offset) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = lo + hi + 1 >> 1;
    if (starts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return { line: lo + 1, column: offset - starts[lo] + 1 };
}
function collect(content, source, flags, category, hits, starts) {
  const re = new RegExp(source, flags.includes("g") ? flags : flags + "g");
  let m;
  while ((m = re.exec(content)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    if (!hits.has(m.index)) hits.set(m.index, { ...locate(starts, m.index), length: m[0].length, category });
  }
}
function evaluateProseContent(content, policy) {
  const starts = lineStarts(content);
  const hits = /* @__PURE__ */ new Map();
  for (const [re, label] of PROSE_CREDENTIAL_PATTERNS) collect(content, re.source, re.flags, label, hits, starts);
  const failures = [];
  policy.redaction_patterns.forEach((pat, i) => {
    try {
      new RegExp(pat, "g");
    } catch {
      failures.push(`redaction_patterns[${i}] is not a valid regular expression`);
      return;
    }
    collect(content, pat, "g", `secrets_policy.redaction_patterns[${i}]`, hits, starts);
  });
  const spans = [...hits.entries()].sort((a, b) => a[0] - b[0]).map(([, s]) => s);
  return { ok: spans.length === 0 && failures.length === 0, spans, failures };
}
function describeProseRefusal(verdict, fileLabel) {
  const parts = verdict.spans.map((s) => `line ${s.line}, column ${s.column} (${s.category}, ${s.length} chars)`);
  const spanText = parts.length > 0 ? `: credential shape at ${parts.join("; ")}` : "";
  const failText = verdict.failures.length > 0 ? `${parts.length > 0 ? ";" : ":"} secrets_policy has an invalid pattern (${verdict.failures.join("; ")}), so durable prose fails closed` : "";
  return `prose write to ${fileLabel} refused${spanText}${failText}. Prose is never rewritten in place; remove the span and retry.`;
}
var PROSE_SURFACES, PROSE_EXTENSION, PROSE_SECRET_LABELS, TOKEN_SHAPE_EXTRAS, PROSE_CREDENTIAL_PATTERNS, PROSE_WRITE_TOOLS;
var init_prose_scrub = __esm({
  "src/domains/security/scrub/prose-scrub.ts"() {
    init_kernel();
    init_state();
    init_secret_patterns();
    init_redact_log();
    init_share_set();
    PROSE_SURFACES = /* @__PURE__ */ new Set(["wiki", "review", "handoff"]);
    PROSE_EXTENSION = /\.(?:md|markdown)$/i;
    PROSE_SECRET_LABELS = /* @__PURE__ */ new Set([
      "password-assignment",
      "api_key-assignment",
      "secret-assignment",
      "AWS access key",
      "GCP API key",
      "GitHub personal access token",
      "GitHub server token",
      "PEM private key block",
      "bearer-token",
      "provider-api-key",
      "Slack token",
      "GitHub token",
      "GitLab personal access token",
      "npm token",
      "HuggingFace token",
      "Guild session token",
      "Guild session argument"
    ]);
    TOKEN_SHAPE_EXTRAS = [
      ["\\bgithub_pat_", "GitHub fine-grained token"],
      ["\\beyJ", "JWT"]
    ];
    PROSE_CREDENTIAL_PATTERNS = deepFreeze([
      // The canonical password form is case-sensitive; prose also catches `PASSWORD=`.
      ...SECRET_PATTERNS.filter(([, label]) => PROSE_SECRET_LABELS.has(label)).map(
        ([re, label]) => re.flags.includes("i") ? [re, label] : Object.freeze([new RegExp(re.source, re.flags + "i"), label])
      ),
      ...TOKEN_SHAPE_EXTRAS.flatMap(
        ([prefix, label]) => TOKEN_SHAPE_PATTERNS.filter((re) => re.source.startsWith(prefix)).map(
          (re) => Object.freeze([re, label])
        )
      )
    ]);
    PROSE_WRITE_TOOLS = sealSet(["Write", "Edit", "MultiEdit"]);
  }
});

// src/domains/security/scrub/scrubbed-write.ts
function guildRootFromRunDir(runDir2) {
  return path32.resolve(runDir2, "../../..");
}
function writeScrubApprovalRequest(runDir2, runId, surface, outPath, laneId) {
  try {
    const approvalDir = path32.join(runDir2, "agent-bus", "approvals");
    guardRunWrite(approvalDir, () => fs26.mkdirSync(approvalDir, { recursive: true }));
    const ts = (/* @__PURE__ */ new Date()).toISOString();
    const safeTs = ts.replace(/[:.]/g, "-");
    const fileName = `${safeTs}-scrub-blocked.json`;
    const record = {
      schema_version: "guild.approval_request.v1",
      ts,
      run_id: runId,
      tool: "scrubbedWrite",
      reason: `Secret scrub failed for durable surface "${surface}" \u2014 write blocked. Human review required. Path: ${path32.basename(outPath)}`,
      permission_mode: "blocked",
      surface
    };
    if (laneId) record["lane_id"] = laneId;
    const rawContent = JSON.stringify(record, null, 2) + "\n";
    let content = rawContent;
    try {
      const secConfig = readSecurityConfig(guildRootFromRunDir(runDir2));
      const scrubResult = applySecretsPolicy(rawContent, secConfig.secrets_policy, { noTruncate: true });
      content = scrubResult.value;
    } catch {
    }
    const target = path32.join(approvalDir, fileName);
    guardRunWrite(target, () => fs26.writeFileSync(target, content, "utf8"));
  } catch {
  }
}
function scrubbedWrite(outPath, content, opts) {
  const guildRoot = guildRootFromRunDir(opts.runDir);
  let policy;
  try {
    const secConfig = readSecurityConfig(guildRoot);
    policy = secConfig.secrets_policy;
  } catch {
    policy = {
      env_allowlist: [],
      redaction_patterns: [],
      fail_mode_durable: "closed",
      fail_mode_telemetry: "open"
    };
  }
  if (isProseScrubTarget(opts.surface, outPath)) {
    return proseWrite(outPath, content, policy, opts);
  }
  const scrubResult = applySecretsPolicy(content, policy, { noTruncate: true });
  const failMode = opts.surface === "telemetry" ? policy.fail_mode_telemetry : policy.fail_mode_durable;
  if (scrubResult.ok) {
    try {
      guardRunWrite(outPath, () => {
        fs26.mkdirSync(path32.dirname(outPath), { recursive: true });
        fs26.writeFileSync(outPath, scrubResult.value, "utf8");
      });
    } catch (err) {
      process.stderr.write(
        `[scrubbed-write] ERROR: write failed for surface "${opts.surface}" at ${outPath}: ${err instanceof Error ? err.message : String(err)}
`
      );
      return { written: false, blocked: false };
    }
    const result2 = { written: true, blocked: false };
    if (opts.surface === "bus") {
      result2.sha256 = crypto8.createHash("sha256").update(scrubResult.value, "utf8").digest("hex");
    }
    return result2;
  }
  if (failMode === "open") {
    process.stderr.write(
      `[scrubbed-write] WARN: secret scrub custom-pattern failure for surface "${opts.surface}" at ${path32.basename(outPath)} \u2014 writing built-in-redacted content (fail-open). Failures: ${scrubResult.failures.join("; ")}
`
    );
    try {
      guardRunWrite(outPath, () => {
        fs26.mkdirSync(path32.dirname(outPath), { recursive: true });
        fs26.writeFileSync(outPath, scrubResult.value, "utf8");
      });
    } catch (err) {
      process.stderr.write(
        `[scrubbed-write] ERROR: fail-open write failed: ${err instanceof Error ? err.message : String(err)}
`
      );
      return { written: false, blocked: false };
    }
    try {
      const evt = buildSecurityEvent({
        run_id: opts.runId,
        lane_id: opts.laneId,
        event_type: "secret_scrub_blocked",
        decision: "degraded",
        tool: "scrubbedWrite",
        detail: `Secret scrub custom-pattern failure (fail-open) for surface "${opts.surface}" at ${path32.basename(outPath)}. Built-in-redacted content written.`,
        permission_mode: "degraded"
      });
      appendSecurityEvent(opts.runDir, evt);
    } catch {
    }
    const result2 = { written: true, blocked: false };
    if (opts.surface === "bus") {
      result2.sha256 = crypto8.createHash("sha256").update(scrubResult.value, "utf8").digest("hex");
    }
    return result2;
  }
  process.stderr.write(
    `[scrubbed-write] BLOCKED: secret scrub failed for durable surface "${opts.surface}" at ${outPath} \u2014 file NOT written. Failures: ${scrubResult.failures.join("; ")}
`
  );
  try {
    const evt = buildSecurityEvent({
      run_id: opts.runId,
      lane_id: opts.laneId,
      event_type: "secret_scrub_blocked",
      decision: "blocked",
      tool: "scrubbedWrite",
      detail: `Secret scrub failed for durable surface "${opts.surface}" at ${path32.basename(outPath)} \u2014 write blocked (fail-closed).`,
      permission_mode: "blocked"
    });
    appendSecurityEvent(opts.runDir, evt);
  } catch {
  }
  writeScrubApprovalRequest(opts.runDir, opts.runId, opts.surface, outPath, opts.laneId);
  return { written: false, blocked: true };
}
function proseWrite(outPath, content, policy, opts) {
  const verdict = evaluateProseContent(content, policy);
  if (verdict.ok) {
    try {
      guardRunWrite(outPath, () => {
        fs26.mkdirSync(path32.dirname(outPath), { recursive: true });
        fs26.writeFileSync(outPath, content, "utf8");
      });
    } catch (err) {
      process.stderr.write(
        `[scrubbed-write] ERROR: write failed for surface "${opts.surface}" at ${outPath}: ${err instanceof Error ? err.message : String(err)}
`
      );
      return { written: false, blocked: false };
    }
    return { written: true, blocked: false };
  }
  const refusal = describeProseRefusal(verdict, path32.basename(outPath));
  process.stderr.write(`[scrubbed-write] BLOCKED: ${refusal}
`);
  try {
    appendSecurityEvent(
      opts.runDir,
      buildSecurityEvent({
        run_id: opts.runId,
        lane_id: opts.laneId,
        event_type: "secret_scrub_blocked",
        decision: "blocked",
        tool: "scrubbedWrite",
        detail: refusal,
        permission_mode: "blocked"
      })
    );
  } catch {
  }
  writeScrubApprovalRequest(opts.runDir, opts.runId, opts.surface, outPath, opts.laneId);
  return { written: false, blocked: true, refusal };
}
var fs26, path32, crypto8;
var init_scrubbed_write = __esm({
  "src/domains/security/scrub/scrubbed-write.ts"() {
    fs26 = __toESM(require("node:fs"));
    path32 = __toESM(require("node:path"));
    crypto8 = __toESM(require("node:crypto"));
    init_secrets();
    init_config();
    init_events();
    init_prose_scrub();
    init_state();
  }
});

// src/domains/security/policy/d5-permission-content.ts
var init_d5_permission_content = __esm({
  "src/domains/security/policy/d5-permission-content.ts"() {
  }
});

// src/domains/security/policy/ingest-pause.ts
var init_ingest_pause = __esm({
  "src/domains/security/policy/ingest-pause.ts"() {
    init_state();
  }
});

// src/domains/security/policy/privileged-actions.ts
var RELEASE_LIKE_ROOTS, RELEASE_LIKE_TOKENS, PRIVILEGED_ROOTS, PRIVILEGED_TOKENS;
var init_privileged_actions = __esm({
  "src/domains/security/policy/privileged-actions.ts"() {
    RELEASE_LIKE_ROOTS = Object.freeze(["release", "publish", "deploy", "rollout"]);
    RELEASE_LIKE_TOKENS = Object.freeze(["ship", "merge", "promote"]);
    PRIVILEGED_ROOTS = Object.freeze(["permission", "credential", "secret", "privilege", "sudo"]);
    PRIVILEGED_TOKENS = Object.freeze(["grant", "grants", "admin"]);
  }
});

// src/domains/security/tools/tool-manifest.ts
var EMPTY_SCHEMA;
var init_tool_manifest = __esm({
  "src/domains/security/tools/tool-manifest.ts"() {
    init_state();
    EMPTY_SCHEMA = Object.freeze({ type: "object", properties: Object.freeze({}), required: Object.freeze([]) });
  }
});

// src/domains/security/tools/tool-approval.ts
var init_tool_approval = __esm({
  "src/domains/security/tools/tool-approval.ts"() {
    init_kernel();
    init_state();
    init_tool_manifest();
  }
});

// src/domains/security/tools/tool-sandbox.ts
function realAbsolute(p) {
  const abs = path33.resolve(p);
  try {
    return fs27.realpathSync(abs);
  } catch {
    const parent = path33.dirname(abs);
    return parent === abs ? abs : path33.join(realAbsolute(parent), path33.basename(abs));
  }
}
function interpreterPrefix(argv) {
  const first = argv[0];
  if (first === void 0 || !path33.isAbsolute(first)) return null;
  return path33.dirname(path33.dirname(realAbsolute(first)));
}
function sbString(p) {
  return `"${p.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}
function seatbeltProfile(spec) {
  const prefix = interpreterPrefix(spec.argv);
  const reads = [...DARWIN_RUNTIME_READ, ...prefix ? [prefix] : [], ...spec.readPaths, ...spec.writePaths].map(realAbsolute);
  const writes = spec.writePaths.map(realAbsolute);
  const rules = [
    "(version 1)",
    "(allow default)",
    // Reads: nothing but the runtime and what was declared. Metadata (stat) stays
    // open so path resolution works; file contents do not.
    '(deny file-read* (subpath "/"))',
    "(allow file-read-metadata)",
    `(allow file-read* (literal "/") ${reads.map((p) => `(subpath ${sbString(p)})`).join(" ")})`,
    '(deny file-write* (subpath "/"))',
    `(allow file-write* (literal "/dev/null") (literal "/dev/tty") ${writes.map((p) => `(subpath ${sbString(p)})`).join(" ")})`
  ];
  if (spec.network === "none") rules.push("(deny network*)");
  return rules.join("\n");
}
function findOnPath(name) {
  for (const dir of (envVar("PATH") ?? "").split(path33.delimiter).filter(Boolean)) {
    const p = path33.join(dir, name);
    try {
      if ((fs27.statSync(p).mode & 73) !== 0) return p;
    } catch {
    }
  }
  return null;
}
function bubblewrapUsable() {
  if (bwrapUsable !== void 0) return bwrapUsable;
  const bin = process.platform === "linux" ? findOnPath("bwrap") : null;
  bwrapUsable = bin !== null && (0, import_node_child_process3.spawnSync)(bin, ["--unshare-all", "--die-with-parent", "--ro-bind", "/", "/", "true"], { stdio: "ignore", timeout: 1e4 }).status === 0;
  return bwrapUsable;
}
function bubblewrapArgs(spec) {
  const args = ["--unshare-all", "--die-with-parent", "--new-session"];
  if (spec.network === "allow") args.push("--share-net");
  for (const p of LINUX_RUNTIME_READ) args.push("--ro-bind-try", p, p);
  args.push("--proc", "/proc", "--dev", "/dev");
  const prefix = interpreterPrefix(spec.argv);
  if (prefix) args.push("--ro-bind-try", prefix, prefix);
  for (const p of spec.readPaths.map(realAbsolute)) args.push("--ro-bind-try", p, p);
  for (const p of spec.writePaths.map(realAbsolute)) args.push("--bind-try", p, p);
  const cwd = realAbsolute(spec.cwd);
  args.push("--dir", cwd, "--remount-ro", "/", "--chdir", cwd, "--");
  return args;
}
var import_node_child_process3, fs27, path33, SEATBELT_BIN, DARWIN_RUNTIME_READ, seatbeltProvider, LINUX_RUNTIME_READ, bwrapUsable, bubblewrapProvider, HOST_SANDBOX_LAUNCHERS, SANDBOX_PROVIDERS;
var init_tool_sandbox = __esm({
  "src/domains/security/tools/tool-sandbox.ts"() {
    import_node_child_process3 = require("node:child_process");
    fs27 = __toESM(require("node:fs"));
    path33 = __toESM(require("node:path"));
    init_state();
    init_tool_approval();
    SEATBELT_BIN = "/usr/bin/sandbox-exec";
    DARWIN_RUNTIME_READ = ["/usr", "/bin", "/sbin", "/System", "/Library", "/private/etc", "/dev", "/opt/homebrew"];
    seatbeltProvider = Object.freeze({
      id: "seatbelt",
      available: () => process.platform === "darwin" && fs27.existsSync(SEATBELT_BIN),
      wrap: (spec) => ({ argv: [SEATBELT_BIN, "-p", seatbeltProfile(spec), ...spec.argv] })
    });
    LINUX_RUNTIME_READ = ["/usr", "/bin", "/sbin", "/lib", "/lib32", "/lib64", "/etc"];
    bubblewrapProvider = Object.freeze({
      id: "bubblewrap",
      available: bubblewrapUsable,
      wrap: (spec) => ({ argv: [findOnPath("bwrap") ?? "bwrap", ...bubblewrapArgs(spec), ...spec.argv] })
    });
    HOST_SANDBOX_LAUNCHERS = Object.freeze([]);
    SANDBOX_PROVIDERS = Object.freeze([bubblewrapProvider, seatbeltProvider]);
  }
});

// src/domains/security/tools/tool-guard.ts
var init_tool_guard = __esm({
  "src/domains/security/tools/tool-guard.ts"() {
  }
});

// src/domains/security/egress/knowledge-egress.ts
var EGRESS_SENSITIVITY_ORDER;
var init_knowledge_egress = __esm({
  "src/domains/security/egress/knowledge-egress.ts"() {
    init_scrub_redact();
    EGRESS_SENSITIVITY_ORDER = Object.freeze(["public", "internal", "confidential", "restricted"]);
  }
});

// src/domains/security/policy/advisor-budget.ts
var ADVISOR_BUDGET_SCHEMA, DEFAULT_ADVISOR_ROUNDS, CONSULT_KINDS, ADVISOR_BUDGET_CONTRACT;
var init_advisor_budget = __esm({
  "src/domains/security/policy/advisor-budget.ts"() {
    init_kernel();
    init_state();
    ADVISOR_BUDGET_SCHEMA = "guild.advisor_budget.v1";
    DEFAULT_ADVISOR_ROUNDS = 2;
    CONSULT_KINDS = frozenList([
      /** A real advisor escalation. THE decrementing kind. */
      "advisor",
      /** Security probe over untrusted text. Never decrements (KTD61). */
      "d-probe",
      /** The adapter's verify.after_edit hook. Never decrements. */
      "inner-verify",
      /** BM25 recall during harvest. Never decrements. */
      "harvest-bm25",
      /** Compile / SessionStart marker read. Never decrements. */
      "machinery"
    ]);
    ADVISOR_BUDGET_CONTRACT = deepFreeze({
      schema: ADVISOR_BUDGET_SCHEMA,
      policy_key: "advisorRounds",
      default: DEFAULT_ADVISOR_ROUNDS,
      consult_kinds: CONSULT_KINDS,
      decrementing_kinds: frozenList(["advisor"])
    });
  }
});

// src/domains/security/policy/confirmation-arbiter.ts
var CONFIRMATION_KEY_COMPONENTS;
var init_confirmation_arbiter = __esm({
  "src/domains/security/policy/confirmation-arbiter.ts"() {
    CONFIRMATION_KEY_COMPONENTS = Object.freeze([
      "run_id",
      "purpose",
      "target_id",
      "policy_hash",
      "catalog_hash",
      "fallback_hash"
    ]);
  }
});

// src/domains/security/policy/confirmation-gate.ts
var init_confirmation_gate = __esm({
  "src/domains/security/policy/confirmation-gate.ts"() {
    init_kernel();
    init_confirmation_arbiter();
    init_state();
  }
});

// src/domains/security/policy/instance-cap.ts
var DEFAULT_MAX_INSTANCES, INSTANCE_CAP_FAILURE, INSTANCE_RESERVATION_SCHEMA, INSTANCE_CAP_CONTRACT;
var init_instance_cap = __esm({
  "src/domains/security/policy/instance-cap.ts"() {
    init_kernel();
    init_state();
    init_state();
    DEFAULT_MAX_INSTANCES = 4;
    INSTANCE_CAP_FAILURE = "not_authorized";
    INSTANCE_RESERVATION_SCHEMA = "guild.instance_reservation.v1";
    INSTANCE_CAP_CONTRACT = deepFreeze({
      policy_key: "dispatch.max_instances",
      default: DEFAULT_MAX_INSTANCES,
      failure: INSTANCE_CAP_FAILURE,
      admission_entry: "reserveInstance",
      reservation_schema: INSTANCE_RESERVATION_SCHEMA,
      note: "the reservation IS the attempt's live marker; there is no observe-only admission"
    });
  }
});

// src/domains/security/policy/isolated-launch-admission.ts
var init_isolated_launch_admission = __esm({
  "src/domains/security/policy/isolated-launch-admission.ts"() {
    init_instance_cap();
    init_state();
  }
});

// src/domains/security/policy/isolation-guard.ts
var ISOLATION_CONTRACT;
var init_isolation_guard = __esm({
  "src/domains/security/policy/isolation-guard.ts"() {
    init_kernel();
    init_state();
    init_kernel();
    ISOLATION_CONTRACT = deepFreeze({
      projection: "fixed at spawn; an assignment may only narrow it",
      tool_gate: "authorizeProjectedToolCall (PreToolUse seam, disk-backed)",
      bus: TIER_BUS_CONTRACT
    });
  }
});

// src/domains/security/policy/no-accidental-write.ts
var yaml, SETTINGS_JSON_REQUIRED_KEYS, SETTINGS_JSON_KNOWN_KEYS, WORKSPACE_JSON_REQUIRED_KEYS, PROVENANCE_JSON_REQUIRED_KEYS, TRACE_JSONL_REQUIRED_KEYS, DOCS_KNOWLEDGE_FRONTMATTER_REQUIRED_KEYS;
var init_no_accidental_write = __esm({
  "src/domains/security/policy/no-accidental-write.ts"() {
    init_kernel();
    init_state();
    yaml = loadYamlApi();
    SETTINGS_JSON_REQUIRED_KEYS = Object.freeze([
      "rigor",
      "auto_approve",
      "review",
      "host",
      "agent_mode",
      "defaults"
    ]);
    SETTINGS_JSON_KNOWN_KEYS = sealSet([
      "rigor",
      "auto_approve",
      "review",
      "host",
      "host_mode",
      "roles",
      "host_profiles",
      "initiative_default",
      "index",
      "record_status_runs",
      "codex_skip_enforcement",
      "agent_mode",
      "workspace",
      "models",
      "security",
      "secrets_policy",
      "mcp",
      "capability",
      "statusline",
      "adversarial_review_provider",
      "loops",
      "loop_cap",
      "codex_cap",
      "defaults",
      "model_policy",
      "lifetime",
      "embeddings",
      "remote_store",
      "knowledge",
      "runtime"
    ], "SETTINGS_JSON_KNOWN_KEYS");
    WORKSPACE_JSON_REQUIRED_KEYS = Object.freeze([
      "schema_version"
    ]);
    PROVENANCE_JSON_REQUIRED_KEYS = Object.freeze([
      "schema_version",
      "run_id"
    ]);
    TRACE_JSONL_REQUIRED_KEYS = Object.freeze([
      "ts",
      "event"
    ]);
    DOCS_KNOWLEDGE_FRONTMATTER_REQUIRED_KEYS = Object.freeze([
      "type",
      "owner",
      "created_at",
      "updated_at",
      "sensitivity"
    ]);
  }
});

// src/domains/security/egress/sanitized-run-export.ts
var init_sanitized_run_export = __esm({
  "src/domains/security/egress/sanitized-run-export.ts"() {
    init_state();
    init_secret_patterns();
  }
});

// src/domains/security/mcp/mcp-hash-pin.ts
var GUILD_MCP_SERVER_IDS;
var init_mcp_hash_pin = __esm({
  "src/domains/security/mcp/mcp-hash-pin.ts"() {
    GUILD_MCP_SERVER_IDS = Object.freeze([
      "guild-knowledge",
      "guild-memory",
      "guild-telemetry",
      "wiki",
      "trace",
      "plugin_guild_guild-knowledge",
      "plugin_guild_guild-memory",
      "plugin_guild_guild-telemetry"
    ]);
  }
});

// src/domains/security/policy/lane-wiki-guard.ts
var init_lane_wiki_guard = __esm({
  "src/domains/security/policy/lane-wiki-guard.ts"() {
  }
});

// src/domains/security/policy/binding-path-guard.ts
var BINDING_GUARDED_TOOLS;
var init_binding_path_guard = __esm({
  "src/domains/security/policy/binding-path-guard.ts"() {
    init_lane_wiki_guard();
    init_kernel();
    init_state();
    BINDING_GUARDED_TOOLS = sealSet(["Read", "Grep", "Glob", "Edit", "Write", "Bash"], "BINDING_GUARDED_TOOLS");
  }
});

// src/domains/security/policy/closed-run-guard.ts
var init_closed_run_guard = __esm({
  "src/domains/security/policy/closed-run-guard.ts"() {
    init_state();
    init_lane_wiki_guard();
  }
});

// src/domains/security/policy/enforce.ts
var init_enforce = __esm({
  "src/domains/security/policy/enforce.ts"() {
  }
});

// src/domains/security/policy/permission-policy-schema.ts
var HOST_MODES, GUILD_GATES, PHASES, GATE_TYPES, BYPASS_POLICIES, NEVER_AUTONOMOUS_GATES, ALWAYS_ASK_HARD_SET, HOST_MODE_SET, GUILD_GATE_SET, BYPASS_SET;
var init_permission_policy_schema = __esm({
  "src/domains/security/policy/permission-policy-schema.ts"() {
    init_kernel();
    HOST_MODES = Object.freeze(["read_only", "ask", "accept_edits", "auto", "bypass_all"]);
    GUILD_GATES = Object.freeze(["ask", "auto-safe", "ask-on-block", "never-auto"]);
    PHASES = Object.freeze(["init", "ideate", "plan", "build", "qa", "ops"]);
    GATE_TYPES = Object.freeze(["plan", "qa", "release", "ops", "security", "destructive"]);
    BYPASS_POLICIES = Object.freeze(["audit", "allow", "deny"]);
    NEVER_AUTONOMOUS_GATES = sealSet(["ops", "destructive"], "NEVER_AUTONOMOUS_GATES");
    ALWAYS_ASK_HARD_SET = sealSet(["release", "security", "ops", "destructive"], "ALWAYS_ASK_HARD_SET");
    HOST_MODE_SET = new Set(HOST_MODES);
    GUILD_GATE_SET = new Set(GUILD_GATES);
    BYPASS_SET = new Set(BYPASS_POLICIES);
  }
});

// src/domains/security/egress/cloud-task-packet.ts
var ORIGIN_HOSTS, ISOLATION_KINDS, EXPECTED_OUTPUT_KINDS, HANDOFF_RECEIPT_MODES, QUARANTINE_KINDS, CANONICAL_EXCLUDED_PATHS, ORIGIN_HOST_SET, EXPECTED_OUTPUT_SET, QUARANTINE_KIND_SET;
var init_cloud_task_packet = __esm({
  "src/domains/security/egress/cloud-task-packet.ts"() {
    init_state();
    ORIGIN_HOSTS = Object.freeze(["claude-code", "codex-local"]);
    ISOLATION_KINDS = Object.freeze(["cloud_container", "worktree", "none"]);
    EXPECTED_OUTPUT_KINDS = Object.freeze([
      "handoff_receipt",
      "pr_or_patch",
      "evidence"
    ]);
    HANDOFF_RECEIPT_MODES = Object.freeze(["canonical"]);
    QUARANTINE_KINDS = Object.freeze(["web", "issue", "external_doc"]);
    CANONICAL_EXCLUDED_PATHS = Object.freeze([
      `${GUILD_DIR_NAME}/runs/*/logs/`,
      `${GUILD_DIR_NAME}/runs/*/events.ndjson`,
      `${GUILD_DIR_NAME}/.lock`,
      `${GUILD_DIR_NAME}/runs/*/cloud-packets/`,
      ".env",
      "**/*secret*",
      "**/.git/**"
    ]);
    ORIGIN_HOST_SET = new Set(ORIGIN_HOSTS);
    EXPECTED_OUTPUT_SET = new Set(EXPECTED_OUTPUT_KINDS);
    QUARANTINE_KIND_SET = new Set(QUARANTINE_KINDS);
  }
});

// src/domains/security/index.ts
var init_security = __esm({
  "src/domains/security/index.ts"() {
    init_safe_object();
    init_injection_guard();
    init_authorization();
    init_scrubbed_write();
    init_prose_scrub();
    init_redact_log();
    init_share_set();
    init_scrub_redact();
    init_secret_patterns();
    init_events();
    init_d5_permission_content();
    init_ingest_pause();
    init_privileged_actions();
    init_config();
    init_secrets();
    init_tool_manifest();
    init_tool_approval();
    init_tool_sandbox();
    init_tool_guard();
    init_knowledge_egress();
    init_advisor_budget();
    init_confirmation_arbiter();
    init_confirmation_gate();
    init_instance_cap();
    init_isolated_launch_admission();
    init_isolation_guard();
    init_no_accidental_write();
    init_sanitized_run_export();
    init_mcp_hash_pin();
    init_binding_path_guard();
    init_closed_run_guard();
    init_enforce();
    init_lane_wiki_guard();
    init_permission_policy_schema();
    init_cloud_task_packet();
  }
});

// src/domains/config/host-capabilities-schema.ts
var UPDATE_COMMANDS, INJECTION_SUPPORT, INJECTION_SUPPORT_SET, CLAUDE_CAPABILITIES, CODEX_CAPABILITIES, NO_HOOKS, AGENTS_FILE_CAPABILITIES, REQUIRED_HOOK_EVENTS;
var init_host_capabilities_schema = __esm({
  "src/domains/config/host-capabilities-schema.ts"() {
    UPDATE_COMMANDS = {
      marketplace_cli: "claude plugin marketplace update guild && claude plugin update guild@guild",
      self_update: "guild-run update",
      reinstall_command: "curl -fsSL https://guildstack.dev/install.sh | bash -s -- --update"
    };
    INJECTION_SUPPORT = Object.freeze(["verified", "target", "absent"]);
    INJECTION_SUPPORT_SET = new Set(INJECTION_SUPPORT);
    CLAUDE_CAPABILITIES = {
      schema_version: "guild.host_capabilities.v1",
      host_kind: "claude",
      family: "claude",
      surface_kind: "cli",
      package: {
        installable: true,
        installability: "verified",
        manifest_format: "claude-plugin",
        update: { check: "marketplace_clone", apply: "marketplace_cli", command: UPDATE_COMMANDS.marketplace_cli, auto_capable: true }
      },
      bootstrap: {
        context_injection: "hookSpecificOutput.additionalContext",
        skill_autoload: true,
        prompt_transform: false,
        wrapper_injection: true
      },
      commands: { slash_commands: true, command_files: "markdown" },
      skills: { native_skills: true, skill_dir: ".claude/skills" },
      agents: { native_agents: true, agent_format: "claude-md" },
      injection: {
        // No injection probe has EVER run on any host — the capability is unbuilt (S7
        // landed the transport half only). A dispatch surface exists, so "target".
        definition_injection: false,
        definition_injection_support: "target",
        skill_bundle_injection: false,
        skill_bundle_injection_support: "target",
        dynamic_registration: false,
        dynamic_registration_support: "target",
        fallback: "prompt_text",
        definition_injection_verified_by: null,
        skill_bundle_injection_verified_by: null,
        dynamic_registration_verified_by: null
      },
      hooks: {
        // All ten events are bound in the live hooks/hooks.json (verified).
        session_start: true,
        user_prompt_submit: true,
        pre_tool_use: true,
        post_tool_use: true,
        stop: true,
        pre_compact: true,
        subagent_stop: true,
        task_created: true,
        task_completed: true,
        teammate_idle: true,
        // Documented Claude Code events. Guild registers a handler for each when the
        // package that owns its behaviour lands; the host emitting it is the fact here.
        session_end: true,
        subagent_start: true,
        tool_batch: false
      },
      permissions: {
        deny: true,
        ask: true,
        ask_mode: "pre_tool_use",
        accept_edits_without_prompt: true,
        auto_approve_tools: true,
        bypass_prompts: true,
        bypass_sandbox: false,
        permission_prompt_layer: true,
        launch_modes: {
          read_only: ["--tools", "Read,Grep,Glob"],
          ask: ["--permission-mode", "default"],
          accept_edits: ["--permission-mode", "acceptEdits"],
          auto: ["--permission-mode", "auto"],
          bypass_all: ["--permission-mode", "bypassPermissions"]
        }
      },
      dispatch: {
        tmux_processes: true,
        plain_processes: true,
        independent_agents: true,
        subagents: true,
        inline: true
      },
      interaction: {
        native_questions: true,
        terminal_prompt: true,
        file_bus_questions: true
      },
      sessions: { continue: true, resume_by_id: true, fork: true },
      structured_output: {
        native_json: true,
        schema_validation: true,
        repair_prompt: true
      },
      artifacts: { direct_filesystem: true, file_bus: true, app_upload: false },
      tools: {
        read: "native",
        search: "native",
        shell: "native",
        edit: "native",
        write: "native",
        browser: "bridge",
        web: "native",
        mcp: "native"
      },
      mcp: { stdio: true, http: false },
      models: {
        cheap: { model: "haiku" },
        mid: { model: "sonnet" },
        powerful: { model: "opus" }
      }
    };
    CODEX_CAPABILITIES = {
      schema_version: "guild.host_capabilities.v1",
      host_kind: "codex",
      family: "codex",
      surface_kind: "cli",
      // installable:false is the honest MACHINE state — the Codex renderer exists but
      // per-host-packaging.ts marks it DORMANT; a non-Claude render must not be treated
      // as installable until proven. installability:"target" records that the renderer
      // exists; both flip to verified/true at SC-3 (real Codex install + bootstrap).
      package: {
        installable: false,
        installability: "target",
        manifest_format: "codex-plugin",
        // NOT self_update (operator decision, initiative cross-host-release-
        // distribution, 2026-07-26). Codex OWNS the installed cache: `codex plugin
        // list` tracks the registered marketplace source, so a Guild-side staged
        // swap of the cache mutates manager state behind Codex's back and the next
        // `codex plugin add` reinstalls the old payload. A minted receipt also
        // cannot know a native install's channel, so a self-update could silently
        // re-clone the wrong ref. `install.sh --update` is coherent for BOTH
        // populations: receipted installs re-render properly; host-native installs
        // are detected and told the precise codex command for their registered
        // source type (git → marketplace upgrade + plugin add; local → reinstall).
        update: { check: "receipt", apply: "reinstall_command", command: UPDATE_COMMANDS.reinstall_command, auto_capable: false }
      },
      bootstrap: {
        // Codex has no hookSpecificOutput injection; bootstrap rides an instruction
        // file (AGENTS.md) / the generated wrapper (ADR P0: Codex "plugin-or-skill").
        context_injection: "instruction_file",
        skill_autoload: false,
        // Verified: Codex has no native skill dir (per-host-packaging flags skills unsupported).
        prompt_transform: false,
        // INFERRED
        wrapper_injection: true
        // The generated guild-run wrapper injects bootstrap.
      },
      commands: {
        // Verified: Codex has no .md slash-command format; commands render as workflow descriptors.
        slash_commands: false,
        command_files: "none"
      },
      skills: { native_skills: false, skill_dir: null },
      // Verified (per-host-packaging).
      agents: { native_agents: false, agent_format: null },
      // Verified (per-host-packaging flags agents unsupported).
      injection: {
        // No injection probe has EVER run on any host — the capability is unbuilt (S7
        // landed the transport half only). A dispatch surface exists, so "target".
        definition_injection: false,
        definition_injection_support: "target",
        skill_bundle_injection: false,
        skill_bundle_injection_support: "target",
        dynamic_registration: false,
        dynamic_registration_support: "absent",
        fallback: "prompt_text",
        definition_injection_verified_by: null,
        skill_bundle_injection_verified_by: null,
        dynamic_registration_verified_by: null
      },
      hooks: {
        // CORRECTED (wi-04 close-out, 2026-07-26): the old "no native
        // Claude-equivalent hooks" claim was empirically false. Codex accepts a
        // Claude-shaped hooks manifest and fires both events the generated
        // codex-hooks.json registers — UserPromptSubmit has carried the prompt
        // bridge since the package existed, and SessionStart now carries the
        // update-check signal, LIVE-VERIFIED in a real codex session (the model
        // quoted the injected line verbatim). Remaining events stay false until
        // individually verified.
        session_start: true,
        user_prompt_submit: true,
        // CONFIRMED ON-BOX (issue #94, codex-cli 0.146.0, isolated CODEX_HOME).
        // A PreToolUse hook emitting the Claude-shaped
        // {"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny"}}
        // BLOCKS the tool call:
        //     hook: PreToolUse Blocked
        //     ERROR codex_core::tools::router: error=Command blocked by PreToolUse hook: …
        // and the model stops. CONTROL (same config, non-matching command) reached
        // `hook: PreToolUse Completed` and executed — so the deny, not the sandbox,
        // is causal. This retires the old INFERRED `false` (never verified).
        //
        // CAVEAT THAT DOES NOT BELONG IN THIS BOOLEAN, but governs how it may be
        // consumed: codex gates hooks behind PERSISTED HOOK TRUST. With the same
        // hooks.json but no trust, the hook SILENTLY never runs (no warning, tool
        // executes). So "codex supports PreToolUse deny" (this row) must never be
        // read as "enforcement is live on this box" — that needs a probe of actual
        // execution (probeCodexPreToolUseEnforcement, src/domains/dispatch/backends/pane-adapter.ts),
        // which is what the codex-pane bypass flag is gated on.
        pre_tool_use: true,
        post_tool_use: false,
        stop: false,
        pre_compact: false,
        subagent_stop: false,
        task_created: false,
        task_completed: false,
        teammate_idle: false,
        session_end: false,
        subagent_start: false,
        tool_batch: false
      },
      permissions: {
        // `deny` CONFIRMED ON-BOX (issue #94) — see hooks.pre_tool_use above: a
        // PreToolUse hook decision of "deny" is honoured and blocks the call.
        deny: true,
        ask: true,
        // Codex prompts for approval by default.
        // STILL NULL, DELIBERATELY. Codex has a PreToolUse DENY layer but no
        // PreToolUse ASK primitive (`permissionDecision:"ask"` is not an accepted
        // codex decision). Guild's own enforcement already handles this: the
        // manifest written by write-host-capability.ts carries
        // `tool_support.pre_tool_use_ask: false` for every non-Claude-CLI host, and
        // hooks/pre-tool-use.ts's HK-07 gate degrades ask -> file-bus
        // approval_request + `deny`. VERIFIED end-to-end for codex in issue #94.
        // Flipping this to "pre_tool_use" would re-enable an ask codex rejects.
        ask_mode: null,
        accept_edits_without_prompt: false,
        // INFERRED
        auto_approve_tools: false,
        // INFERRED
        bypass_prompts: true,
        // Codex YOLO / --dangerously-bypass exists (AC19).
        bypass_sandbox: true,
        // INFERRED — YOLO bypasses the sandbox.
        permission_prompt_layer: false,
        // INFERRED
        launch_modes: {
          // INFERRED — only bypass_all has a well-known Codex flag today. ask/auto/
          // accept_edits/read_only recipes are confirmed at L3; OMITTED here rather
          // than guessed, so their absence reads as "degrade/record", not "supported".
          // CONFIRMED ON-BOX (issue #94, codex-cli 0.146.0): the flag exists and
          // takes effect. Note what it does NOT do — a PreToolUse hook deny still
          // blocked the tool call under this flag, so the bypass suppresses codex's
          // own approval/sandbox layer and leaves Guild's gate intact.
          bypass_all: ["--dangerously-bypass-approvals-and-sandbox"]
        }
      },
      dispatch: {
        tmux_processes: true,
        // Codex is a CLI process — tmux panes work.
        plain_processes: true,
        independent_agents: false,
        // INFERRED — no native agent-team primitive.
        subagents: false,
        // INFERRED
        inline: true
      },
      interaction: {
        native_questions: false,
        // INFERRED — no AskUserQuestion equivalent; use terminal/file-bus.
        terminal_prompt: true,
        file_bus_questions: true
        // Guild file-bus approval works on any FS host.
      },
      sessions: {
        continue: true,
        // INFERRED — Codex has session continuation.
        resume_by_id: true,
        // INFERRED
        fork: false
        // INFERRED
      },
      structured_output: {
        native_json: false,
        // INFERRED — no guaranteed native JSON mode; use fenced-block + repair.
        schema_validation: false,
        // Guild-side validation (validateHandoffV2) instead.
        repair_prompt: true
        // Bounded repair prompt is the fallback (ADR §Result contracts).
      },
      artifacts: { direct_filesystem: true, file_bus: true, app_upload: false },
      tools: {
        read: "native",
        search: "native",
        shell: "native",
        edit: "native",
        write: "native",
        browser: "none",
        // INFERRED — no native browser; record fallback (AC29).
        web: "emulated",
        // INFERRED
        mcp: "native"
        // Codex supports stdio MCP.
      },
      mcp: { stdio: true, http: false },
      // Verified: Codex supports stdio MCP only (per-host-packaging flags HTTP unsupported).
      models: {
        // Codex model ids are host-specific and not pinned in this repo yet; null =
        // "no Guild-mapped model at this tier" (settings models.tiers.codex is null today).
        cheap: { model: null },
        mid: { model: null },
        powerful: { model: null }
      }
    };
    NO_HOOKS = {
      session_start: false,
      user_prompt_submit: false,
      pre_tool_use: false,
      post_tool_use: false,
      stop: false,
      pre_compact: false,
      subagent_stop: false,
      task_created: false,
      task_completed: false,
      teammate_idle: false,
      session_end: false,
      subagent_start: false,
      tool_batch: false
    };
    AGENTS_FILE_CAPABILITIES = {
      schema_version: "guild.host_capabilities.v1",
      host_kind: "agents-file",
      family: "agents",
      surface_kind: "file",
      package: {
        installable: false,
        installability: "target",
        manifest_format: "agents-file",
        update: { check: "receipt", apply: "reinstall_command", command: UPDATE_COMMANDS.reinstall_command, auto_capable: false }
      },
      bootstrap: {
        context_injection: "instruction_file",
        skill_autoload: false,
        prompt_transform: false,
        wrapper_injection: true
      },
      commands: { slash_commands: false, command_files: "none" },
      skills: { native_skills: false, skill_dir: ".agents/skills/guild" },
      agents: { native_agents: false, agent_format: null },
      injection: {
        // No dispatch surface ⇒ nothing to inject INTO. Structural, not pessimistic.
        definition_injection: false,
        definition_injection_support: "absent",
        skill_bundle_injection: false,
        skill_bundle_injection_support: "absent",
        dynamic_registration: false,
        dynamic_registration_support: "absent",
        fallback: "none",
        definition_injection_verified_by: null,
        skill_bundle_injection_verified_by: null,
        dynamic_registration_verified_by: null
      },
      hooks: NO_HOOKS,
      permissions: {
        deny: false,
        ask: true,
        ask_mode: null,
        accept_edits_without_prompt: false,
        auto_approve_tools: false,
        bypass_prompts: false,
        bypass_sandbox: false,
        permission_prompt_layer: false,
        launch_modes: {}
      },
      dispatch: {
        tmux_processes: false,
        plain_processes: false,
        independent_agents: false,
        subagents: false,
        inline: false
      },
      interaction: {
        native_questions: false,
        terminal_prompt: false,
        file_bus_questions: true
      },
      sessions: { continue: false, resume_by_id: false, fork: false },
      structured_output: {
        native_json: false,
        schema_validation: false,
        repair_prompt: true
      },
      artifacts: { direct_filesystem: true, file_bus: true, app_upload: false },
      tools: {
        read: "native",
        search: "native",
        shell: "native",
        edit: "native",
        write: "native",
        browser: "none",
        web: "emulated",
        mcp: "none"
      },
      mcp: { stdio: false, http: false },
      models: {
        cheap: { model: null },
        mid: { model: null },
        powerful: { model: null }
      }
    };
    REQUIRED_HOOK_EVENTS = Object.freeze([
      "session_start",
      "user_prompt_submit",
      "pre_tool_use",
      "post_tool_use",
      "stop",
      "pre_compact",
      "subagent_stop",
      "task_created",
      "task_completed",
      "teammate_idle",
      "session_end",
      "subagent_start",
      "tool_batch"
    ]);
  }
});

// src/domains/config/host-registry-schema.ts
function inferredCaps(host_kind, family, surface_kind = "cli", dispatch_selectable = surface_kind === "cli") {
  return {
    schema_version: "guild.host_capabilities.v1",
    host_kind,
    family,
    // Must equal the registry entry's top-level surface_kind (cross-field invariant,
    // enforced by validateHostRegistryEntry). `.agents` is a file surface, not cli.
    surface_kind,
    package: {
      installable: false,
      installability: "target",
      manifest_format: `${host_kind}-package`,
      // AC-7 by surface: cli = Guild-owned wrapper packages → guild-run
      // self-update; file = AGENTS-file packages → reinstall command (notify +
      // one command, no daemon); app = refused install surfaces → no check, no
      // apply (degrades to notify-only prose; the recorded loss IS this row).
      update: surface_kind === "cli" ? { check: "receipt", apply: "self_update", command: UPDATE_COMMANDS.self_update, auto_capable: false } : surface_kind === "file" ? { check: "receipt", apply: "reinstall_command", command: UPDATE_COMMANDS.reinstall_command, auto_capable: false } : { check: "none", apply: "none", command: null, auto_capable: false }
    },
    bootstrap: {
      context_injection: "instruction_file",
      skill_autoload: false,
      prompt_transform: false,
      wrapper_injection: true
    },
    commands: { slash_commands: false, command_files: "none" },
    skills: { native_skills: false, skill_dir: null },
    agents: { native_agents: false, agent_format: null },
    // cap-loc-D11 — injection facts derived STRUCTURALLY from the surface kind.
    // A `cli` surface has somewhere to dispatch a lane, so injection is an
    // unproven TARGET. An `app` or `file` surface has no pane to dispatch into
    // (see the AGENTS_FILE / kiro / qoder / trae rows: `dispatch_selectable:
    // false`), so there is nothing to inject INTO — `absent`, and nothing to
    // degrade to either. That is a structural fact, not pessimism.
    //
    // NO ROW STARTS `verified`: injection is unbuilt, so no probe of it has ever
    // run on any host. A row flips only on a real probe receipt (E3 / cap-loc-D12).
    injection: dispatch_selectable ? {
      definition_injection: false,
      definition_injection_support: "target",
      skill_bundle_injection: false,
      skill_bundle_injection_support: "target",
      dynamic_registration: false,
      dynamic_registration_support: "absent",
      fallback: "prompt_text",
      definition_injection_verified_by: null,
      skill_bundle_injection_verified_by: null,
      dynamic_registration_verified_by: null
    } : {
      definition_injection: false,
      definition_injection_support: "absent",
      skill_bundle_injection: false,
      skill_bundle_injection_support: "absent",
      dynamic_registration: false,
      dynamic_registration_support: "absent",
      fallback: "none",
      definition_injection_verified_by: null,
      skill_bundle_injection_verified_by: null,
      dynamic_registration_verified_by: null
    },
    hooks: {
      session_start: false,
      user_prompt_submit: false,
      pre_tool_use: false,
      post_tool_use: false,
      stop: false,
      pre_compact: false,
      subagent_stop: false,
      task_created: false,
      task_completed: false,
      teammate_idle: false,
      session_end: false,
      subagent_start: false,
      tool_batch: false
    },
    permissions: {
      deny: false,
      ask: true,
      ask_mode: null,
      accept_edits_without_prompt: false,
      auto_approve_tools: false,
      bypass_prompts: false,
      bypass_sandbox: false,
      permission_prompt_layer: false,
      launch_modes: {}
    },
    dispatch: {
      tmux_processes: true,
      plain_processes: true,
      independent_agents: false,
      subagents: false,
      inline: true
    },
    interaction: { native_questions: false, terminal_prompt: true, file_bus_questions: true },
    sessions: { continue: false, resume_by_id: false, fork: false },
    structured_output: { native_json: false, schema_validation: false, repair_prompt: true },
    artifacts: { direct_filesystem: true, file_bus: true, app_upload: false },
    tools: {
      read: "native",
      search: "native",
      shell: "native",
      edit: "native",
      write: "native",
      browser: "none",
      web: "emulated",
      mcp: "none"
    },
    mcp: { stdio: false, http: false },
    models: { cheap: { model: null }, mid: { model: null }, powerful: { model: null } }
  };
}
function hostRow3_4(host_id, family, surface_kind, bin, marker) {
  const dispatch_selectable = surface_kind === "cli";
  const capabilities = inferredCaps(host_id, family, surface_kind, dispatch_selectable);
  capabilities.package.update = { check: "receipt", apply: "reinstall_command", command: UPDATE_COMMANDS.reinstall_command, auto_capable: false };
  return {
    schema_version: "guild.host_registry.v1",
    host_id,
    family,
    adapter_binding: "self",
    surface_kind,
    detection: { bin, requires_auth: false, auth_probe: "none", subcommand: null, marker },
    installability: "target",
    result_adapter: false,
    dispatch_selectable,
    capabilities,
    provenance: "inferred"
  };
}
var HOST_IDS, HOST_FAMILIES, AUTH_PROBES, CLAUDE_ENTRY, CODEX_ENTRY, AGENTS_FILE_ENTRY, PI_ENTRY, ANTIGRAVITY_ENTRY, CLAUDE_APP_ENTRY, CLAUDE_WEB_ENTRY, CODEX_APP_ENTRY, CLAUDE_AI_CONNECTOR_ENTRY, CURSOR_ENTRY, GITHUB_COPILOT_ENTRY, OPENCODE_ENTRY, ROVO_DEV_ENTRY, KIRO_ENTRY, QODER_ENTRY, TRAE_ENTRY, GEMINI_CLI_ENTRY, DEVIN_DESKTOP_ENTRY, FACTORY_DROID_ENTRY, QWEN_CODE_ENTRY, CLINE_ENTRY, AMP_ENTRY, GOOSE_ENTRY, AIDER_ENTRY, HOST_REGISTRY_ROWS, HOST_ID_SET, FAMILY_SET, AUTH_PROBE_SET;
var init_host_registry_schema = __esm({
  "src/domains/config/host-registry-schema.ts"() {
    init_kernel();
    init_host_capabilities_schema();
    HOST_IDS = Object.freeze([
      // keep CLI/file (5)
      "claude-code-cli",
      "codex-cli",
      "pi-cli",
      "antigravity-cli",
      "agents-file",
      // keep-as-refuse (4) — RETAINED verbatim
      "claude-code-app",
      "claude-code-web",
      "codex-app",
      "claude-ai-connector",
      // new CLI-with-binary (4) — verified_multi_host L0 ADR §2.1
      "cursor",
      "github-copilot",
      "opencode",
      "rovo-dev",
      // IDE-embedded (3) — own adapter maps since 3.4.0; runtime still binds agents-file.
      // `trae-cn` is NOT distinct — it folds into `trae` (L0 ADR §9).
      "kiro",
      "qoder",
      "trae",
      // added in 3.4.0 (8), each at the level its documentation supports. host id set = 24.
      "gemini-cli",
      "devin-desktop",
      "factory-droid",
      "qwen-code",
      "cline",
      "amp",
      "goose",
      "aider"
    ]);
    HOST_FAMILIES = Object.freeze([
      "claude",
      "codex",
      "agents",
      "pi",
      "antigravity",
      "cursor",
      "copilot",
      "opencode",
      "rovo",
      "kiro",
      "qoder",
      "trae",
      "gemini",
      "devin",
      "factory",
      "qwen",
      "cline",
      "amp",
      "goose",
      "aider"
    ]);
    AUTH_PROBES = Object.freeze([
      "codex_stored_or_env",
      "none",
      "cursor_stored",
      "gh_auth",
      "opencode_stored_or_env",
      "acli_stored"
    ]);
    CLAUDE_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "claude-code-cli",
      family: "claude",
      adapter_binding: "self",
      surface_kind: "cli",
      detection: { bin: "claude", requires_auth: false, auth_probe: "none" },
      installability: "native",
      result_adapter: false,
      // Claude is the reference author host, not a cross reviewer for itself.
      dispatch_selectable: true,
      capabilities: CLAUDE_CAPABILITIES,
      provenance: "verified"
    };
    CODEX_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "codex-cli",
      family: "codex",
      adapter_binding: "self",
      surface_kind: "cli",
      detection: { bin: "codex", requires_auth: true, auth_probe: "codex_stored_or_env" },
      // installability:"target" mirrors the P0 capability row (renderer exists, install unproven).
      installability: "target",
      result_adapter: true,
      // The only selectable cross reviewer today (provider-detect codex-plugin/codex-cli).
      dispatch_selectable: true,
      capabilities: CODEX_CAPABILITIES,
      provenance: "verified"
      // columns verified from plugin facts; the embedded caps row carries its own INFERRED notes.
    };
    AGENTS_FILE_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "agents-file",
      family: "agents",
      // "self": agents-file is the universal AGENTS.md adapter/renderer ITSELF (the IDE rows
      // dereference it via adapter_binding: "agents-file"; this row is the target of that binding).
      adapter_binding: "self",
      // `agents-file` is the universal AGENTS.md package target — a FILE surface, not a CLI.
      surface_kind: "file",
      detection: { bin: null, requires_auth: false, auth_probe: "none" },
      installability: "target",
      result_adapter: false,
      // INFERRED — no cross-review adapter; verify at live-host availability.
      // FLIPPED from `true` (gap-audit C-agents-file), applying the SAME G4b
      // host-reachability rule that flipped kiro/qoder/trae — see KIRO_ENTRY's comment.
      // The prior value was annotated INFERRED with the rationale "a host consuming
      // AGENTS.md can run a lane". That is a true statement about the CLASS of consuming
      // hosts, but `dispatch_selectable` is read per-ROW as "a lane can be dispatched into
      // THIS row", and under that reading it is false by construction:
      //   - `agents-file` is not a member of the `HostKind` union (host-types.ts), so no
      //     TeamBackend/pane path can name it;
      //   - the generic pane adapter requires `surface_kind:"cli"` (pane-adapter.ts), and
      //     this row is `surface_kind:"file"` — no PaneAdapter exists or can exist;
      //   - guild-run-wrapper.ts takes a `HostKind`, so it cannot wrap this row either;
      //   - decisively, THIS ROW'S OWN ADAPTER refuses: createAgentsFileAdapter().dispatch()
      //     returns `status:"degraded"`, `command:null`, "agents-file is an instruction
      //     package target, not a process launcher".
      // The G4b lane carved this row out as a documented exception rather than flipping it.
      // That carve-out is superseded here because the field has REAL per-row consumers that
      // read it as selectability: config-cli.ts builds the operator-pinnable host set from
      // `dispatch_selectable === true`, and role-model-schema.ts picks the host/advisory
      // substrate from `installability !== "none" && dispatch_selectable`. With `true` and
      // `installability:"target"`, Guild could select `agents-file` as a run's host substrate
      // and then dispatch into an adapter that returns `command: null`. A concrete
      // AGENTS.md-consuming host carries its OWN row (kiro/qoder/trae dereference this one);
      // this row is the render TARGET, never a dispatch destination.
      dispatch_selectable: false,
      capabilities: AGENTS_FILE_CAPABILITIES,
      // file surface — matches top-level surface_kind.
      provenance: "inferred"
    };
    PI_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "pi-cli",
      family: "pi",
      adapter_binding: "self",
      surface_kind: "cli",
      detection: { bin: "pi", requires_auth: false, auth_probe: "none" },
      // VERIFIED on-host 2026-06-16: `pi` 0.79.3 at /opt/homebrew/bin/pi.
      installability: "target",
      // VERIFIED-as-target: CLI present; Guild-package install into pi unproven.
      result_adapter: false,
      // VERIFIED: no Guild cross-review adapter ships for pi (detect-only, provider-detect.ts:206).
      dispatch_selectable: true,
      // VERIFIED: pi is a CLI process a lane can run on.
      capabilities: {
        ...inferredCaps("pi-cli", "pi"),
        // VERIFIED on-host (pi --help, 0.79.3):
        sessions: { continue: true, resume_by_id: true, fork: true },
        // --continue/-c, --resume/-r + --session-id, --fork
        structured_output: { native_json: true, schema_validation: false, repair_prompt: true },
        // --mode json
        permissions: {
          ...inferredCaps("pi-cli", "pi").permissions,
          // G4b: carries forward the Phase-1 hand-authored host-capabilities-schema.ts
          // PI_CAPABILITIES.permissions.deny value (a field the inferredCaps() default
          // left false) — pi's --tools allowlist lets an invocation deny specific tools,
          // so `deny:true` is the correct capability. Recorded here (not just in the
          // now-superseded PI_CAPABILITIES row) so the registry stays the single source.
          deny: true
        }
      },
      provenance: "verified"
      // 3 columns + detection live-checked; browser rung still INFERRED (adapter-fallback-ladders INFERRED_HOSTS).
    };
    ANTIGRAVITY_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "antigravity-cli",
      family: "antigravity",
      adapter_binding: "self",
      surface_kind: "cli",
      // VERIFIED on-host 2026-06-16: the CLI is `agy` 1.0.8 (~/.local/bin/agy) — NOT `antigravity`. Detection bin corrected.
      detection: { bin: "agy", requires_auth: false, auth_probe: "none" },
      installability: "target",
      // VERIFIED-as-target: CLI present; Guild-package install unproven.
      result_adapter: false,
      // VERIFIED: no Guild cross-review adapter ships for antigravity (detect-only, provider-detect.ts:207).
      dispatch_selectable: true,
      // VERIFIED: agy is a CLI process a lane can run on.
      capabilities: {
        ...inferredCaps("antigravity-cli", "antigravity"),
        // VERIFIED on-host (agy --help, 1.0.8):
        sessions: { continue: true, resume_by_id: true, fork: false },
        // --continue/-c, --conversation <id>; no fork flag
        permissions: {
          ...inferredCaps("antigravity-cli", "antigravity").permissions,
          bypass_prompts: true,
          // --dangerously-skip-permissions auto-approves all tool-permission prompts (agy also has a separate --sandbox restrict toggle)
          launch_modes: { bypass_all: ["--dangerously-skip-permissions"] },
          // G4b: carries forward two Phase-1 hand-authored host-capabilities-schema.ts
          // ANTIGRAVITY_CAPABILITIES fields the inferredCaps() default did not set —
          // `deny` (agy can refuse a tool) and `bypass_sandbox` (the same
          // --dangerously-skip-permissions flag that sets bypass_prompts above also lifts
          // the sandbox restriction agy's separate --sandbox toggle would otherwise apply).
          // Recorded here so the registry — not a second hand-authored row — is the one
          // source of truth (closes the "two diverged capability truths" audit finding).
          deny: true,
          bypass_sandbox: true
        }
      },
      provenance: "verified"
      // 3 columns + detection live-checked; browser rung still INFERRED (adapter-fallback-ladders INFERRED_HOSTS).
    };
    CLAUDE_APP_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "claude-code-app",
      family: "claude",
      adapter_binding: "self",
      surface_kind: "app",
      detection: { bin: null, requires_auth: false, auth_probe: "none" },
      installability: "none",
      result_adapter: false,
      dispatch_selectable: false,
      capabilities: inferredCaps("claude-code-app", "claude", "app"),
      provenance: "inferred"
    };
    CLAUDE_WEB_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "claude-code-web",
      family: "claude",
      adapter_binding: "self",
      surface_kind: "app",
      detection: { bin: null, requires_auth: false, auth_probe: "none" },
      installability: "none",
      result_adapter: false,
      dispatch_selectable: false,
      capabilities: inferredCaps("claude-code-web", "claude", "app"),
      provenance: "inferred"
    };
    CODEX_APP_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "codex-app",
      family: "codex",
      adapter_binding: "self",
      surface_kind: "app",
      detection: { bin: null, requires_auth: false, auth_probe: "none" },
      installability: "none",
      result_adapter: false,
      dispatch_selectable: false,
      capabilities: inferredCaps("codex-app", "codex", "app"),
      provenance: "inferred"
    };
    CLAUDE_AI_CONNECTOR_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "claude-ai-connector",
      family: "claude",
      adapter_binding: "self",
      surface_kind: "app",
      detection: { bin: null, requires_auth: false, auth_probe: "none" },
      installability: "none",
      result_adapter: false,
      dispatch_selectable: false,
      capabilities: inferredCaps("claude-ai-connector", "claude", "app"),
      provenance: "inferred"
    };
    CURSOR_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "cursor",
      family: "cursor",
      adapter_binding: "self",
      surface_kind: "cli",
      detection: { bin: "cursor-agent", requires_auth: true, auth_probe: "cursor_stored", subcommand: null, marker: null },
      installability: "target",
      result_adapter: false,
      dispatch_selectable: true,
      capabilities: inferredCaps("cursor", "cursor", "cli"),
      // STAYS inferred (issue #110): detection bin + `-p` flag shape + requires_auth
      // were live-checked 2026-07-30, but no authenticated completion has run —
      // partial verification does not flip the row.
      provenance: "inferred"
    };
    GITHUB_COPILOT_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "github-copilot",
      family: "copilot",
      adapter_binding: "self",
      surface_kind: "cli",
      // capability is a subcommand of the shared `gh` bin (`gh copilot`).
      detection: { bin: "gh", requires_auth: true, auth_probe: "gh_auth", subcommand: "copilot", marker: null },
      installability: "target",
      result_adapter: false,
      dispatch_selectable: true,
      capabilities: inferredCaps("github-copilot", "copilot", "cli"),
      // Columns + detection live-checked 2026-07-30 (issue #104/#110): `gh copilot -p`
      // real completion end to end through guild-run; per-host receipt + live
      // self-update swap. Capability RUNGS stay INFERRED (adapter-fallback-ladders
      // INFERRED_HOSTS) until all cells are live-verified.
      provenance: "verified"
    };
    OPENCODE_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "opencode",
      family: "opencode",
      adapter_binding: "self",
      surface_kind: "cli",
      detection: { bin: "opencode", requires_auth: true, auth_probe: "opencode_stored_or_env", subcommand: null, marker: null },
      installability: "target",
      result_adapter: false,
      dispatch_selectable: true,
      capabilities: inferredCaps("opencode", "opencode", "cli"),
      // Columns + detection live-checked 2026-07-30 (issue #104/#110): real completion
      // via `opencode run` (the `-p` shape was refuted and corrected, PR #109);
      // per-host receipt + live self-update swap. Capability RUNGS stay INFERRED
      // (adapter-fallback-ladders INFERRED_HOSTS) until all cells are live-verified.
      provenance: "verified"
    };
    ROVO_DEV_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "rovo-dev",
      family: "rovo",
      adapter_binding: "self",
      surface_kind: "cli",
      // capability is a subcommand of the shared `acli` bin (`acli rovodev`).
      detection: { bin: "acli", requires_auth: true, auth_probe: "acli_stored", subcommand: "rovodev", marker: null },
      installability: "target",
      result_adapter: false,
      dispatch_selectable: true,
      capabilities: inferredCaps("rovo-dev", "rovo", "cli"),
      provenance: "inferred"
    };
    KIRO_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "kiro",
      family: "kiro",
      // Own adapter map since 3.4.0 (src/adapters/kiro/map.json); its package is still the
      // universal AGENTS.md package, so the runtime adapter stays the agents-file binding.
      adapter_binding: "agents-file",
      surface_kind: "file",
      detection: {
        bin: null,
        requires_auth: false,
        auth_probe: "none",
        subcommand: null,
        marker: { config_dir: ".kiro", scope: "project", agents_placement: "AGENTS.md" }
      },
      installability: "target",
      result_adapter: false,
      // G4b (host-reachability audit): FLIPPED from true — an agents-file surface is a
      // FILE the host reads (root AGENTS.md), never a pane a lane can be dispatched into.
      // `dispatch_selectable:true` was a lie: no HostKind member, no PaneAdapter, no
      // legacy hand-authored HOST_CAPABILITY_ROWS row ever backed it (confirmed
      // unreachable through EVERY dispatch surface; the registry-DERIVED map now carries
      // a row per registry id, but a capability row is not a dispatch surface). The
      // honest column for a pane-less file surface is false.
      dispatch_selectable: false,
      capabilities: inferredCaps("kiro", "kiro", "file"),
      provenance: "inferred"
    };
    QODER_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "qoder",
      family: "qoder",
      // Own adapter map since 3.4.0 (src/adapters/qoder/map.json); its package is still the
      // universal AGENTS.md package, so the runtime adapter stays the agents-file binding.
      adapter_binding: "agents-file",
      surface_kind: "file",
      detection: {
        bin: null,
        requires_auth: false,
        auth_probe: "none",
        subcommand: null,
        marker: { config_dir: ".qoder", scope: "project", agents_placement: "AGENTS.md" }
      },
      installability: "target",
      result_adapter: false,
      // G4b: FLIPPED from true (see KIRO_ENTRY comment — agents-file is a file surface,
      // never a pane; dispatch_selectable:true was unreachable-through-every-surface).
      dispatch_selectable: false,
      capabilities: inferredCaps("qoder", "qoder", "file"),
      provenance: "inferred"
    };
    TRAE_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "trae",
      family: "trae",
      // Own adapter map since 3.4.0 (src/adapters/trae/map.json); its package is still the
      // universal AGENTS.md package, so the runtime adapter stays the agents-file binding.
      adapter_binding: "agents-file",
      surface_kind: "file",
      detection: {
        bin: null,
        requires_auth: false,
        auth_probe: "none",
        subcommand: null,
        marker: { config_dir: ".trae", scope: "project", agents_placement: "AGENTS.md" }
      },
      installability: "target",
      result_adapter: false,
      // G4b: FLIPPED from true (see KIRO_ENTRY comment — agents-file is a file surface,
      // never a pane; dispatch_selectable:true was unreachable-through-every-surface).
      dispatch_selectable: false,
      capabilities: inferredCaps("trae", "trae", "file"),
      provenance: "inferred"
    };
    GEMINI_CLI_ENTRY = hostRow3_4("gemini-cli", "gemini", "cli", "gemini", null);
    DEVIN_DESKTOP_ENTRY = hostRow3_4("devin-desktop", "devin", "app", null, { config_dir: ".devin", scope: "either", agents_placement: "AGENTS.md" });
    FACTORY_DROID_ENTRY = hostRow3_4("factory-droid", "factory", "cli", "droid", null);
    QWEN_CODE_ENTRY = hostRow3_4("qwen-code", "qwen", "cli", "qwen", null);
    CLINE_ENTRY = hostRow3_4("cline", "cline", "cli", "cline", { config_dir: ".clinerules", scope: "project", agents_placement: "AGENTS.md" });
    AMP_ENTRY = hostRow3_4("amp", "amp", "cli", "amp", null);
    GOOSE_ENTRY = hostRow3_4("goose", "goose", "cli", "goose", null);
    AIDER_ENTRY = hostRow3_4("aider", "aider", "cli", "aider", null);
    HOST_REGISTRY_ROWS = deepFreeze({
      "claude-code-cli": CLAUDE_ENTRY,
      "codex-cli": CODEX_ENTRY,
      "pi-cli": PI_ENTRY,
      "antigravity-cli": ANTIGRAVITY_ENTRY,
      "agents-file": AGENTS_FILE_ENTRY,
      "claude-code-app": CLAUDE_APP_ENTRY,
      "claude-code-web": CLAUDE_WEB_ENTRY,
      "codex-app": CODEX_APP_ENTRY,
      "claude-ai-connector": CLAUDE_AI_CONNECTOR_ENTRY,
      cursor: CURSOR_ENTRY,
      "github-copilot": GITHUB_COPILOT_ENTRY,
      opencode: OPENCODE_ENTRY,
      "rovo-dev": ROVO_DEV_ENTRY,
      kiro: KIRO_ENTRY,
      qoder: QODER_ENTRY,
      trae: TRAE_ENTRY,
      "gemini-cli": GEMINI_CLI_ENTRY,
      "devin-desktop": DEVIN_DESKTOP_ENTRY,
      "factory-droid": FACTORY_DROID_ENTRY,
      "qwen-code": QWEN_CODE_ENTRY,
      cline: CLINE_ENTRY,
      amp: AMP_ENTRY,
      goose: GOOSE_ENTRY,
      aider: AIDER_ENTRY
    });
    HOST_ID_SET = new Set(HOST_IDS);
    FAMILY_SET = new Set(HOST_FAMILIES);
    AUTH_PROBE_SET = new Set(AUTH_PROBES);
  }
});

// src/domains/config/host-id-namespace.ts
var HOST_ID_SET2;
var init_host_id_namespace = __esm({
  "src/domains/config/host-id-namespace.ts"() {
    init_host_registry_schema();
    HOST_ID_SET2 = new Set(HOST_IDS);
  }
});

// src/domains/config/adapter-fallback-ladders.ts
var RUNGS, ADAPTER_SURFACES, INFERRED_HOSTS, RUNG_SET, SURFACE_SET;
var init_adapter_fallback_ladders = __esm({
  "src/domains/config/adapter-fallback-ladders.ts"() {
    init_host_registry_schema();
    init_kernel();
    RUNGS = Object.freeze(["native", "wrapped", "bridged", "emulated", "degraded"]);
    ADAPTER_SURFACES = Object.freeze(["interaction", "session", "semantic_tool", "browser"]);
    INFERRED_HOSTS = sealSet([
      "agents-file",
      "pi-cli",
      "antigravity-cli",
      "claude-code-app",
      "claude-code-web",
      "codex-app",
      "claude-ai-connector",
      // verified-multi-host new hosts — off-box target rows, no live-host verification yet.
      "cursor",
      "github-copilot",
      "opencode",
      "rovo-dev",
      "kiro",
      "qoder",
      "trae",
      // added in 3.4.0 (rungs not yet live-verified).
      "gemini-cli",
      "devin-desktop",
      "factory-droid",
      "qwen-code",
      "cline",
      "amp",
      "goose",
      "aider"
    ], "INFERRED_HOSTS");
    RUNG_SET = new Set(RUNGS);
    SURFACE_SET = new Set(ADAPTER_SURFACES);
  }
});

// src/domains/config/host-profiles-validate.ts
var KNOWN_HOST_IDS, VALID_HOST_PROFILE_ENTRY_KEYS, VALID_HOST_PROFILE_MODEL_KEYS;
var init_host_profiles_validate = __esm({
  "src/domains/config/host-profiles-validate.ts"() {
    init_host_registry_schema();
    init_kernel();
    init_host_id_namespace();
    KNOWN_HOST_IDS = new Set(HOST_IDS);
    VALID_HOST_PROFILE_ENTRY_KEYS = sealSet(["models", "enabled"], "VALID_HOST_PROFILE_ENTRY_KEYS");
    VALID_HOST_PROFILE_MODEL_KEYS = sealSet(["cheap", "mid", "powerful"], "VALID_HOST_PROFILE_MODEL_KEYS");
  }
});

// src/domains/config/host-registry.ts
function deriveCapabilityRow(row) {
  return row.capabilities;
}
function resultAdapterForFamily(family) {
  return FAMILY_TO_ROW[family]?.result_adapter ?? false;
}
var DERIVED_HOST_CAPABILITY_ROWS, FAMILY_TO_ROW;
var init_host_registry = __esm({
  "src/domains/config/host-registry.ts"() {
    init_host_registry_schema();
    init_host_id_namespace();
    DERIVED_HOST_CAPABILITY_ROWS = (() => {
      const out = {};
      for (const id2 of HOST_IDS) {
        out[id2] = deriveCapabilityRow(HOST_REGISTRY_ROWS[id2]);
      }
      out["claude"] = out["claude-code-cli"];
      out["codex"] = out["codex-cli"];
      out["pi"] = out["pi-cli"];
      out["antigravity"] = out["antigravity-cli"];
      out["antigravity-2"] = out["antigravity-cli"];
      return out;
    })();
    FAMILY_TO_ROW = (() => {
      const out = {};
      for (const id2 of HOST_IDS) {
        const row = HOST_REGISTRY_ROWS[id2];
        const existing = out[row.family];
        if (!existing || !existing.result_adapter && row.result_adapter) {
          out[row.family] = row;
        }
      }
      return out;
    })();
  }
});

// src/domains/config/host-adapter-contract.ts
var HOST_ADAPTER_OPERATIONS;
var init_host_adapter_contract = __esm({
  "src/domains/config/host-adapter-contract.ts"() {
    init_host_registry_schema();
    init_host_id_namespace();
    init_adapter_fallback_ladders();
    HOST_ADAPTER_OPERATIONS = Object.freeze([
      "capabilities",
      "bootstrap",
      "preflight",
      "dispatch",
      "collect",
      "renderCommandSurface",
      "renderPackage",
      "renderPermissionDecision",
      "resolveModelParams",
      "memory"
    ]);
  }
});

// src/domains/config/models/provider-detect.ts
var PROVIDER_REGISTRY;
var init_provider_detect = __esm({
  "src/domains/config/models/provider-detect.ts"() {
    init_host_registry();
    init_state();
    PROVIDER_REGISTRY = [
      // The author host itself — always "detected on the host", never a cross reviewer
      // for a same-family author (the AC-8 guard handles that).
      { id: "claude", kind: "host", family: "claude", hasAdapter: resultAdapterForFamily("claude"), requiresAuth: false },
      // Codex reference adapters (the only selectable cross reviewers today).
      { id: "codex-plugin", kind: "plugin-adapter", family: "codex", bin: "codex", hasAdapter: resultAdapterForFamily("codex"), requiresAuth: true },
      { id: "codex-cli", kind: "cli", family: "codex", bin: "codex", hasAdapter: resultAdapterForFamily("codex"), requiresAuth: true },
      // Detect-only until adapters ship (OD-6) — pi/antigravity rows carry result_adapter:false.
      // (The former `gemini-cli` provider was removed when Gemini was sunset 2026-06-14.)
      { id: "pi", kind: "cli", family: "pi", bin: "pi", hasAdapter: resultAdapterForFamily("pi"), requiresAuth: false },
      // VERIFIED on-host 2026-06-16: the Antigravity CLI is `agy` (1.0.8), not `antigravity` — detection must probe `agy` or it never finds the host.
      { id: "antigravity", kind: "cli", family: "antigravity", bin: "agy", hasAdapter: resultAdapterForFamily("antigravity"), requiresAuth: false }
    ];
  }
});

// src/domains/config/models/session-identity.ts
var HOST_TO_MODEL_FAMILY, ENV_SIGNALS, KNOWN_FAMILIES, SESSION_BINDING_V1_FIELDS;
var init_session_identity = __esm({
  "src/domains/config/models/session-identity.ts"() {
    init_kernel();
    init_state();
    HOST_TO_MODEL_FAMILY = Object.freeze({
      claude: "anthropic",
      codex: "openai",
      copilot: "openai",
      cursor: "openai",
      gemini: "google",
      antigravity: "google"
    });
    ENV_SIGNALS = Object.freeze([
      { env: "GUILD_HOST_FAMILY", fromValue: true },
      { env: "CLAUDE_PLUGIN_ROOT", family: "claude" },
      { env: "CLAUDECODE", family: "claude" },
      { env: "CODEX_HOME", family: "codex" },
      { env: "CODEX_SANDBOX", family: "codex" },
      { env: "CURSOR_TRACE_ID", family: "cursor" },
      { env: "GEMINI_CLI", family: "gemini" }
    ]);
    KNOWN_FAMILIES = /* @__PURE__ */ new Set([...Object.keys(HOST_TO_MODEL_FAMILY), "cline", "zed", "aider", "windsurf", "pi"]);
    SESSION_BINDING_V1_FIELDS = Object.freeze([
      "schema_version",
      "run_id",
      "host_family",
      "surface",
      "detected_at",
      "models",
      "model_family",
      "prompt_compose",
      "evidence"
    ]);
  }
});

// src/domains/config/models/model-discovery-contract.ts
var FAILURE_REASONS;
var init_model_discovery_contract = __esm({
  "src/domains/config/models/model-discovery-contract.ts"() {
    init_session_identity();
    FAILURE_REASONS = Object.freeze([
      "timeout_budget_exceeded",
      "parse_rejected",
      "io_unavailable",
      "tool_version_out_of_range",
      "subprocess_failed",
      "http_error",
      "auth_unavailable",
      "surface_absent"
    ]);
  }
});

// src/domains/config/native-config-parser.ts
var init_native_config_parser = __esm({
  "src/domains/config/native-config-parser.ts"() {
    init_security();
  }
});

// src/domains/config/settings/config-defaults.ts
var DEFAULT_ESCALATION_MARKERS, NON_INHERITABLE_KEYS, LOG_ROTATION_THRESHOLD_BYTES, SIDECAR_MAX_BYTES4, CAPABILITY_RESOLVER_MODES, CAPABILITY_AUTO_CREATE_POLICIES, CAPABILITY_RESOLVER_MODE_AFTER_F7, CAPABILITY_RESOLVER_MODE_DEFAULT, DEFAULTS;
var init_config_defaults = __esm({
  "src/domains/config/settings/config-defaults.ts"() {
    init_kernel();
    DEFAULT_ESCALATION_MARKERS = Object.freeze([
      "I'm not sure",
      "unclear",
      "cannot determine",
      "I don't know",
      "ambiguous",
      "uncertain",
      "not enough information"
    ]);
    NON_INHERITABLE_KEYS = sealSet([
      "initiative_default",
      // OD-1: attach-to-wrong-initiative risk
      "workspace"
      // workspace.mode is root-detection-only
    ], "NON_INHERITABLE_KEYS");
    LOG_ROTATION_THRESHOLD_BYTES = 10 * 1024 * 1024;
    SIDECAR_MAX_BYTES4 = 1024 * 1024;
    CAPABILITY_RESOLVER_MODES = Object.freeze([
      "legacy",
      "observe",
      "shadow",
      "project-local",
      "strict"
    ]);
    CAPABILITY_AUTO_CREATE_POLICIES = Object.freeze(["never", "on_approval"]);
    CAPABILITY_RESOLVER_MODE_AFTER_F7 = "observe";
    CAPABILITY_RESOLVER_MODE_DEFAULT = CAPABILITY_RESOLVER_MODE_AFTER_F7;
    DEFAULTS = deepFreeze({
      rigor: "standard",
      auto_approve: [],
      review: "local",
      host: "auto",
      /**
       * rf-wi-01 (v23x-deferred-followups G1) — the sanctioned P1-L10 host-autonomy
       * override (host_mode × guild_gates orthogonality invariant, permission-policy-schema.ts).
       * null (default) = no override; the host's own default ("ask", lifted to "bypass_all" for
       * unattended team panes per issue #54) applies. NOT under `security.` — the #54 lane
       * explicitly reverted an ad-hoc `security.host_mode` key because it bypassed this schema;
       * this top-level placement (sibling of the `host` dispatch selector) is the registered
       * replacement. One of only three keys ever legitimately null-typed at the top level.
       */
      host_mode: null,
      roles: { host: null, advisory: null, adversarial: null },
      host_profiles: {},
      initiative_default: null,
      index: "auto",
      record_status_runs: true,
      codex_skip_enforcement: "warn",
      agent_mode: "auto",
      workspace: { mode: "auto" },
      models: {
        enabled: true,
        // G4b (host-reachability): every host in the registry's HOST_IDS gets an
        // explicit tier slot — NOT generated by importing HOST_IDS here (this file's
        // own contract, stated in the module doc comment above, is to stay free of
        // internal runtime imports so core settings code can load it before the
        // host-runtime layer). The literal key set below IS the full 16-id HOST_IDS
        // roster (host-registry-schema.ts) enumerated by hand; a test
        // (scripts/lib/config-defaults-tiers-host-ids.test.ts) asserts the two
        // stay in sync so this can never silently drift again the way it had (7 of
        // 16 hosts were missing a slot before this fix). Only claude-code-cli has a
        // non-null model — every other host's registry row carries `models.<tier>.model:
        // null` (no Guild-mapped model), so `null` here is the HONEST default, not a
        // gap (see tier-defaults.ts's `tierDefaults()` for the runtime-computed
        // equivalent this static scaffold mirrors).
        tiers: {
          cheap: { "claude-code-cli": "haiku", "codex-cli": null, "pi-cli": null, "antigravity-cli": null, "agents-file": null, "claude-code-app": null, "claude-code-web": null, "codex-app": null, "claude-ai-connector": null, cursor: null, "github-copilot": null, opencode: null, "rovo-dev": null, kiro: null, qoder: null, trae: null, "gemini-cli": null, "devin-desktop": null, "factory-droid": null, "qwen-code": null, cline: null, amp: null, goose: null, aider: null },
          mid: { "claude-code-cli": "sonnet", "codex-cli": null, "pi-cli": null, "antigravity-cli": null, "agents-file": null, "claude-code-app": null, "claude-code-web": null, "codex-app": null, "claude-ai-connector": null, cursor: null, "github-copilot": null, opencode: null, "rovo-dev": null, kiro: null, qoder: null, trae: null, "gemini-cli": null, "devin-desktop": null, "factory-droid": null, "qwen-code": null, cline: null, amp: null, goose: null, aider: null },
          powerful: { "claude-code-cli": "opus", "codex-cli": null, "pi-cli": null, "antigravity-cli": null, "agents-file": null, "claude-code-app": null, "claude-code-web": null, "codex-app": null, "claude-ai-connector": null, cursor: null, "github-copilot": null, opencode: null, "rovo-dev": null, kiro: null, qoder: null, trae: null, "gemini-cli": null, "devin-desktop": null, "factory-droid": null, "qwen-code": null, cline: null, amp: null, goose: null, aider: null }
        },
        scoreWeights: {
          workType: 0,
          blastRadius: 1,
          dependsOn: 1,
          security: 1,
          priorEscalation: 1
        },
        thresholds: { mid: 1, powerful: 3 },
        advisorRounds: 2,
        escalationMarkers: DEFAULT_ESCALATION_MARKERS,
        recallBeforeRead: true,
        recallScoreThreshold: 0.4,
        structuredOutputRequired: true,
        cacheTTL: { coordinator: "1h", leaf: "5m" },
        importanceGate: 3,
        compositeRecall: true,
        importanceAtIngest: true,
        ingestSimilarityGate: 0.8,
        shortOutputThreshold: {},
        knowledge: {
          maxDepth: 8,
          maxBranching: 12,
          minTopicImportance: 0.4,
          relMinConf: 0.5,
          maxFiles: 3e3,
          maxTokens: 1e6,
          batchSize: 20
        }
      },
      security: {
        bypass_permissions_policy: "audit"
      },
      secrets_policy: {
        env_allowlist: [],
        redaction_patterns: [],
        fail_mode_durable: "closed",
        fail_mode_telemetry: "open"
      },
      mcp: {
        tool_description_hashes: {},
        stdio_available: true,
        http_available: false,
        bridge_package: null
      },
      /**
       * Project-capability localization (spec S5; decisions cap-loc-D04 new-install
       * policy, cap-loc-D03 migration window). Closes audit gaps D12 (no config keys
       * existed), F3 (resolver-mode ownership undefined) and F10 (budget "3–4").
       *
       * These keys select WHICH DEFINITIONS RESOLVE — they are deliberately NOT
       * security-sensitive (`isSecuritySensitiveKey` matches none of them, correctly).
       * What a lane may DO stays with `capability_scope` and the permission keys.
       *
       * Scope is `project` for all four, which is what the CONFIG_SCHEMA generator
       * already emits unconditionally — capability ownership is per project by
       * definition (the umbrella and each child answer "what roles do I need"
       * independently, and D03 has the four repos migrating at different rates). Per
       * S5 spec-call #2, per-key `scope` is NOT introduced here: the right values fall
       * out with zero generator change, and adding it would touch every existing key.
       */
      capability: {
        /**
         * Which resolver mode this project is in on D03's migration ladder. Config
         * records WHERE WE ARE, never WHETHER WE MAY MOVE — advance conditions are
         * gate criteria the initiative evaluates, and a mode change is a deliberate
         * write.
         *
         * DEFAULT IS `observe` (D04), unlocked by F7 landing — see
         * CAPABILITY_RESOLVER_MODE_DEFAULT above for what would revert it. Never
         * silently defaulted: an unset value resolves with provenance `default`, so
         * `config show --sources` shows it was never chosen.
         */
        resolver_mode: CAPABILITY_RESOLVER_MODE_DEFAULT,
        /**
         * Max capability proposals surfaced per project (D04/F10: fixed at 4, not
         * "3–4"). Range [0, 4] — the same ceiling S1's profile validator enforces, so
         * the two cannot disagree. 0 is legal: "profile but never propose".
         */
        suggestion_budget: 4,
        /**
         * Roles a new install starts with. EMPTY BY DESIGN — a non-empty default would
         * ship a roster, which is precisely what localization exists to stop. Empty ⇒
         * Learn proposes.
         */
        starter_roles: [],
        /** Whether an approved proposal may auto-advance the resolver mode (D04). */
        auto_create_policy: "on_approval"
      },
      statusline: false,
      adversarial_review_provider: "auto",
      loops: null,
      loop_cap: 16,
      codex_cap: 5,
      // Run and memory lifetimes (lifetime-policy.ts). memory_delete_days null never deletes.
      lifetime: {
        idle_minutes: 120,
        abandon_days: 14,
        archive_days: 30,
        memory_archive_days: 90,
        memory_delete_days: null
      },
      // Knowledge store query sizes (knowledge-policy.ts): hits a query returns when
      // its caller names no limit, and hits the intake block cites.
      knowledge: {
        query_limit: 10,
        intake_limit: 5
      },
      // Which runtime the hook launcher uses (hooks/guild-hook.sh): auto runs Bun
      // when it is on PATH, else Node; always needs Bun; never always runs Node.
      // GUILD_HOOK_RUNTIME=node|bun overrides it.
      runtime: {
        bun: "auto"
      },
      // Embeddings for recall.backend: hybrid (embeddings-policy.ts). provider none
      // embeds nothing; a call leaves only for a destination in consented_destinations.
      embeddings: {
        provider: "none",
        endpoint: "",
        model: "",
        api_key_env: "GUILD_EMBEDDINGS_API_KEY",
        max_sensitivity: "internal",
        consented_destinations: []
      },
      // Team store (remote-store-policy.ts). provider none queries local data only;
      // nothing is uploaded or searched remotely unless url is in consented_destinations.
      // retention_seconds must be at least ten times query_deadline_ms.
      remote_store: {
        provider: "none",
        url: "",
        namespace: "",
        repo_id: "",
        user: "",
        credential_env: "GUILD_REMOTE_STORE_TOKEN",
        query_deadline_ms: 3e4,
        retention_seconds: 3600,
        max_sensitivity: "internal",
        consented_destinations: []
      },
      // guild.model_policy.v2 (dynamic-host-model-routing T5): durable operator model
      // routing intent. null = not configured — v2 routing stays off and the legacy
      // tier maps drive generic preferences for the §6 migration window. When set, the
      // object must pass the §5 closed-key validator (config-cli validateModelPolicy).
      model_policy: null,
      defaults: {
        auto_learn: false,
        adversarial: "on",
        team: { size: null, always_include: [] },
        review_workflow: "standard",
        skill_policy: "standard",
        gates: { auto_approve: [] },
        wiki: { share_mode: "team", autopromote: true },
        quality: { budget: { per_class_minutes: 10, total_minutes: 30 } },
        reporting: "standard",
        index: {
          enabled: true,
          kg_node_threshold: 2e3,
          kg_size_threshold_mb: 1,
          links_edge_threshold: 2e3,
          runs_threshold: 20,
          wiki_file_threshold: 500
        },
        cross_host: { enabled: false, hosts: {}, fallback_to_claude: true },
        retry: { max_attempts: 1, backoff: "exponential" },
        resume: { enabled: true },
        heartbeat_timeout_ms: 6e5,
        capability_manifest_ttl_s: 3600,
        // plugin-update-lifecycle G1 AC-6: update-signal behavior. `notify` prints
        // the SessionStart signal; `auto` additionally stages the host apply path;
        // `off` silences everything. cadence_hours bounds the ls-remote cache TTL.
        update: { mode: "notify", cadence_hours: 24 },
        allowed_tools: [],
        /**
         * rf-wi-01 (G1) — registers the guard src/runtime/hooks/lean-lead-guard.ts already reads
         * tolerantly. enabled: advisory master toggle. hands_on_edit_threshold: direct lead
         * Edit/Write ops before the inline-shortcut-expired advisory fires (SKILL.md
         * "Inline shortcut under high autonomy").
         */
        lean_lead: { enabled: true, hands_on_edit_threshold: 8 },
        /**
         * rf-wi-01 (G1) — registers the guard src/runtime/hooks/lifecycle-gate.ts already reads
         * tolerantly. enabled: master toggle. adhoc_activity_threshold: ad-hoc (non-skill)
         * activity count before the lifecycle gate advisory fires.
         */
        lifecycle_gate: { enabled: true, adhoc_activity_threshold: 20 },
        /**
         * Issue #93 — dispatch-safety knobs for the #56 backend-degradation guard
         * (src/domains/dispatch/backends/backend-degradation.ts).
         *
         * `block_unmarked_lanes` engages STRICT mode: a Guild lane dispatch carrying
         * NO structured producer marker (`prompt_only` evidence — the hand-rolled
         * `Agent()` drift shape) becomes BLOCKABLE instead of merely recorded. It
         * also denies, in every agent_mode, a lane whose env carries lane carriers
         * but no `GUILD_DISPATCH_PRODUCER` marker (`carrier_only`, #144).
         *
         * DEFAULT IS `false` ON PURPOSE, and that is load-bearing rather than
         * timidity. `classifyLaneEvidence` grades a fully-substituted lane brief that
         * was merely QUOTED in a prompt as `prompt_only` too — by text it is
         * indistinguishable from the real dispatch (backend-degradation.ts's
         * lane-brief signature note, adversarial review round 3). So strict mode
         * trades the no-false-positive-on-a-quoted-brief invariant for tighter drift
         * coverage, which is an operator's call to make, never a shipped default.
         *
         * PR #85 (G3) shipped this rung as the env flag `GUILD_BLOCK_UNMARKED_LANES`
         * only, deliberately deferring schema registration to avoid colliding with
         * rf-wi-01's closed-schema work. That work landed (PR #87), so this is the
         * promised followup: the key is now discoverable and validated, and the env
         * var survives as a per-session OVERRIDE (both directions) on top of it.
         */
        dispatch: { block_unmarked_lanes: false }
      }
    });
  }
});

// src/domains/config/policy/policy-keys.ts
var POLICY_KEYS, BY_KEY2, POLICY_KEY_ALIASES, HOST_FAMILY_TOKENS, MODEL_FAMILY_TOKENS, MODEL_NAME_PATTERNS, INVENTORY_KEY_PATTERNS;
var init_policy_keys = __esm({
  "src/domains/config/policy/policy-keys.ts"() {
    init_kernel();
    POLICY_KEYS = deepFreeze([
      // Tier SELECTORS — which tier a lane starts at, never which model serves it.
      {
        key: "tiers.default",
        type: "enum",
        values: ["cheap", "mid", "powerful"],
        default: "mid",
        note: "tier a lane starts at when its score names none; the adapter maps tier\u2192model at dispatch"
      },
      // Score floors — the complexity score at which a lane is promoted a tier.
      {
        key: "tiers.floors.mid",
        type: "number",
        min: 0,
        max: 10,
        default: 3,
        note: "complexity-score floor at which a lane resolves to the mid tier"
      },
      {
        key: "tiers.floors.powerful",
        type: "number",
        min: 0,
        max: 10,
        default: 6,
        note: "complexity-score floor at which a lane resolves to the powerful tier"
      },
      {
        key: "advisorRounds",
        type: "integer",
        min: 0,
        max: 10,
        default: 2,
        note: "advisor escalation rounds a cell may spend before it blocks with next_need: budget (R72)"
      },
      {
        key: "budget.tokens",
        type: "integer",
        min: 0,
        default: null,
        note: "optional per-run token cap; null = uncapped. D-PROBE and inner verify do not decrement it"
      },
      {
        key: "budget.usd",
        type: "number",
        min: 0,
        default: null,
        note: "optional per-run spend cap in USD; null = uncapped"
      },
      {
        key: "team.compose_scope",
        type: "enum",
        values: ["phase", "goal"],
        default: "phase",
        note: "whether team-compose mints per phase or slices a roster per goal (KTD62)"
      },
      {
        key: "recall.backend",
        type: "enum",
        values: ["bm25", "hybrid"],
        default: "bm25",
        note: "recall backend; embeddings are cache only and a missing model fails open to bm25 (KTD67)"
      },
      {
        key: "recall.thresholds.min_score",
        type: "number",
        min: 0,
        max: 1,
        default: 0.2,
        note: "minimum BM25 score a recall hit needs to enter a bundle"
      },
      {
        key: "recall.thresholds.max_hits",
        type: "integer",
        min: 1,
        max: 100,
        default: 8,
        note: "maximum recall hits a lane bundle may carry"
      },
      {
        key: "review.critic",
        type: "enum",
        values: ["off", "advisor"],
        default: "advisor",
        note: "who plays critic; `advisor` is the machinery agent, never a new model family (KTD68)"
      },
      {
        key: "review.independence",
        type: "boolean",
        default: true,
        note: "a Team Lead may not review its own cell (KTD58); false only for single-agent local runs"
      },
      {
        key: "wiki.autopromote",
        type: "boolean",
        default: true,
        note: "harvest auto-promotes decisions on this cwd; false = candidates-only (KTD35)"
      },
      {
        key: "capabilities.projection",
        type: "boolean",
        default: false,
        note: "project this root's specialists, skills and mcp tools into the host's own folders at SessionStart (opt-in; layout 3)"
      },
      {
        key: "agent_mode",
        type: "enum",
        values: ["auto", "team", "agent", "subagent"],
        default: "auto",
        note: "dispatch backend PREFERENCE only; never a statement about which host is running"
      },
      {
        key: "dispatch.max_instances",
        type: "integer",
        min: 1,
        max: 32,
        default: 4,
        note: "live worker instances one run may hold at once; CONCURRENCY, not a roster cap (R46/KTD30)"
      }
    ]);
    BY_KEY2 = new Map(POLICY_KEYS.map((s) => [s.key, s]));
    POLICY_KEY_ALIASES = Object.freeze({
      "defaults.wiki.autopromote": "wiki.autopromote",
      "defaults.agent_mode": "agent_mode",
      "defaults.team.compose_scope": "team.compose_scope",
      "defaults.recall.backend": "recall.backend",
      "defaults.review.critic": "review.critic",
      "defaults.advisorRounds": "advisorRounds"
    });
    HOST_FAMILY_TOKENS = Object.freeze([
      "claude",
      "codex",
      "cursor",
      "gemini",
      "copilot",
      "windsurf",
      "aider",
      "antigravity",
      "pi",
      "cline",
      "continue",
      "zed"
    ]);
    MODEL_FAMILY_TOKENS = Object.freeze([
      "anthropic",
      "openai",
      "google"
    ]);
    MODEL_NAME_PATTERNS = Object.freeze([
      /\bopus\b/i,
      /\bsonnet\b/i,
      /\bhaiku\b/i,
      /\bfable\b/i,
      /\bgpt-?[0-9]/i,
      /\bo[1-9](?:-(?:mini|pro|preview))?\b/i,
      /\bgemini-[0-9]/i,
      /\bclaude-[a-z0-9]/i,
      /\bllama-?[0-9]/i,
      /\bmistral\b/i,
      /\bgrok-?[0-9]/i,
      /\bdeepseek\b/i,
      /\bqwen\b/i
    ]);
    INVENTORY_KEY_PATTERNS = Object.freeze([
      /^models(\.|$)/,
      /^defaults\.models(\.|$)/,
      /^host_profiles(\.|$)/,
      /^defaults\.host_profiles(\.|$)/,
      /^host(\.|$)/,
      /^defaults\.host(\.|$)/,
      /^roles\.[^.]+\.host(\.|$)/,
      /^defaults\.cross_host(\.|$)/
    ]);
  }
});

// src/domains/config/policy/policy-resolver.ts
var POLICY_FILES, ALIASES_BY_CANONICAL;
var init_policy_resolver = __esm({
  "src/domains/config/policy/policy-resolver.ts"() {
    init_policy_keys();
    init_state();
    POLICY_FILES = Object.freeze({
      project: "config/project.json",
      projectLocal: "config/project.local.json",
      workspace: "config/workspace.json",
      workspaceLocal: "config/workspace.local.json"
    });
    ALIASES_BY_CANONICAL = (() => {
      const m = /* @__PURE__ */ new Map();
      for (const [legacy, target] of Object.entries(POLICY_KEY_ALIASES)) {
        m.set(target, [...m.get(target) ?? [], legacy]);
      }
      return m;
    })();
  }
});

// src/domains/config/settings/config-validation.ts
var init_config_validation = __esm({
  "src/domains/config/settings/config-validation.ts"() {
    init_host_id_namespace();
  }
});

// src/domains/config/models/model-policy.ts
var POLICY_PURPOSES, REVIEW_CLASS_PURPOSES, COMPLEXITIES, CONDITION_KINDS, INDEPENDENCE_LEVELS, POLICY_TIERS, OPERATOR_BASELINE_POLICY;
var init_model_policy = __esm({
  "src/domains/config/models/model-policy.ts"() {
    init_kernel();
    POLICY_PURPOSES = Object.freeze([
      "general",
      "implementation",
      "planning",
      "research",
      "advisory",
      "adversarial",
      "security",
      "adversarial-security"
    ]);
    REVIEW_CLASS_PURPOSES = Object.freeze([
      "advisory",
      "adversarial",
      "security",
      "adversarial-security"
    ]);
    COMPLEXITIES = Object.freeze(["easy", "medium", "hard"]);
    CONDITION_KINDS = Object.freeze([
      "always",
      "producer_model_family_is",
      "producer_model_family_is_not"
    ]);
    INDEPENDENCE_LEVELS = Object.freeze(["none", "prefer_cross_family", "require_cross_family"]);
    POLICY_TIERS = Object.freeze(["cheap", "mid", "powerful"]);
    OPERATOR_BASELINE_POLICY = deepFreeze({
      version: 2,
      allow_advertised_attempt: false,
      purposes: {
        general: {
          min_effective_complexity: "easy",
          independence: "none",
          confirm_on_degradation: true,
          routes: [
            {
              complexity: "easy",
              preferred: [{ selector: "alias:haiku", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:tier=cheap" }],
              provider_default: "allow_last_resort"
            },
            {
              complexity: "medium",
              preferred: [{ selector: "alias:sonnet", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:tier=mid" }],
              provider_default: "allow_last_resort"
            },
            {
              complexity: "hard",
              preferred: [{ selector: "id:claude-fable-5", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }, { selector: "expr:tier=powerful" }],
              provider_default: "allow_last_resort"
            }
          ]
        },
        implementation: {
          min_effective_complexity: "easy",
          independence: "none",
          confirm_on_degradation: true,
          routes: [
            {
              complexity: "easy",
              preferred: [{ selector: "alias:haiku", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:tier=cheap" }],
              provider_default: "allow_last_resort"
            },
            {
              complexity: "medium",
              preferred: [{ selector: "alias:sonnet", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:tier=mid" }],
              provider_default: "allow_last_resort"
            },
            {
              complexity: "hard",
              preferred: [{ selector: "id:claude-fable-5", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }, { selector: "expr:tier=powerful" }],
              provider_default: "allow_last_resort"
            }
          ]
        },
        planning: {
          min_effective_complexity: "easy",
          independence: "none",
          confirm_on_degradation: true,
          routes: [
            {
              complexity: "easy",
              preferred: [{ selector: "alias:haiku", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:tier=cheap" }],
              provider_default: "allow_last_resort"
            },
            {
              complexity: "medium",
              preferred: [{ selector: "alias:sonnet", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:tier=mid" }],
              provider_default: "allow_last_resort"
            },
            {
              complexity: "hard",
              preferred: [{ selector: "id:claude-fable-5", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }, { selector: "expr:tier=powerful" }],
              provider_default: "allow_last_resort"
            }
          ]
        },
        research: {
          // Redundant with the §3 forced floor; stated for closure.
          min_effective_complexity: "hard",
          independence: "none",
          confirm_on_degradation: true,
          routes: [
            {
              complexity: "hard",
              // the ONLY reachable value (research_always_hard, §3)
              preferred: [{ selector: "id:claude-fable-5", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }, { selector: "expr:tier=powerful" }],
              provider_default: "forbid"
            }
          ]
        },
        advisory: {
          min_effective_complexity: "easy",
          independence: "prefer_cross_family",
          confirm_on_degradation: true,
          routes: [
            {
              complexity: "any",
              preferred: [{ selector: "id:gpt-5.6-sol", effort: "xhigh", capabilities: [] }],
              fallbacks: [{ selector: "expr:model_family=gpt;tier=powerful" }],
              provider_default: "forbid"
            }
          ]
        },
        adversarial: {
          min_effective_complexity: "easy",
          // Same-family fallback allowed but ALWAYS weak-labelled (resolution §7a).
          independence: "prefer_cross_family",
          confirm_on_degradation: true,
          routes: [
            {
              // Producer is not gpt-family → gpt reviewer is cross-family.
              complexity: "any",
              condition: { kind: "producer_model_family_is_not", model_family: "gpt" },
              preferred: [{ selector: "id:gpt-5.6-sol", effort: "xhigh", capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }],
              // may be same-family as producer ⇒ weak, labelled
              provider_default: "forbid"
            },
            {
              // Producer IS gpt-family → claude reviewer restores independence.
              complexity: "any",
              condition: { kind: "producer_model_family_is", model_family: "gpt" },
              preferred: [{ selector: "id:claude-opus-4-8", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:model_family=claude;tier=powerful" }],
              provider_default: "forbid"
            },
            {
              // Producer family unknown → weak either way (resolution §7a); review still runs.
              complexity: "any",
              preferred: [{ selector: "id:gpt-5.6-sol", effort: "xhigh", capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }],
              provider_default: "forbid"
            }
          ]
        },
        security: {
          min_effective_complexity: "easy",
          independence: "none",
          // same-family claude is deliberate (pinned-model rationale)
          confirm_on_degradation: true,
          routes: [
            {
              complexity: "any",
              preferred: [{ selector: "id:claude-opus-4-8", effort: null, capabilities: [] }],
              // pinned id REQUIRED (§5)
              fallbacks: [{ selector: "expr:model_family=claude;tier=powerful" }],
              provider_default: "forbid"
            }
          ]
        },
        "adversarial-security": {
          min_effective_complexity: "easy",
          independence: "require_cross_family",
          // adjudicated weak ⇒ NO strong sign-off (resolution §7a)
          confirm_on_degradation: true,
          routes: [
            {
              // Producer not gpt-family → gpt reviewer is cross-family.
              complexity: "any",
              condition: { kind: "producer_model_family_is_not", model_family: "gpt" },
              preferred: [{ selector: "id:gpt-5.6-sol", effort: "xhigh", capabilities: [] }],
              // Cannot restore independence on this branch ⇒ weak ⇒ NO strong sign-off.
              fallbacks: [{ selector: "id:claude-opus-4-8" }],
              provider_default: "forbid"
            },
            {
              // Producer IS gpt-family → claude restores family independence.
              complexity: "any",
              condition: { kind: "producer_model_family_is", model_family: "gpt" },
              preferred: [{ selector: "id:claude-opus-4-8", effort: null, capabilities: [] }],
              fallbacks: [],
              // nothing further — beyond this there is NO strong sign-off
              provider_default: "forbid"
            },
            {
              // Producer family unknown → weak regardless; NO strong sign-off.
              complexity: "any",
              preferred: [{ selector: "id:gpt-5.6-sol", effort: "xhigh", capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }],
              provider_default: "forbid"
            }
          ]
        }
      }
    });
  }
});

// src/domains/config/settings/settings-reader.ts
var yaml2, VALID_TIER_HOST_KEYS, KNOWN_HOST_IDS2, DISPATCH_HOST_IDS, RESOLVER_TIER1_KEYS;
var init_settings_reader = __esm({
  "src/domains/config/settings/settings-reader.ts"() {
    init_host_registry_schema();
    init_host_id_namespace();
    init_host_profiles_validate();
    init_security();
    init_config_defaults();
    init_model_policy();
    init_kernel();
    init_state();
    init_state();
    yaml2 = loadYamlApi();
    VALID_TIER_HOST_KEYS = new Set(HOST_IDS);
    KNOWN_HOST_IDS2 = new Set(HOST_IDS);
    DISPATCH_HOST_IDS = new Set(
      HOST_IDS.filter((id2) => HOST_REGISTRY_ROWS[id2].dispatch_selectable === true)
    );
    RESOLVER_TIER1_KEYS = sealSet([
      "rigor",
      "auto_approve",
      "review",
      "host",
      "host_mode",
      "roles",
      "host_profiles",
      "initiative_default",
      "index",
      "record_status_runs",
      "codex_skip_enforcement",
      "agent_mode",
      "workspace",
      "models",
      "security",
      "secrets_policy",
      "mcp",
      "capability",
      // S5 (cap-loc-D04) — capability localization policy
      "statusline",
      // R-009
      "adversarial_review_provider",
      // R-008
      "loops",
      "loop_cap",
      "codex_cap",
      "defaults",
      "model_policy",
      // T5 dynamic-host-model-routing: guild.model_policy.v2 (optional closed key)
      "lifetime",
      // run and memory lifetimes (lifetime-policy.ts)
      "embeddings",
      // hybrid-recall embedder and egress consent (embeddings-policy.ts)
      "remote_store",
      // team store and its egress consent (remote-store-policy.ts)
      "knowledge",
      // knowledge store query sizes (knowledge-policy.ts)
      "runtime"
      // hook launcher runtime, read by hooks/guild-hook.sh (runtime-policy.ts)
    ], "RESOLVER_TIER1_KEYS");
  }
});

// src/domains/config/settings/settings-resolver.ts
var init_settings_resolver = __esm({
  "src/domains/config/settings/settings-resolver.ts"() {
    init_settings_reader();
    init_settings_reader();
    init_state();
  }
});

// src/domains/config/settings/workspace-mode.ts
var init_workspace_mode = __esm({
  "src/domains/config/settings/workspace-mode.ts"() {
    init_settings_resolver();
  }
});

// src/domains/config/models/tier-model.ts
var init_tier_model = __esm({
  "src/domains/config/models/tier-model.ts"() {
    init_host_id_namespace();
  }
});

// src/domains/config/capability/catalog-cache.ts
var MODEL_CATALOG_CACHE_DIRNAME, MODEL_CATALOG_CACHE_REL_SEGMENTS, MODEL_CATALOG_CACHE_REL, CACHE_KEY_COMPONENTS;
var init_catalog_cache = __esm({
  "src/domains/config/capability/catalog-cache.ts"() {
    init_state();
    MODEL_CATALOG_CACHE_DIRNAME = "model-catalog";
    MODEL_CATALOG_CACHE_REL_SEGMENTS = Object.freeze([GUILD_DIR_NAME, "indexes", MODEL_CATALOG_CACHE_DIRNAME]);
    MODEL_CATALOG_CACHE_REL = MODEL_CATALOG_CACHE_REL_SEGMENTS.join("/");
    CACHE_KEY_COMPONENTS = Object.freeze([
      "target_id",
      "family",
      "surface",
      "provider_kind",
      "auth_mode",
      "account_fingerprint",
      "endpoint_fingerprint",
      "org_fingerprint",
      "tool_version",
      "adapter_id",
      "adapter_version",
      "run_scope"
    ]);
  }
});

// src/domains/config/capability/compatibility-usage.ts
var COMPATIBILITY_ASSET_KINDS, COMPATIBILITY_READ_REASONS, BENIGN_COMPATIBILITY_READ_REASONS, DEPENDENCE_COMPATIBILITY_READ_REASONS, BENIGN_REASON_SET, READ_REASON_SET, ASSET_KIND_SET, RESOLVER_MODE_SET;
var init_compatibility_usage = __esm({
  "src/domains/config/capability/compatibility-usage.ts"() {
    init_config_defaults();
    COMPATIBILITY_ASSET_KINDS = Object.freeze([
      "shipped_template",
      "shipped_domain_skill"
    ]);
    COMPATIBILITY_READ_REASONS = Object.freeze([
      "no_project_definition",
      "explicit_legacy_mode",
      "rollback",
      "mint_source",
      "shadow_comparison"
    ]);
    BENIGN_COMPATIBILITY_READ_REASONS = Object.freeze(["mint_source", "shadow_comparison"]);
    DEPENDENCE_COMPATIBILITY_READ_REASONS = Object.freeze(
      COMPATIBILITY_READ_REASONS.filter(
        (r) => !BENIGN_COMPATIBILITY_READ_REASONS.includes(r)
      )
    );
    BENIGN_REASON_SET = new Set(BENIGN_COMPATIBILITY_READ_REASONS);
    READ_REASON_SET = new Set(COMPATIBILITY_READ_REASONS);
    ASSET_KIND_SET = new Set(COMPATIBILITY_ASSET_KINDS);
    RESOLVER_MODE_SET = new Set(CAPABILITY_RESOLVER_MODES);
  }
});

// src/domains/config/capability/resolver-mode.ts
var RESOLVER_AUTHORITIES, CAPABILITY_RESOLUTION_INTENTS, MODE_POLICIES, RESOLVER_MODE_POLICIES, MODE_RANK, RESOLVER_MODE_FAILURES, RESOLVER_MODE_FAILURE_SET, MODE_TRANSITION_DIRECTIONS;
var init_resolver_mode = __esm({
  "src/domains/config/capability/resolver-mode.ts"() {
    init_compatibility_usage();
    RESOLVER_AUTHORITIES = Object.freeze(["legacy", "project-local"]);
    CAPABILITY_RESOLUTION_INTENTS = Object.freeze([
      /** A live lane needs this definition to run. */
      "dispatch",
      /** Minting a project-local role FROM a shipped template. The migration WORKING. */
      "mint",
      /** The A-side of a shadow comparison. Also the migration working. */
      "shadow_compare",
      /** Replaying a historical run record against the compatibility surface. */
      "replay",
      /** A deliberate return to the legacy path after a failed adoption. */
      "rollback"
    ]);
    MODE_POLICIES = /* @__PURE__ */ new Map([
      [
        "legacy",
        Object.freeze({
          mode: "legacy",
          authority: "legacy",
          project_resolver_runs: false,
          capability_writes_permitted: false,
          project_side_effects_permitted: false,
          compatibility_available: true,
          compatibility_intents: Object.freeze([
            "dispatch",
            "mint",
            "replay",
            "rollback"
          ]),
          local_creation_permitted: false,
          profiles_emitted: false
        })
      ],
      [
        "observe",
        Object.freeze({
          mode: "observe",
          authority: "legacy",
          project_resolver_runs: true,
          // THE defining constraint of observe. D03's advance condition is a
          // before/after tree hash proving zero live writes; a policy that permitted
          // writes here would make that condition unprovable by construction.
          capability_writes_permitted: false,
          project_side_effects_permitted: false,
          compatibility_available: true,
          compatibility_intents: Object.freeze([
            "dispatch",
            "mint",
            "replay",
            "rollback"
          ]),
          local_creation_permitted: false,
          profiles_emitted: true
        })
      ],
      [
        "shadow",
        Object.freeze({
          mode: "shadow",
          authority: "legacy",
          project_resolver_runs: true,
          // Local creation is a HUMAN authority event, so it is permitted; but the
          // project-local RESOLVER still may not originate a mint or a dispatch. The
          // two are deliberately separate flags: collapsing them would either block
          // the approvals the phase exists to collect, or let the shadow side act.
          capability_writes_permitted: true,
          project_side_effects_permitted: false,
          compatibility_available: true,
          compatibility_intents: Object.freeze([
            "dispatch",
            "mint",
            "shadow_compare",
            "replay",
            "rollback"
          ]),
          local_creation_permitted: true,
          profiles_emitted: true
        })
      ],
      [
        "project-local",
        Object.freeze({
          mode: "project-local",
          authority: "project-local",
          project_resolver_runs: true,
          capability_writes_permitted: true,
          project_side_effects_permitted: true,
          compatibility_available: true,
          // NOT `dispatch`. A live dispatch with no project definition must FAIL
          // TYPED, not quietly read a shipped template — that silent read is the
          // exact behaviour the mode exists to end.
          compatibility_intents: Object.freeze(["replay", "rollback", "mint"]),
          local_creation_permitted: true,
          profiles_emitted: true
        })
      ],
      [
        "strict",
        Object.freeze({
          mode: "strict",
          authority: "project-local",
          project_resolver_runs: true,
          capability_writes_permitted: true,
          project_side_effects_permitted: true,
          // The end state: the surface is gone. No intent reaches it, including
          // replay — a strict project that still needs to replay history must step
          // back down the ladder deliberately, which is a recorded mode change.
          compatibility_available: false,
          compatibility_intents: Object.freeze([]),
          local_creation_permitted: true,
          profiles_emitted: true
        })
      ]
    ]);
    RESOLVER_MODE_POLICIES = Object.freeze(
      // Built from the PRIVATE policy map's own keys, NOT from the mutable exported
      // ladder — same reasoning as MODE_RANK below (CODEX #8).
      Object.fromEntries([...MODE_POLICIES].map(([m, p]) => [m, p]))
    );
    MODE_RANK = new Map(
      [...MODE_POLICIES.keys()].map((m, i) => [m, i])
    );
    RESOLVER_MODE_FAILURES = Object.freeze([
      /** The request itself was malformed (proxy, accessor, unknown key, bad scalar). */
      "invalid_request",
      /** `mode` is not a member of the ladder. NEVER coerced to the default. */
      "unknown_mode",
      /** No project-local definition exists, and the mode does not permit a compatibility read. */
      "no_project_definition",
      /** The mode has no compatibility surface at all (strict). */
      "compatibility_unavailable_in_mode",
      /** The surface exists, but not for this intent (e.g. `dispatch` under project-local). */
      "intent_not_permitted_in_mode",
      /** Neither a project definition nor a compatibility asset was supplied. */
      "no_definition_anywhere",
      /** The mode forbids the write this request would require. */
      "write_not_permitted_in_mode",
      /** A mode transition that skips rungs without an explicit acknowledgement. */
      "transition_skips_rungs",
      /** A downward transition without a recorded reason. */
      "transition_regresses_without_reason",
      /** Source and target are the same rung. */
      "transition_is_noop"
    ]);
    RESOLVER_MODE_FAILURE_SET = new Set(RESOLVER_MODE_FAILURES);
    MODE_TRANSITION_DIRECTIONS = Object.freeze(["advance", "regress"]);
  }
});

// src/domains/config/capability/compatibility-catalog.ts
var SHIPPED_TEMPLATE_COUNT, SHIPPED_DOMAIN_SKILL_IDS, SHIPPED_DOMAIN_SKILL_COUNT, SHIPPED_COMPATIBILITY_ASSET_COUNT, COMPATIBILITY_ASSET_ROOTS, COMPATIBILITY_DEPRECATION_STATES, DEPRECATION_STATE_SET;
var init_compatibility_catalog = __esm({
  "src/domains/config/capability/compatibility-catalog.ts"() {
    init_compatibility_usage();
    init_resolver_mode();
    SHIPPED_TEMPLATE_COUNT = 15;
    SHIPPED_DOMAIN_SKILL_IDS = Object.freeze([
      "architect-adr-writer",
      "architect-systems-design",
      "architect-tradeoff-matrix",
      "backend-api-contract",
      "backend-data-layer",
      "backend-migration-writer",
      "backend-service-integration",
      "copywriter-email-sequences",
      "copywriter-long-form",
      "copywriter-product-microcopy",
      "copywriter-voice-guide",
      "devops-ci-cd-pipeline",
      "devops-incident-runbook",
      "devops-infrastructure-as-code",
      "devops-observability-setup",
      "doc-writer-doc-site",
      "doc-writer-onboarding-doc",
      "doc-writer-product-guide",
      "doc-writer-readme",
      "frontend-a11y",
      "frontend-bundler-config",
      "frontend-react",
      "frontend-state-management",
      "marketing-ab-copy-variants",
      "marketing-campaign-brief",
      "marketing-launch-plan",
      "marketing-positioning",
      "mobile-android-kotlin",
      "mobile-ios-swift",
      "mobile-performance-tuning",
      "mobile-react-native",
      "qa-flaky-test-hunter",
      "qa-property-based-tests",
      "qa-snapshot-tests",
      "qa-test-strategy",
      "researcher-comparison-table",
      "researcher-deep-dive",
      "researcher-paper-digest",
      "sales-cold-outreach",
      "sales-discovery-framework",
      "sales-follow-up-sequence",
      "sales-proposal-writer",
      "security-auth-flow-review",
      "security-dependency-audit",
      "security-secrets-scan",
      "security-threat-modeling",
      "seo-internal-linking",
      "seo-keyword-research",
      "seo-on-page-optimization",
      "seo-technical-audit",
      "social-media-content-calendar",
      "social-media-engagement-templates",
      "social-media-platform-post",
      "social-media-thread",
      "technical-writer-api-docs",
      "technical-writer-release-notes",
      "technical-writer-tutorial",
      "technical-writer-user-manual"
    ]);
    SHIPPED_DOMAIN_SKILL_COUNT = SHIPPED_DOMAIN_SKILL_IDS.length;
    SHIPPED_COMPATIBILITY_ASSET_COUNT = SHIPPED_TEMPLATE_COUNT + SHIPPED_DOMAIN_SKILL_COUNT;
    COMPATIBILITY_ASSET_ROOTS = Object.freeze({
      shipped_template: "templates/specialists",
      shipped_domain_skill: "skills/specialists"
    });
    COMPATIBILITY_DEPRECATION_STATES = Object.freeze([
      "active",
      "deprecated",
      "removal_cleared"
    ]);
    DEPRECATION_STATE_SET = new Set(COMPATIBILITY_DEPRECATION_STATES);
  }
});

// src/domains/config/policy/independence-predicates.ts
var init_independence_predicates = __esm({
  "src/domains/config/policy/independence-predicates.ts"() {
  }
});

// src/domains/config/policy/independence-record.ts
var init_independence_record = __esm({
  "src/domains/config/policy/independence-record.ts"() {
    init_kernel();
    init_independence_predicates();
    init_state();
  }
});

// src/domains/config/models/model-catalog.ts
var EVIDENCE_STATES, NO_LISTING_GROUNDING, LISTING_AUTHORITY, LEGAL_EVIDENCE_TRANSITIONS;
var init_model_catalog = __esm({
  "src/domains/config/models/model-catalog.ts"() {
    init_catalog_cache();
    init_kernel();
    EVIDENCE_STATES = Object.freeze(["available", "advertised", "unknown", "unavailable"]);
    NO_LISTING_GROUNDING = Object.freeze({
      ceiling: "advertised",
      available_grounding: null
    });
    LISTING_AUTHORITY = Object.freeze({
      // The ONLY row carrying the /v1/models availability contract (matrix §3 [C2]).
      "claude-api": Object.freeze({
        ceiling: "available",
        available_grounding: Object.freeze({ adapter_id: "claude-api-models", source: "contract_api_list" })
      }),
      // Interactive-only picker; honest-unknown row — a picker listing can NEVER ground available.
      "claude-cli-subscription": NO_LISTING_GROUNDING,
      "claude-app": NO_LISTING_GROUNDING,
      "claude-web": NO_LISTING_GROUNDING,
      // Gateways: gateway-NATIVE evidence only, none evidenced today (§6 gateway rule) —
      // a listing caps at static-hint/native advertised; only §4 dispatch evidence upgrades.
      "claude-gateway-bedrock": NO_LISTING_GROUNDING,
      "claude-gateway-vertex": NO_LISTING_GROUNDING,
      "claude-gateway-foundry": NO_LISTING_GROUNDING,
      // Codex auth-list surfaces: entitlement semantics contractually undefined.
      "codex-app-server": NO_LISTING_GROUNDING,
      "codex-cli-chatgpt": NO_LISTING_GROUNDING,
      "codex-cli-api-key": NO_LISTING_GROUNDING,
      "openai-api": NO_LISTING_GROUNDING
    });
    LEGAL_EVIDENCE_TRANSITIONS = sealSet([
      "unknown->advertised",
      "unknown->available",
      "advertised->available",
      "advertised->unavailable",
      "available->unavailable",
      "advertised->unknown",
      "available->unknown",
      "unavailable->unknown"
    ]);
  }
});

// src/domains/config/models/model-resolver.ts
var FALLBACK_FAILURE_TAXONOMY, RESOLUTION_STATUSES;
var init_model_resolver = __esm({
  "src/domains/config/models/model-resolver.ts"() {
    init_state();
    init_kernel();
    init_model_catalog();
    init_model_policy();
    FALLBACK_FAILURE_TAXONOMY = Object.freeze({
      model_overloaded: true,
      model_unavailable: true,
      server_nonretryable: true,
      auth_error: false,
      billing_error: false,
      rate_limited: false,
      request_invalid: false,
      transport_error: false,
      policy_refusal: false
    });
    RESOLUTION_STATUSES = Object.freeze([
      "served",
      "fallback_served",
      "exhausted",
      "user_declined",
      "failed_closed",
      "interrupted"
    ]);
  }
});

// src/domains/config/models/model-inspect.ts
var init_model_inspect = __esm({
  "src/domains/config/models/model-inspect.ts"() {
    init_model_resolver();
    init_independence_predicates();
  }
});

// src/domains/config/models/inspection-persist.ts
var init_inspection_persist = __esm({
  "src/domains/config/models/inspection-persist.ts"() {
    init_kernel();
    init_model_inspect();
    init_state();
  }
});

// src/domains/config/capability/routing-rollout.ts
var ROUTING_FLAG_KEYS, ROUTING_FLAG_DEFAULTS, FLAG_GROUPS;
var init_routing_rollout = __esm({
  "src/domains/config/capability/routing-rollout.ts"() {
    init_kernel();
    init_state();
    ROUTING_FLAG_KEYS = Object.freeze([
      "model_routing.identity_v2",
      "model_routing.binding_enforce",
      "model_routing.discovery",
      "model_routing.inspect",
      "model_routing.shadow",
      "model_routing.enabled",
      "teams.proposal_v2"
    ]);
    ROUTING_FLAG_DEFAULTS = Object.freeze({
      "model_routing.identity_v2": "on",
      "model_routing.binding_enforce": "on",
      "model_routing.discovery": "on",
      "model_routing.inspect": "on",
      "model_routing.shadow": "off",
      "model_routing.enabled": "off",
      "teams.proposal_v2": "on"
    });
    FLAG_GROUPS = Object.freeze({
      model_routing: [
        "identity_v2",
        "binding_enforce",
        "discovery",
        "inspect",
        "shadow",
        "enabled"
      ],
      teams: ["proposal_v2"]
    });
  }
});

// src/domains/config/models/models-command.ts
var MODELS_COMMAND_USAGE;
var init_models_command = __esm({
  "src/domains/config/models/models-command.ts"() {
    init_session_identity();
    init_security();
    init_catalog_cache();
    init_model_inspect();
    init_session_identity();
    init_routing_rollout();
    init_state();
    init_state();
    MODELS_COMMAND_USAGE = [
      "usage: guild models inspect [--cwd <repo-root>] [--run-id <id>] [--json]",
      "",
      "  inspect   READ-ONLY view of this run's model routing: identity trust, target",
      "            evidence, catalog age, policy path, selection, fallbacks, actual",
      "            model, independence and degradation - with honest unknowns.",
      "",
      `  --cwd     repo root that owns ${GUILD_DIR_NAME}/ (default: process cwd)`,
      "  --run-id  inspect this run (default: the intake candidate run, labeled)",
      "  --json    emit the same view model as JSON instead of text"
    ].join("\n");
  }
});

// src/domains/config/models/inspection-record.ts
var init_inspection_record = __esm({
  "src/domains/config/models/inspection-record.ts"() {
    init_model_inspect();
    init_inspection_persist();
    init_models_command();
  }
});

// src/domains/config/policy/policy-migration.ts
var LEGACY_FILLABLE_PURPOSES;
var init_policy_migration = __esm({
  "src/domains/config/policy/policy-migration.ts"() {
    init_model_policy();
    init_state();
    LEGACY_FILLABLE_PURPOSES = Object.freeze(["general", "implementation"]);
  }
});

// src/domains/config/policy/purpose-provenance.ts
var AUTHORITATIVE_PURPOSE_SOURCES;
var init_purpose_provenance = __esm({
  "src/domains/config/policy/purpose-provenance.ts"() {
    init_model_policy();
    AUTHORITATIVE_PURPOSE_SOURCES = Object.freeze([
      "skill_metadata",
      "registry_metadata",
      "lane_lock",
      "broker_gate"
    ]);
  }
});

// src/domains/config/models/tier-defaults.ts
var init_tier_defaults = __esm({
  "src/domains/config/models/tier-defaults.ts"() {
    init_host_registry_schema();
    init_host_id_namespace();
  }
});

// src/domains/config/settings/rank.ts
var init_rank = __esm({
  "src/domains/config/settings/rank.ts"() {
    init_host_id_namespace();
    init_tier_defaults();
  }
});

// src/domains/config/models/role-model-schema.ts
var ROLES, ROLE_STRENGTHS, ROLE_SET, STRENGTH_SET, HOST_ID_SET3;
var init_role_model_schema = __esm({
  "src/domains/config/models/role-model-schema.ts"() {
    init_host_registry_schema();
    ROLES = Object.freeze(["host", "advisory", "adversarial"]);
    ROLE_STRENGTHS = Object.freeze(["strong", "weak"]);
    ROLE_SET = new Set(ROLES);
    STRENGTH_SET = new Set(ROLE_STRENGTHS);
    HOST_ID_SET3 = new Set(HOST_IDS);
  }
});

// src/domains/config/models/role-resolver.ts
var ADVISORY_SUBSTRATES;
var init_role_resolver = __esm({
  "src/domains/config/models/role-resolver.ts"() {
    init_host_registry_schema();
    init_role_model_schema();
    ADVISORY_SUBSTRATES = Object.freeze([
      "claude-code-cli",
      "codex-cli",
      "pi-cli",
      "antigravity-cli",
      "agents-file",
      "claude-code-app",
      "claude-code-web",
      "codex-app",
      "claude-ai-connector",
      // Legacy substrate labels accepted for older records.
      "claude",
      "codex",
      ".agents",
      "pi",
      "antigravity"
    ]);
  }
});

// src/domains/config/policy/tiebreak.ts
var init_tiebreak = __esm({
  "src/domains/config/policy/tiebreak.ts"() {
    init_rank();
  }
});

// src/domains/config/settings/router.ts
var init_router = __esm({
  "src/domains/config/settings/router.ts"() {
    init_tier_model();
    init_rank();
    init_tiebreak();
  }
});

// src/domains/config/prompting/compose-prompt.ts
var MODEL_FAMILIES, HOST_FAMILY_TOKENS_PROMPT, HOST_FAMILY_RE, YOU_ARE_HOST_RE, USING_GUILD_BASE_RELS;
var init_compose_prompt = __esm({
  "src/domains/config/prompting/compose-prompt.ts"() {
    MODEL_FAMILIES = Object.freeze(["anthropic", "openai", "google"]);
    HOST_FAMILY_TOKENS_PROMPT = Object.freeze([
      "claude",
      "codex",
      "cursor",
      "gemini",
      "copilot",
      "windsurf",
      "aider",
      "antigravity",
      "cline",
      "zed"
    ]);
    HOST_FAMILY_RE = new RegExp(`\\b(${HOST_FAMILY_TOKENS_PROMPT.join("|")})\\b`, "i");
    YOU_ARE_HOST_RE = new RegExp(
      `\\byou(?:'re| are)\\s+(?:an?\\s+)?(${HOST_FAMILY_TOKENS_PROMPT.join("|")})\\b`,
      "i"
    );
    USING_GUILD_BASE_RELS = Object.freeze([
      "skills/meta/using-guild/SKILL.md",
      "skills/meta/using-guild/SKILL.src.md",
      // AGENTS.md-layout packages (Antigravity, Pi, ...) ship the skill tree here.
      ".agents/skills/guild/meta/using-guild/SKILL.md",
      ".agents/skills/guild/meta/using-guild/SKILL.src.md"
    ]);
  }
});

// src/domains/config/prompting/team-prompt.ts
var init_team_prompt = __esm({
  "src/domains/config/prompting/team-prompt.ts"() {
    init_host_id_namespace();
    init_state();
  }
});

// src/domains/config/host-open-preflight.ts
var CLI_NATIVE_HOSTS;
var init_host_open_preflight = __esm({
  "src/domains/config/host-open-preflight.ts"() {
    init_kernel();
    init_state();
    init_state();
    init_state();
    init_state();
    CLI_NATIVE_HOSTS = sealSet([
      "claude-code-cli",
      "codex-cli",
      "pi-cli",
      "antigravity-cli",
      "agents-file",
      // verified-multi-host new-CLI hosts
      "cursor",
      "github-copilot",
      "opencode",
      "rovo-dev",
      // verified-multi-host new-IDE hosts (file surface, agents-file bound)
      "kiro",
      "qoder",
      "trae",
      // 3.4.0 documented hosts (AGENTS.md package)
      "gemini-cli",
      "devin-desktop",
      "factory-droid",
      "qwen-code",
      "cline",
      "amp",
      "goose",
      "aider"
    ], "CLI_NATIVE_HOSTS");
  }
});

// src/domains/config/tool-host-gate.ts
var init_tool_host_gate = __esm({
  "src/domains/config/tool-host-gate.ts"() {
    init_host_registry();
    init_host_id_namespace();
    init_session_identity();
    init_state();
  }
});

// src/domains/config/policy/lifetime-policy.ts
var DEFAULT_LIFETIME_POLICY;
var init_lifetime_policy = __esm({
  "src/domains/config/policy/lifetime-policy.ts"() {
    init_state();
    init_config_defaults();
    DEFAULT_LIFETIME_POLICY = Object.freeze({ ...DEFAULTS.lifetime });
  }
});

// src/domains/config/policy/embeddings-policy.ts
var DEFAULT_EMBEDDINGS_POLICY;
var init_embeddings_policy = __esm({
  "src/domains/config/policy/embeddings-policy.ts"() {
    init_state();
    init_config_defaults();
    DEFAULT_EMBEDDINGS_POLICY = Object.freeze({
      ...DEFAULTS.embeddings,
      consented_destinations: Object.freeze([...DEFAULTS.embeddings.consented_destinations])
    });
  }
});

// src/domains/config/policy/knowledge-policy.ts
var DEFAULT_KNOWLEDGE_POLICY;
var init_knowledge_policy = __esm({
  "src/domains/config/policy/knowledge-policy.ts"() {
    init_state();
    init_config_defaults();
    DEFAULT_KNOWLEDGE_POLICY = Object.freeze({ ...DEFAULTS.knowledge });
  }
});

// src/domains/config/policy/runtime-policy.ts
var DEFAULT_RUNTIME_POLICY;
var init_runtime_policy = __esm({
  "src/domains/config/policy/runtime-policy.ts"() {
    init_config_defaults();
    DEFAULT_RUNTIME_POLICY = Object.freeze({ ...DEFAULTS.runtime });
  }
});

// src/domains/config/policy/remote-store-policy.ts
var DEFAULT_REMOTE_STORE_POLICY;
var init_remote_store_policy = __esm({
  "src/domains/config/policy/remote-store-policy.ts"() {
    init_state();
    init_config_defaults();
    DEFAULT_REMOTE_STORE_POLICY = Object.freeze({
      ...DEFAULTS.remote_store,
      consented_destinations: Object.freeze([...DEFAULTS.remote_store.consented_destinations])
    });
  }
});

// src/domains/config/policy/launch-mode.ts
var AUTONOMY_ORDER;
var init_launch_mode = __esm({
  "src/domains/config/policy/launch-mode.ts"() {
    AUTONOMY_ORDER = Object.freeze([
      "read_only",
      "ask",
      "accept_edits",
      "auto",
      "bypass_all"
    ]);
  }
});

// src/domains/config/policy/permission-policy.ts
var RUNTIME_DEFAULT_CONFIG;
var init_permission_policy = __esm({
  "src/domains/config/policy/permission-policy.ts"() {
    init_settings_reader();
    init_security();
    init_launch_mode();
    init_host_registry();
    RUNTIME_DEFAULT_CONFIG = Object.freeze({
      auto_approve: Object.freeze([]),
      bypass_permissions_policy: "audit"
    });
  }
});

// src/domains/config/capability/project-definition-ref.ts
var DEFINITION_KINDS, DEFINITION_KIND_SET, DEFINITION_LAYERS, DEFINITION_LAYER_SET, REF_VERIFICATION_FAILURES;
var init_project_definition_ref = __esm({
  "src/domains/config/capability/project-definition-ref.ts"() {
    init_state();
    DEFINITION_KINDS = Object.freeze(["agent", "skill"]);
    DEFINITION_KIND_SET = new Set(DEFINITION_KINDS);
    DEFINITION_LAYERS = Object.freeze([
      "plugin-shipped",
      "dot-claude-agents",
      "project-guild",
      "umbrella-guild"
    ]);
    DEFINITION_LAYER_SET = new Set(DEFINITION_LAYERS);
    REF_VERIFICATION_FAILURES = Object.freeze([
      /** The ref itself is malformed → transport `invalid_request`. */
      "invalid_ref",
      /** Bytes were supplied but their hash does not match → transport `invalid_request`. */
      "hash_mismatch",
      /** The definition could not be read at `relative_path` → transport `capability_absent`. */
      "bytes_absent"
    ]);
  }
});

// src/domains/config/capability/adoption-manifest.ts
var ADOPTION_REASONS, ADOPTION_REASON_SET, LEGACY_HOMES, LEGACY_HOME_SET, ADOPTION_RESOLUTIONS;
var init_adoption_manifest = __esm({
  "src/domains/config/capability/adoption-manifest.ts"() {
    init_project_definition_ref();
    ADOPTION_REASONS = Object.freeze([
      "migrated",
      "collapsed",
      "rehomed",
      "renamed",
      "removed",
      "rolled_back"
    ]);
    ADOPTION_REASON_SET = new Set(ADOPTION_REASONS);
    LEGACY_HOMES = DEFINITION_LAYERS;
    LEGACY_HOME_SET = new Set(LEGACY_HOMES);
    ADOPTION_RESOLUTIONS = Object.freeze([
      "resolved",
      /** Deliberately removed with no successor — DISTINCT from `not_found`. */
      "removed",
      /** No record of this identity. NEVER a fallback to current content. */
      "not_found",
      /** A fork, a cycle, or a malformed manifest. Never a guess. */
      "ambiguous"
    ]);
  }
});

// src/domains/config/capability/project-capability-profile.ts
var RESOLVER_MODES, RESOLVER_MODE_SET2, CONFIDENCE_GRADES, CONFIDENCE_SET, CANDIDATE_ACTIONS, CANDIDATE_ACTION_SET, CANDIDATE_KINDS, CANDIDATE_KIND_SET, EVIDENCE_SOURCES, EVIDENCE_SOURCE_SET, MUTATION_WINDOWS, MUTATION_WINDOW_SET, HISTORICAL_EVIDENCE_SOURCES, HISTORICAL_SOURCE_SET, MAX_PROFILE_BYTES;
var init_project_capability_profile = __esm({
  "src/domains/config/capability/project-capability-profile.ts"() {
    init_config2();
    RESOLVER_MODES = Object.freeze(["legacy", "observe", "shadow", "project-local", "strict"]);
    RESOLVER_MODE_SET2 = new Set(RESOLVER_MODES);
    CONFIDENCE_GRADES = Object.freeze(["high", "medium", "low"]);
    CONFIDENCE_SET = new Set(CONFIDENCE_GRADES);
    CANDIDATE_ACTIONS = Object.freeze(["propose", "observe", "defer"]);
    CANDIDATE_ACTION_SET = new Set(CANDIDATE_ACTIONS);
    CANDIDATE_KINDS = Object.freeze(["agent", "skill"]);
    CANDIDATE_KIND_SET = new Set(CANDIDATE_KINDS);
    EVIDENCE_SOURCES = Object.freeze([
      "codebase_map",
      "knowledge_graph",
      "run",
      "reflection",
      "roster"
    ]);
    EVIDENCE_SOURCE_SET = new Set(EVIDENCE_SOURCES);
    MUTATION_WINDOWS = Object.freeze(["run", "emission"]);
    MUTATION_WINDOW_SET = new Set(MUTATION_WINDOWS);
    HISTORICAL_EVIDENCE_SOURCES = Object.freeze(["run", "reflection"]);
    HISTORICAL_SOURCE_SET = new Set(HISTORICAL_EVIDENCE_SOURCES);
    MAX_PROFILE_BYTES = 256 * 1024;
  }
});

// src/domains/config/capability/candidate-surface.ts
var path39, RUNS_DIR, PROFILE_LEAF, PROFILE_MAX_BYTES, EMPTY_REASONS, EMPTY_TEXT;
var init_candidate_surface = __esm({
  "src/domains/config/capability/candidate-surface.ts"() {
    init_state();
    path39 = __toESM(require("path"));
    init_project_capability_profile();
    RUNS_DIR = `${GUILD_DIR_NAME}/runs`;
    PROFILE_LEAF = path39.join("capability", "profile.json");
    PROFILE_MAX_BYTES = 256 * 1024;
    EMPTY_REASONS = Object.freeze([
      "no_runs_directory",
      "no_profile_found",
      "profile_invalid",
      "profile_too_large",
      "invalid_options",
      "profile_has_no_candidates",
      "all_candidates_satisfied"
    ]);
    EMPTY_TEXT = Object.freeze({
      no_runs_directory: "no runs yet \u2014 capability profiling has not run",
      no_profile_found: "no capability profile emitted yet (run /guild:learn)",
      profile_invalid: "the newest capability profile FAILED validation \u2014 treat it as absent",
      profile_too_large: "the newest capability profile exceeds the size bound \u2014 not read",
      invalid_options: "the surfacing options were malformed \u2014 nothing was read",
      profile_has_no_candidates: "profiled, no candidates proposed",
      all_candidates_satisfied: "all proposed candidates already exist in the roster"
    });
  }
});

// src/domains/config/capability/context-manager-contract.ts
var CONTEXT_MANAGER_TOOLS, CONTEXT_MANAGER_WITHHELD_TOOLS, CONTEXT_MANAGER_CAPABILITY_SCOPE, CAPABILITY_SCOPE_SET, CONTEXT_MANAGER_FORBIDDEN_OPERATIONS, FORBIDDEN_OPERATION_SET, CONTEXT_MANAGER_WRITE_ROOTS, CONTEXT_MANAGER_FORBIDDEN_WRITE_ROOTS, CONTEXT_MANAGER_READ_ROOTS, CONTEXT_MANAGER_DENY_REASONS;
var init_context_manager_contract = __esm({
  "src/domains/config/capability/context-manager-contract.ts"() {
    init_state();
    CONTEXT_MANAGER_TOOLS = Object.freeze([
      "Read",
      "Grep",
      "Glob",
      "Write",
      "Edit"
    ]);
    CONTEXT_MANAGER_WITHHELD_TOOLS = Object.freeze([
      "Bash",
      // a shell is a universal write primitive — it would void the path allowlist
      "Task",
      // spawning lanes is orchestration; this role assembles, it does not dispatch
      "WebFetch",
      // context comes from the project, not the internet
      "WebSearch"
    ]);
    CONTEXT_MANAGER_CAPABILITY_SCOPE = Object.freeze([
      "assemble_context_bundle",
      "summarize_for_bundle",
      "resolve_recall_query",
      "record_context_receipt",
      "emit_capability_profile"
    ]);
    CAPABILITY_SCOPE_SET = new Set(
      CONTEXT_MANAGER_CAPABILITY_SCOPE
    );
    CONTEXT_MANAGER_FORBIDDEN_OPERATIONS = Object.freeze([
      "write_agent_definition",
      "write_skill_definition",
      "promote_knowledge",
      "register_capability",
      "approve_candidate",
      "decide_project_question",
      "advance_resolver_mode"
    ]);
    FORBIDDEN_OPERATION_SET = new Set(
      CONTEXT_MANAGER_FORBIDDEN_OPERATIONS
    );
    CONTEXT_MANAGER_WRITE_ROOTS = Object.freeze([
      GUILD_DIR_NAME + "/context",
      GUILD_DIR_NAME + "/artifacts",
      GUILD_DIR_NAME + "/runs"
    ]);
    CONTEXT_MANAGER_FORBIDDEN_WRITE_ROOTS = Object.freeze([
      GUILD_DIR_NAME + "/agents",
      // may NOT write agent definitions
      GUILD_DIR_NAME + "/skills",
      // may NOT write skill definitions
      GUILD_DIR_NAME + "/wiki",
      // may NOT promote knowledge
      GUILD_DIR_NAME + "/knowledge",
      GUILD_DIR_NAME + "/memory",
      GUILD_DIR_NAME + "/teams",
      GUILD_DIR_NAME + "/initiatives",
      GUILD_DIR_NAME + "/settings.json",
      GUILD_DIR_NAME + "/guild.yaml",
      GUILD_DIR_NAME + "/workspace.json"
    ]);
    CONTEXT_MANAGER_READ_ROOTS = Object.freeze([
      GUILD_DIR_NAME,
      "docs",
      "src",
      "scripts"
    ]);
    CONTEXT_MANAGER_DENY_REASONS = Object.freeze([
      "malformed_path",
      "forbidden_root",
      "outside_write_roots"
    ]);
  }
});

// src/domains/config/capability/federation-definition-manifest-ref.ts
var init_federation_definition_manifest_ref = __esm({
  "src/domains/config/capability/federation-definition-manifest-ref.ts"() {
    init_state();
  }
});

// src/domains/config/capability/profile-emit.ts
var import_crypto, HASHED_TREES, HASHED_REGISTRIES, EMPTY_TREE_HASH, FEEDSTOCK_INPUTS, EMIT_REFUSAL_CODES, MAX_PRIOR_PROFILE_BYTES, PROFILE_EMITTING_MODES, EMITTING_MODE_SET;
var init_profile_emit = __esm({
  "src/domains/config/capability/profile-emit.ts"() {
    init_state();
    import_crypto = require("crypto");
    init_project_capability_profile();
    init_kernel();
    init_candidate_surface();
    init_context_manager_contract();
    HASHED_TREES = Object.freeze([
      GUILD_DIR_NAME + "/agents",
      GUILD_DIR_NAME + "/skills"
    ]);
    HASHED_REGISTRIES = Object.freeze([
      GUILD_DIR_NAME + "/agents/registry.yaml",
      GUILD_DIR_NAME + "/skills/registry.yaml"
    ]);
    EMPTY_TREE_HASH = (0, import_crypto.createHash)("sha256").update("").digest("hex");
    FEEDSTOCK_INPUTS = Object.freeze([
      Object.freeze({ name: "codebase_map", rel: GUILD_DIR_NAME + "/indexes/codebase-map.json" }),
      Object.freeze({ name: "knowledge_graph", rel: GUILD_DIR_NAME + "/indexes/knowledge-graph.json" }),
      Object.freeze({ name: "roster", rel: GUILD_DIR_NAME + "/agents/registry.yaml" })
    ]);
    EMIT_REFUSAL_CODES = Object.freeze([
      "resolver_mode_disabled",
      "invalid_run_id",
      "invalid_project_id",
      "invalid_generated_at",
      "invalid_options",
      "invalid_baseline",
      "hash_incomplete",
      "escapes_project_root",
      "mutation_detected",
      "profile_invalid",
      "write_forbidden",
      "write_failed",
      "post_write_mutation"
    ]);
    MAX_PRIOR_PROFILE_BYTES = 256 * 1024;
    PROFILE_EMITTING_MODES = Object.freeze([
      "observe",
      "shadow",
      "project-local",
      "strict"
    ]);
    EMITTING_MODE_SET = new Set(PROFILE_EMITTING_MODES);
  }
});

// src/domains/config/capability/strangler-control.ts
var FEATURE_GATE_RELPATH;
var init_strangler_control = __esm({
  "src/domains/config/capability/strangler-control.ts"() {
    init_state();
    init_kernel();
    init_resolver_mode();
    FEATURE_GATE_RELPATH = `${GUILD_DIR_NAME}/artifacts/capability/feature-gates.json`;
  }
});

// src/domains/config/capability/write-back-scored-tier.ts
var init_write_back_scored_tier = __esm({
  "src/domains/config/capability/write-back-scored-tier.ts"() {
  }
});

// src/domains/config/settings/config-cli.ts
var DEFAULTS2, HELP, DISPATCH_HOST_IDS2, VALID_TIER_HOST_KEYS2, KNOWN_HOST_IDS3;
var init_config_cli = __esm({
  "src/domains/config/settings/config-cli.ts"() {
    init_host_registry_schema();
    init_host_id_namespace();
    init_host_profiles_validate();
    init_security();
    init_config_defaults();
    init_tier_model();
    init_model_policy();
    init_state();
    DEFAULTS2 = DEFAULTS;
    HELP = {
      rigor: "quick | standard | deep \u2014 profile knob; expands loops/caps/review depth",
      auto_approve: "[] | [spec,plan,build,qa] | [all] \u2014 opt-in autonomy; destructive/network/spend STILL ask. qa (G-14/SC-9): auto-proceed ONLY on a computed ReleaseGate PASS \u2014 a BLOCK-override and the always-ask hard set still prompt. No ops token (rails stay interactive by design).",
      review: "local | cross | off \u2014 cross engages the Claude<->Codex adversarial review broker",
      host: "canonical host id | legacy alias | auto \u2014 co-equal host adapter selection",
      roles: "per-run role pins {host,advisory,adversarial}; null = resolve via the role model (capability-matrix), or pin a canonical registry host_id. Legacy aliases normalize to canonical ids. Top-level `host` stays the dispatch-host selector; the v2 registry ids also key roles.*/host_profiles.*.",
      host_profiles: "per-host config-render overrides keyed by host_id; {} = none (defaults render from the host-registry capability rows). CLOSED entry shape: { models?: {cheap?,mid?,powerful?}, enabled?: bool }.",
      initiative_default: "null | <initiative-id> \u2014 attach runs to a durable initiative",
      index: "auto | off \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored",
      record_status_runs: "bool (default true) \u2014 OQ6 (SC-B): /guild:status records a lightweight run (run.yaml + provenance.json, runs/-only; never wiki/decisions/indexes). false = revert to historical pure-read (no run written). Default-safe-when-absent.",
      codex_skip_enforcement: '"warn" | "block" (default "warn") \u2014 FU-E codex-skip enforcement: warn surfaces the block sentinel (.guild/codex-skip-streak.json) at G-gates without stopping dispatch; block hard-refuses dispatch at the gate until the streak is cleared. Referenced by guild:codex-review and guild:review-broker.',
      agent_mode: "team | agent | subagent | auto (default) \u2014 execution backend (D5 dispatch ladder). auto: $TMUX\u2192team(in-session); tmux-installed\u2192team(new-session); independent-agents-supported\u2192agent; else\u2192subagent.",
      "workspace.mode": "auto (default) | on | off \u2014 workspace federation mode (guild.workspace.v1). auto: detect by immediate-child rule (.git/.guild). on: force workspace. off: force regular. Depth is hard-fixed at 1 \u2014 no max_depth knob. Overridden by --mode flag on workspace/detect.ts.",
      loops: "null | none|spec|plan|implementation|all|<csv> \u2014 power-user; null = derive from rigor",
      loop_cap: "int 1-256 \u2014 max rounds per adversarial loop",
      codex_cap: "int 1-10 \u2014 max rounds per Codex review gate",
      model_policy: "null | guild.model_policy.v2 object \u2014 durable operator model-routing preferences (purpose routes over selectors, never inventory). null = not configured (legacy tier maps drive generic preferences for the migration window); an object must pass the closed-key \xA75 validator or the whole policy is rejected at load.",
      "defaults.auto_learn": "bool (default false) \u2014 when true, /guild init runs the full learn-* pipeline at bootstrap (D3). Precedence: --learn CLI flag > settings.json > built-in(false).",
      "defaults.adversarial": "on | off \u2014 (off REJECTED for Guild self-build)",
      "defaults.team.size": "null (default) | <positive int> \u2014 LEGACY migration-window scheduling input (team-contracts \xA76): read as a concurrency hint clamped by verified backend capacity; NEVER a logical team-size cap (the logical team is uncapped, guild.team_proposal.v2); fails validation after the two-release window",
      "defaults.team.always_include": "[] | subset of the specialist roles",
      "defaults.review_workflow": "standard | cross | minimal \u2014 default review depth",
      "defaults.skill_policy": "standard | conservative \u2014 default skill-usage",
      "defaults.gates.auto_approve": "[] | [spec,plan,build,qa,all] \u2014 default approval-gate posture. qa auto-proceeds ONLY on a computed ReleaseGate PASS (BLOCK-override still prompts); never ops",
      "defaults.wiki.share_mode": "team | private \u2014 wiki share mode (moved here from legacy project.yaml)",
      "defaults.wiki.autopromote": "true | false (default true) \u2014 harvest auto-promotes decisions on this cwd; false = candidates-only (KTD35)",
      "defaults.quality.budget.per_class_minutes": "int > 0 \u2014 per-check-class wall-clock cap",
      "defaults.quality.budget.total_minutes": "int > 0 \u2014 whole-phase wall-clock cap",
      "defaults.reporting": "standard | quiet | verbose \u2014 default task/progress reporting",
      // ── models: block (cost-aware-tiering-and-lean-context ADR §10)
      "models.enabled": "bool (default true) \u2014 master toggle for cost-tiering. false = all lanes run at mid (current v2 behavior).",
      "models.tiers": '{cheap|mid|powerful: {<canonical-host-id>: value}} \u2014 host-agnostic tier\u2192model map. Each host value is string | {model, effort?, reasoning?, thinking?, verbosity?} | null. Object form pins a model PLUS host-defined effort/reasoning/thinking/verbosity axes, e.g. powerful: {"claude-code-cli": {model: "opus", effort: "high", reasoning: "xhigh"}}. Closed sub-keys: only model/effort/reasoning/thinking/verbosity are accepted inside the object form. null host slot = no model for that tier on that host (fall through to host mapping). Defaults: cheap=haiku, mid=sonnet, powerful=opus (plain strings). Legacy host aliases normalize to canonical ids; non-Claude host slots default to null until configured. Consumers unpack the union ONLY via resolveTierModel() (read-guild-config.ts).',
      "models.scoreWeights": "object (signal\u2192int) \u2014 auto-score rubric weights (ADR \xA72). Signals: workType, blastRadius, dependsOn, security, priorEscalation. Ship fixed; tunable per-repo.",
      "models.thresholds": "{mid:int, powerful:int} \u2014 score-band cutoffs (ADR \xA72). Default {mid:1, powerful:3}. score<mid\u2192cheap; mid\u2264score<powerful\u2192mid; score\u2265powerful\u2192powerful.",
      "models.advisorRounds": "int > 0 (default 2) \u2014 max advisor consults per lane before recording inconclusive (ADR \xA73).",
      "models.escalationMarkers": `string[] \u2014 uncertainty phrases that trigger advisor escalation (ADR \xA73). Defaults: ["I'm not sure", "unclear", "cannot determine", ...].`,
      "models.recallBeforeRead": "bool (default true) \u2014 enforce recall-before-read: query wiki before opening a file (ADR \xA74).",
      "models.recallScoreThreshold": "float 0\u20131 (default 0.4) \u2014 min BM25 recall score to skip a full file read (ADR \xA74).",
      "models.structuredOutputRequired": "bool (default true) \u2014 reject non-guild.handoff.v2 agent returns (ADR \xA75).",
      "models.cacheTTL.coordinator": '"1h" | "5m" | "off" (default "1h") \u2014 coordinator prompt-cache TTL hint (ADR \xA79).',
      "models.cacheTTL.leaf": '"1h" | "5m" | "off" (default "5m") \u2014 leaf-agent prompt-cache TTL hint (ADR \xA79).',
      "models.importanceGate": "int 1\u20135 (default 3) \u2014 min wiki importance level for routine recall (ADR \xA76).",
      "models.compositeRecall": "bool (default true) \u2014 composite recall scoring (docs/v2/knowledge-memory.html \xA7Recall scoring). true = wiki recall ranks by relevance \xD7 recency \xD7 importance and filters pages scoring below models.importanceGate. false = BM25-only ranking.",
      "models.importanceAtIngest": "bool (default true) \u2014 write-time importance-at-ingest scorer (docs/v2/knowledge-memory.html \xA7Importance-at-ingest). true = the ingest/learn path stamps each wiki page with a 1\u20135 recall_importance: score so recall reads a stable stored weight. false = recall derives the weight from the page category at query time.",
      "models.ingestSimilarityGate": "float 0\u20131 (default 0.80) \u2014 BM25 top-1 similarity threshold for the wiki ingest anomaly gate (D-INGEST-GATE). If a candidate page scores \u2265 this against existing pages, guild:wiki-ingest pauses: supersede / skip / proceed \u2014 never silently overwrites.",
      "models.shortOutputThreshold": "object (default {}) \u2014 O-3 short-output advisor trigger buckets (D-OBS-3). Shape: { [task_type]: { [tier]: number } } where numbers are output-token floors. Empty map \u21D2 O-3 trigger is silent for all (task_type, tier) buckets. Values are proposed by benchmark/src/calibrate-o3-cli.ts after \u226530 samples per bucket; operator reviews and lands them here \u2014 nothing auto-writes this key.",
      // ── security: block (v2-security-and-untrusted-content ADR — D-BYPASS)
      "security.bypass_permissions_policy": '"deny" | "audit" | "allow" (default "audit") \u2014 bypassPermissions governance during Guild-managed runs (D-BYPASS). deny: hard-block + security event (forced under auto_approve / autonomous_after_plan_approval). audit: surfaces always-ask channel + security event (default for interactive mode). allow: opt-in for interactive mode only. Guild cannot govern bypass outside its own run lifecycle.',
      // ── secrets_policy: block (v2-security-and-untrusted-content ADR — D-SECRETS)
      "secrets_policy.env_allowlist": "string[] (default []) \u2014 env var names explicitly permitted in agent-context injection. All others are redacted before context assembly.",
      "secrets_policy.redaction_patterns": `string[] (default []) \u2014 regex patterns applied as the first stage of the 3-stage secrets scrubber (prefix regexes \u2192 Shannon-entropy \u2192 file-path context). Run over all ${GUILD_DIR_NAME}/ artifact writes.`,
      "secrets_policy.fail_mode_durable": '"closed" | "open" (default "closed") \u2014 on scrub failure for durable shared-git artifacts (handoff, provenance, wiki, review): closed = block the write + surface always-ask; open = warn + proceed.',
      "secrets_policy.fail_mode_telemetry": '"open" | "closed" (default "open") \u2014 on scrub failure for local gitignored telemetry writes (runs/<id>/logs/*.jsonl): open = warn + security event + proceed; closed = block.',
      // ── mcp: block (v2-security-and-untrusted-content ADR — D-MCP)
      "mcp.tool_description_hashes": "object (default {}) \u2014 map of MCP tool-name \u2192 SHA-256 hash of the tool description string (description only; see src/domains/security/mcp/mcp-hash-pin.ts hashDescription), pinned at /guild:config init time (D-MCP PI-6). PreToolUse compares the live hash per call. Drift triggers a warn+gate-on-approval. Re-pin via /guild:config update-mcp-hashes.",
      // ── defaults.index: block — retired in 3.4.0; the keys stay accepted so old settings validate.
      "defaults.index.enabled": "bool \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored.",
      "defaults.index.kg_node_threshold": "int \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored.",
      "defaults.index.kg_size_threshold_mb": "number \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored.",
      "defaults.index.links_edge_threshold": "int \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored.",
      "defaults.index.runs_threshold": "int \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored.",
      "defaults.index.wiki_file_threshold": "int \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored.",
      // ── defaults.cross_host: block (v2-cross-host-orchestration ADR — CR-1/CH-1)
      "defaults.cross_host.enabled": "bool (default false) \u2014 THE local-vs-remote switch. false (default) \u21D2 EVERYTHING RUNS LOCALLY (single-host, byte-identical to today; no SSH, ever). true \u21D2 a specialist may run on a remote host, but ONLY when ALL of: (1) this is true, (2) the specialist is routed to a remote host (team.yaml `host:` / capability routing), (3) that host has an endpoint in defaults.cross_host.hosts, and (4) the pre-dispatch capability probe confirms the host has the brand CLI + tmux (missing \u21D2 fail-fast, nothing spawned). Otherwise the lane stays local (or falls back to Claude per fallback_to_claude). Env override: GUILD_CROSS_HOST_ENABLED=1 (env wins). SECURITY: enables SSH dispatch \u2014 ssh keys/agent only, no passwords.",
      "defaults.cross_host.hosts": "object { <host_id>: { address: string, port?: number, user?: string } } \u2014 SSH endpoint config keyed by guild.host_capability.v1 host_id. SECURITY: address/port/user ONLY \u2014 NO secrets, NO passwords. Auth via ssh keys/agent. Non-standard ports: prefer ~/.ssh/config Host entries over the port field.",
      // ── R-009: statusline
      statusline: "bool (default false) \u2014 enable the Guild status-line pane (R-009). When true, the skill orchestrator sets GUILD_STATUSLINE=1 in the session env before invoking the launcher; statusline-guild.sh reads the flag to enable the tmux status pane. CLI flag: --statusline. Config: config set statusline true --scope project",
      // ── R-019: mcp transport availability
      "mcp.stdio_available": "bool (default true) \u2014 MCP stdio transport available (R-019, FDC-13). true for Claude Code CLI/Desktop; consumed by src/domains/security/policy/config.ts McpAvailability.",
      "mcp.http_available": "bool (default false) \u2014 MCP HTTP transport available (R-019, FDC-13). true for Claude Code Web and some enterprise setups.",
      "mcp.bridge_package": "string|null (default null) \u2014 MCP bridge package name for restricted-transport envs (R-019, FDC-13). null = no bridge. Used by pi-adapter and antigravity connectors.",
      // ── R-008: adversarial_review_provider
      adversarial_review_provider: '"auto" | <provider-id> (default "auto") \u2014 pin the cross-review provider (R-008, v2-cross-host-orchestration ADR). Only honored when review=cross. "auto" \u21D2 provider-detect.ts selects the best available provider. Explicit IDs: "codex-plugin", "codex-cli". Set via: config set adversarial_review_provider codex-plugin',
      // ── R-015: defaults.cross_host.fallback_to_claude
      "defaults.cross_host.fallback_to_claude": "bool (default true) \u2014 CR-3 level-4 Claude-only fallback (v2-cross-host-orchestration ADR CR-3). When true, the host-router falls back to the Claude host if no non-Claude host can satisfy a lane. Consumed by host-router.ts RouteOptions.fallbackToClaude.",
      // ── R-016: defaults.retry.* + defaults.resume.*
      "defaults.retry.max_attempts": "int \u2265 1 (default 1) \u2014 max retry attempts per lane on transient failure (v2-runtime-and-execution-model.md \xA7retry). 1 = no retry.",
      "defaults.retry.backoff": '"immediate" | "linear" | "exponential" (default "exponential") \u2014 backoff strategy between retries.',
      "defaults.resume.enabled": "bool (default true) \u2014 enable lane resume from checkpoint on failure (v2-runtime-and-execution-model.md \xA7resume).",
      // ── R-017: defaults.heartbeat_timeout_ms
      "defaults.heartbeat_timeout_ms": "int > 0 (default 600000 ms = 10 min) \u2014 staleness threshold for the heartbeat sentinel. src/domains/lifecycle/runs/record/heartbeat.ts:153 reads this via tolerant reader (fallback = DEFAULT_HEARTBEAT_TIMEOUT_MS). Adding to the closed-key set lets config validate accept it and config set write it.",
      // ── R-018: defaults.capability_manifest_ttl_s
      "defaults.capability_manifest_ttl_s": "number > 0 (default 3600 s = 1 hour) \u2014 host capability manifest freshness TTL (v2-cross-host-orchestration ADR CR-5). Consumed by host-router.ts RouteOptions.manifestTtlS.",
      // ── plugin-update-lifecycle AC-6: defaults.update
      "defaults.update": '{ mode: "auto"|"notify"|"off" (default "notify"), cadence_hours: number > 0 (default 24) } \u2014 channel-aware update-check behavior. Consumed by hooks/update-check.ts (SessionStart signal + background cache refresh) and guild-run update. Dev/symlink installs are always excluded.',
      // ── R-020: defaults.allowed_tools
      "defaults.allowed_tools": "string[] (default []) \u2014 explicit allowed-tools list (guild-boundary-config-and-tracking.md Decision F). Replaces, not extends, the shared tool allow-list. [] \u21D2 no restriction.",
      // ── rf-wi-01 (G1): host_mode + defaults.lean_lead.* + defaults.lifecycle_gate.*
      host_mode: `read_only|ask|accept_edits|auto|bypass_all|null (default null) \u2014 the sanctioned, schema-registered P1-L10 host-autonomy override (permission-policy-schema.ts HOST_MODES). null = no override (host default "ask" applies, lifted to bypass_all for unattended local tmux team panes per issue #54's resolveTeamPaneHostMode). NEVER lifts a Guild lifecycle gate (host_mode \u22A5 guild_gates orthogonality invariant) \u2014 see permission-policy.ts. NOT under security. \u2014 the #54 lane reverted an ad-hoc security.host_mode key for bypassing this schema; this is the registered replacement.`,
      "defaults.lean_lead.enabled": 'bool (default true) \u2014 master toggle for the lean-lead inline-shortcut-expired advisory (src/runtime/hooks/lean-lead-guard.ts, SKILL.md "Inline shortcut under high autonomy").',
      "defaults.lean_lead.hands_on_edit_threshold": "int >= 1 (default 8) \u2014 direct lead Edit/Write ops (while lanes are open) before the advisory fires. A non-positive/non-integer override is ignored (guard degrades to default).",
      "defaults.lifecycle_gate.enabled": "bool (default true) \u2014 master toggle for the lifecycle-gate ad-hoc-activity advisory (src/runtime/hooks/lifecycle-gate.ts).",
      "defaults.lifecycle_gate.adhoc_activity_threshold": "int >= 1 (default 20) \u2014 ad-hoc (non-skill) activity count before the lifecycle-gate advisory fires. A non-positive/non-integer override is ignored (guard degrades to default).",
      // ── Issue #93: defaults.dispatch.block_unmarked_lanes
      "defaults.dispatch.block_unmarked_lanes": "bool (default false) \u2014 STRICT mode for the #56 backend-degradation guard (src/domains/dispatch/backends/backend-degradation.ts). When true, a Guild lane dispatch carrying NO structured producer marker (prompt_only evidence) is BLOCKED under a resolved team backend instead of merely recorded, and a lane whose env carries lane carriers but no GUILD_DISPATCH_PRODUCER marker (carrier_only, #144) is BLOCKED in every agent_mode. Default false keeps the no-false-positive-on-a-quoted-brief invariant: a lane brief merely QUOTED in a prompt grades prompt_only too. The GUILD_BLOCK_UNMARKED_LANES env var overrides this per session, in BOTH directions.",
      _precedence: "CLI flag > --rigor profile > settings.json > built-in default. For model tier: --model-tier=cheap|mid|powerful > per-lane plan override > models.tiers/thresholds > built-in.",
      _docs: "Canonical schema: architecture/command-surface.md \xA74.4. Regenerate with: /guild config init"
    };
    DISPATCH_HOST_IDS2 = new Set(
      HOST_IDS.filter((id2) => HOST_REGISTRY_ROWS[id2].dispatch_selectable === true)
    );
    VALID_TIER_HOST_KEYS2 = new Set(HOST_IDS);
    KNOWN_HOST_IDS3 = new Set(HOST_IDS);
  }
});

// src/domains/config/settings/config-reconcile-contract.ts
var RECONCILE_MODES, FIELD_PROVENANCE;
var init_config_reconcile_contract = __esm({
  "src/domains/config/settings/config-reconcile-contract.ts"() {
    RECONCILE_MODES = Object.freeze(["check", "sync", "repair"]);
    FIELD_PROVENANCE = Object.freeze(["default", "user", "reconciled"]);
  }
});

// src/domains/config/settings/config-schema.ts
function isSecuritySensitiveKey(key) {
  return key === "auto_approve" || key === "defaults.gates.auto_approve" || key === "codex_skip_enforcement" || key.startsWith("security.") || key.startsWith("secrets_policy.") || key.startsWith("defaults.cross_host") || key === "mcp.tool_description_hashes" || // rf-wi-01 (G1): host_mode governs P1-L10 host autonomy (bypass_all can disable a
  // host's native tool-permission prompt) — the sanctioned, schema-registered
  // replacement for the ad-hoc `security.host_mode` key the #54 lane reverted.
  key === "host_mode" || // #93 (codex-review round-2 P1): this key governs a PreToolUse PERMISSION
  // decision — when true, an unmarked lane dispatch is DENIED. Turning it off
  // removes that denial, which is the same "silently weakened enforcement"
  // shape `codex_skip_enforcement` above is classified for. Deliberately
  // registered with NO `most_restrictive`: fail-closed repair would coerce a
  // merely-CORRUPTED value to `true` and start blocking real dispatches (a
  // quoted lane brief grades `prompt_only` too), turning a config-corruption
  // event into a work stoppage. Without a `most_restrictive` target the F4 path
  // takes the `security-hold` branch instead — the malformed value is left
  // untouched and SURFACED to the operator, never silently resolved to `false`.
  key === "defaults.dispatch.block_unmarked_lanes" || // Knowledge egress: which destinations may receive document and query text.
  key === "embeddings.consented_destinations" || key === "remote_store.consented_destinations";
}
function isPlainObject3(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function isLeaf(v) {
  if (!isPlainObject3(v)) return true;
  return Object.keys(v).length === 0;
}
function flattenSettings(obj, prefix = "") {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (prefix === "" && k === "_help") continue;
    const key = prefix ? `${prefix}.${k}` : k;
    if (isLeaf(v)) out[key] = v;
    else Object.assign(out, flattenSettings(v, key));
  }
  return out;
}
function inferType(value) {
  if (Array.isArray(value)) return "array";
  if (value === null) return "object";
  switch (typeof value) {
    case "string":
      return "string";
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    default:
      return "object";
  }
}
var HOST_MODES2, SECURITY_ENUM_OVERRIDES, SECURITY_MOST_RESTRICTIVE_NONENUM, NULLABLE_ENUM_OVERRIDES, PLAIN_ENUM_OVERRIDES, CONFIG_SCHEMA;
var init_config_schema = __esm({
  "src/domains/config/settings/config-schema.ts"() {
    init_config_cli();
    init_kernel();
    init_config_defaults();
    HOST_MODES2 = ["read_only", "ask", "accept_edits", "auto", "bypass_all"];
    SECURITY_ENUM_OVERRIDES = {
      "security.bypass_permissions_policy": { enum_values: ["deny", "audit", "allow"], most_restrictive: "deny" },
      codex_skip_enforcement: { enum_values: ["warn", "block"], most_restrictive: "block" },
      "secrets_policy.fail_mode_durable": { enum_values: ["closed", "open"], most_restrictive: "closed" },
      "secrets_policy.fail_mode_telemetry": { enum_values: ["open", "closed"], most_restrictive: "closed" }
    };
    SECURITY_MOST_RESTRICTIVE_NONENUM = {
      auto_approve: [],
      "defaults.gates.auto_approve": []
    };
    NULLABLE_ENUM_OVERRIDES = {
      host_mode: { enum_values: HOST_MODES2, most_restrictive: "read_only" }
    };
    PLAIN_ENUM_OVERRIDES = {
      "capability.resolver_mode": { enum_values: CAPABILITY_RESOLVER_MODES },
      "capability.auto_create_policy": { enum_values: CAPABILITY_AUTO_CREATE_POLICIES },
      "embeddings.provider": { enum_values: ["none", "local", "hosted"] },
      "embeddings.max_sensitivity": { enum_values: ["public", "internal", "confidential", "restricted"] },
      "remote_store.provider": { enum_values: ["none", "pgvector", "qdrant"] },
      "remote_store.max_sensitivity": { enum_values: ["public", "internal", "confidential", "restricted"] },
      "runtime.bun": { enum_values: ["auto", "always", "never"] }
    };
    CONFIG_SCHEMA = deepFreeze((() => {
      const flat = flattenSettings(DEFAULTS2);
      return Object.entries(flat).map(([key, def]) => {
        const override = SECURITY_ENUM_OVERRIDES[key];
        const nullableEnum = NULLABLE_ENUM_OVERRIDES[key];
        const plainEnum = PLAIN_ENUM_OVERRIDES[key];
        const spec = {
          key,
          type: override || nullableEnum || plainEnum ? "enum" : inferType(def),
          default: def,
          scope: "project",
          security_sensitive: isSecuritySensitiveKey(key)
        };
        if (override) {
          spec.enum_values = override.enum_values;
          spec.most_restrictive = override.most_restrictive;
        } else if (nullableEnum) {
          spec.enum_values = nullableEnum.enum_values;
          spec.nullable = true;
          spec.most_restrictive = nullableEnum.most_restrictive;
        } else if (plainEnum) {
          spec.enum_values = plainEnum.enum_values;
        } else if (key in SECURITY_MOST_RESTRICTIVE_NONENUM) {
          spec.most_restrictive = SECURITY_MOST_RESTRICTIVE_NONENUM[key];
        }
        return spec;
      });
    })());
  }
});

// src/domains/config/settings/config-reconcile.ts
var init_config_reconcile = __esm({
  "src/domains/config/settings/config-reconcile.ts"() {
    init_config_reconcile_contract();
    init_config_schema();
    init_policy_keys();
    init_state();
    init_config_cli();
    init_config_defaults();
  }
});

// src/domains/config/settings/config-render.ts
var LOCAL_SOURCES;
var init_config_render = __esm({
  "src/domains/config/settings/config-render.ts"() {
    init_kernel();
    init_host_registry_schema();
    init_security();
    LOCAL_SOURCES = sealSet([
      "workspace-local",
      "project-local"
    ], "LOCAL_SOURCES");
  }
});

// src/domains/config/settings/config-ui-metadata.ts
function meta(input) {
  const confirmation = input.confirmation_strength ?? DEFAULT_CONFIRMATION_FOR_SAFETY_CLASS[input.safety_class];
  return {
    group: input.group,
    label: input.label,
    control: input.control,
    scope_support: input.scope_support ?? ALL_SCOPES,
    host_visibility: input.host_visibility ?? "all",
    editability: input.editability ?? (input.safety_class === "secret" ? "replace_only" : "editable"),
    safety_class: input.safety_class,
    confirmation_strength: confirmation,
    native_component_map: input.native_component_map ?? { default: NATIVE_COMPONENT_BY_CONTROL[input.control] },
    deprecated: input.deprecated ?? false
  };
}
var DEFAULT_CONFIRMATION_FOR_SAFETY_CLASS, CONFIRMATION_ORDER, NATIVE_COMPONENT_BY_CONTROL, ALL_SCOPES, EXPLICIT, TIER_MATRIX, CONFIG_UI_METADATA;
var init_config_ui_metadata = __esm({
  "src/domains/config/settings/config-ui-metadata.ts"() {
    init_kernel();
    init_config_schema();
    DEFAULT_CONFIRMATION_FOR_SAFETY_CLASS = {
      normal: "normal",
      advanced: "advanced",
      dangerous: "danger",
      secret: "strongest",
      security_sensitive: "strongest"
    };
    CONFIRMATION_ORDER = Object.freeze([
      "none",
      "normal",
      "advanced",
      "danger",
      "strongest"
    ]);
    NATIVE_COMPONENT_BY_CONTROL = {
      text: "text_input",
      number: "number_input",
      boolean: "toggle",
      enum: "select",
      multi_select: "multi_select",
      string_array: "string_list_editor",
      object_editor: "object_editor",
      secret_array: "secret_list_editor"
    };
    ALL_SCOPES = ["workspace", "project", "local"];
    EXPLICIT = {
      // ── Startup / workflow ─────────────────────────────────────────────────
      rigor: meta({ group: "startup", label: "Rigor profile", control: "enum", safety_class: "normal" }),
      review: meta({ group: "startup", label: "Review mode", control: "enum", safety_class: "dangerous" }),
      index: meta({ group: "startup", label: "Index (retired)", control: "enum", safety_class: "normal" }),
      record_status_runs: meta({ group: "startup", label: "Record status runs", control: "boolean", safety_class: "normal" }),
      codex_skip_enforcement: meta({ group: "startup", label: "Codex review skip enforcement", control: "enum", safety_class: "security_sensitive" }),
      agent_mode: meta({ group: "startup", label: "Dispatch backend (agent mode)", control: "enum", safety_class: "advanced" }),
      statusline: meta({ group: "startup", label: "Status-line pane", control: "boolean", safety_class: "normal" }),
      initiative_default: meta({ group: "startup", label: "Default initiative", control: "text", safety_class: "normal" }),
      adversarial_review_provider: meta({ group: "startup", label: "Cross-review provider", control: "text", safety_class: "advanced" }),
      loops: meta({ group: "startup", label: "Active loops (CSV)", control: "text", safety_class: "normal" }),
      loop_cap: meta({ group: "startup", label: "Loop cap", control: "number", safety_class: "normal" }),
      codex_cap: meta({ group: "startup", label: "Codex review round cap", control: "number", safety_class: "normal" }),
      // ── Run and memory lifetimes ───────────────────────────────────────────
      "lifetime.idle_minutes": meta({ group: "startup", label: "Run idle minutes before parking", control: "number", safety_class: "normal" }),
      "lifetime.abandon_days": meta({ group: "startup", label: "Parked run abandon days", control: "number", safety_class: "normal" }),
      "lifetime.archive_days": meta({ group: "startup", label: "Finished run archive days", control: "number", safety_class: "normal" }),
      "lifetime.memory_archive_days": meta({ group: "startup", label: "Memory archive days", control: "number", safety_class: "normal" }),
      "lifetime.memory_delete_days": meta({ group: "startup", label: "Archived memory delete days", control: "number", safety_class: "advanced" }),
      // ── Embeddings (recall.backend: hybrid) ────────────────────────────────
      "embeddings.provider": meta({ group: "knowledge_recall", label: "Embedding provider", control: "enum", safety_class: "advanced" }),
      "embeddings.endpoint": meta({ group: "knowledge_recall", label: "Embedding endpoint URL", control: "text", safety_class: "advanced" }),
      "embeddings.model": meta({ group: "knowledge_recall", label: "Embedding model", control: "text", safety_class: "advanced" }),
      "embeddings.api_key_env": meta({ group: "knowledge_recall", label: "Embedding API key env var", control: "text", safety_class: "advanced" }),
      "embeddings.max_sensitivity": meta({ group: "knowledge_recall", label: "Highest sensitivity sent for embedding", control: "enum", safety_class: "security_sensitive" }),
      "embeddings.consented_destinations": meta({ group: "knowledge_recall", label: "Consented embedding destinations", control: "string_array", safety_class: "security_sensitive" }),
      // ── Team store (remote_store.*) ─────────────────────────────────────────
      "remote_store.provider": meta({ group: "knowledge_recall", label: "Team store provider", control: "enum", safety_class: "advanced" }),
      "remote_store.url": meta({ group: "knowledge_recall", label: "Team store URL", control: "text", safety_class: "advanced" }),
      "remote_store.namespace": meta({ group: "knowledge_recall", label: "Team store namespace", control: "text", safety_class: "advanced" }),
      "remote_store.repo_id": meta({ group: "knowledge_recall", label: "This repo's id in the team store", control: "text", safety_class: "advanced" }),
      "remote_store.user": meta({ group: "knowledge_recall", label: "Team store database role", control: "text", safety_class: "advanced" }),
      "remote_store.credential_env": meta({ group: "knowledge_recall", label: "Team store credential env var", control: "text", safety_class: "advanced" }),
      "remote_store.query_deadline_ms": meta({ group: "knowledge_recall", label: "Team store query deadline (ms)", control: "number", safety_class: "advanced" }),
      "remote_store.retention_seconds": meta({ group: "knowledge_recall", label: "Replaced generation retention (s)", control: "number", safety_class: "advanced" }),
      "remote_store.max_sensitivity": meta({ group: "knowledge_recall", label: "Highest sensitivity uploaded to the team store", control: "enum", safety_class: "security_sensitive" }),
      "remote_store.consented_destinations": meta({ group: "knowledge_recall", label: "Consented team store destinations", control: "string_array", safety_class: "security_sensitive" }),
      // ── Knowledge store query sizes and the hook launcher runtime ──────────
      "knowledge.query_limit": meta({ group: "knowledge_recall", label: "Knowledge query hit limit", control: "number", safety_class: "normal" }),
      "knowledge.intake_limit": meta({ group: "knowledge_recall", label: "Intake block hit limit", control: "number", safety_class: "normal" }),
      "runtime.bun": meta({ group: "startup", label: "Run hooks under Bun", control: "enum", safety_class: "advanced" }),
      // ── Capability localization (S5 — cap-loc-D04/D03) ─────────────────────
      // Not `security_sensitive`: these select WHICH DEFINITIONS RESOLVE, never what a
      // lane may DO (that stays with capability_scope + the permission keys), so
      // isSecuritySensitiveKey correctly matches none of them.
      //
      // resolver_mode is RAISED to `danger` above its `advanced` safety-class floor
      // (raise-only per V9): changing it changes which definitions a project resolves —
      // every lane's roster and skill set shifts under it — so it warrants a stronger
      // confirmation than a normal advanced toggle even though it grants no autonomy.
      "capability.resolver_mode": meta({
        group: "startup",
        label: "Capability resolver mode",
        control: "enum",
        safety_class: "advanced",
        confirmation_strength: "danger"
      }),
      "capability.suggestion_budget": meta({
        group: "startup",
        label: "Capability proposal budget",
        control: "number",
        safety_class: "normal"
      }),
      "capability.starter_roles": meta({
        group: "startup",
        label: "Starter roles",
        control: "string_array",
        safety_class: "normal"
      }),
      "capability.auto_create_policy": meta({
        group: "startup",
        label: "Capability auto-create policy",
        control: "enum",
        safety_class: "normal"
      }),
      // ── Host & roles ───────────────────────────────────────────────────────
      host: meta({ group: "host_roles", label: "Execution host", control: "enum", safety_class: "advanced" }),
      // rf-wi-01 (G1): the sanctioned, schema-registered P1-L10 host-autonomy override
      // (the #54 lane reverted an ad-hoc `security.host_mode` key for bypassing this schema).
      // bypass_all can disable a host's native tool-permission prompt — security_sensitive,
      // matching security.bypass_permissions_policy's classification.
      host_mode: meta({ group: "host_roles", label: "Host autonomy override (host_mode)", control: "enum", safety_class: "security_sensitive" }),
      "roles.host": meta({ group: "host_roles", label: "Host role pin", control: "enum", safety_class: "advanced" }),
      "roles.advisory": meta({ group: "host_roles", label: "Advisory role pin", control: "enum", safety_class: "advanced" }),
      "roles.adversarial": meta({ group: "host_roles", label: "Adversarial role pin", control: "enum", safety_class: "advanced" }),
      host_profiles: meta({ group: "host_roles", label: "Per-host config profiles", control: "object_editor", safety_class: "advanced" }),
      // ── Models & scoring (non-tier) ────────────────────────────────────────
      model_policy: meta({ group: "models", label: "Model routing policy (guild.model_policy.v2)", control: "object_editor", safety_class: "advanced" }),
      "models.enabled": meta({ group: "models", label: "Cost-tiered model scoring", control: "boolean", safety_class: "normal" }),
      "models.scoreWeights.workType": meta({ group: "models", label: "Score weight \u2014 work type", control: "number", safety_class: "advanced" }),
      "models.scoreWeights.blastRadius": meta({ group: "models", label: "Score weight \u2014 blast radius", control: "number", safety_class: "advanced" }),
      "models.scoreWeights.dependsOn": meta({ group: "models", label: "Score weight \u2014 depends-on", control: "number", safety_class: "advanced" }),
      "models.scoreWeights.security": meta({ group: "models", label: "Score weight \u2014 security", control: "number", safety_class: "advanced" }),
      "models.scoreWeights.priorEscalation": meta({ group: "models", label: "Score weight \u2014 prior escalation", control: "number", safety_class: "advanced" }),
      "models.thresholds.mid": meta({ group: "models", label: "Mid-tier threshold", control: "number", safety_class: "advanced" }),
      "models.thresholds.powerful": meta({ group: "models", label: "Powerful-tier threshold", control: "number", safety_class: "advanced" }),
      "models.advisorRounds": meta({ group: "models", label: "Advisor escalation rounds", control: "number", safety_class: "advanced" }),
      "models.escalationMarkers": meta({ group: "models", label: "Escalation marker phrases", control: "string_array", safety_class: "advanced" }),
      "models.structuredOutputRequired": meta({ group: "models", label: "Require structured output", control: "boolean", safety_class: "advanced" }),
      "models.cacheTTL.coordinator": meta({ group: "models", label: "Coordinator cache TTL", control: "enum", safety_class: "advanced" }),
      "models.cacheTTL.leaf": meta({ group: "models", label: "Leaf cache TTL", control: "enum", safety_class: "advanced" }),
      "models.shortOutputThreshold": meta({ group: "models", label: "Short-output thresholds", control: "object_editor", safety_class: "advanced" }),
      // ── Knowledge / recall / indexing ──────────────────────────────────────
      "models.recallBeforeRead": meta({ group: "knowledge_recall", label: "Recall before read", control: "boolean", safety_class: "normal" }),
      "models.recallScoreThreshold": meta({ group: "knowledge_recall", label: "Recall score threshold", control: "number", safety_class: "normal" }),
      "models.importanceGate": meta({ group: "knowledge_recall", label: "Importance gate", control: "number", safety_class: "advanced" }),
      "models.compositeRecall": meta({ group: "knowledge_recall", label: "Composite recall scoring", control: "boolean", safety_class: "advanced" }),
      "models.importanceAtIngest": meta({ group: "knowledge_recall", label: "Importance-at-ingest scorer", control: "boolean", safety_class: "advanced" }),
      "models.ingestSimilarityGate": meta({ group: "knowledge_recall", label: "Ingest similarity gate", control: "number", safety_class: "advanced" }),
      "models.knowledge.maxDepth": meta({ group: "knowledge_recall", label: "Knowledge graph max depth", control: "number", safety_class: "advanced" }),
      "models.knowledge.maxBranching": meta({ group: "knowledge_recall", label: "Knowledge graph max branching", control: "number", safety_class: "advanced" }),
      "models.knowledge.minTopicImportance": meta({ group: "knowledge_recall", label: "Min topic importance", control: "number", safety_class: "advanced" }),
      "models.knowledge.relMinConf": meta({ group: "knowledge_recall", label: "Relationship min confidence", control: "number", safety_class: "advanced" }),
      "models.knowledge.maxFiles": meta({ group: "knowledge_recall", label: "Knowledge scan max files", control: "number", safety_class: "advanced" }),
      "models.knowledge.maxTokens": meta({ group: "knowledge_recall", label: "Knowledge scan max tokens", control: "number", safety_class: "advanced" }),
      "models.knowledge.batchSize": meta({ group: "knowledge_recall", label: "Knowledge batch size", control: "number", safety_class: "advanced" }),
      // ── Team & gates ───────────────────────────────────────────────────────
      auto_approve: meta({ group: "team_gates", label: "Auto-approve phases", control: "multi_select", safety_class: "security_sensitive" }),
      "defaults.auto_learn": meta({ group: "team_gates", label: "Auto-learn on init", control: "boolean", safety_class: "normal" }),
      "defaults.adversarial": meta({ group: "team_gates", label: "Adversarial review", control: "enum", safety_class: "dangerous" }),
      "defaults.team.size": meta({ group: "team_gates", label: "Team size cap", control: "number", safety_class: "normal" }),
      "defaults.team.always_include": meta({ group: "team_gates", label: "Always-include specialists", control: "string_array", safety_class: "normal" }),
      "defaults.review_workflow": meta({ group: "team_gates", label: "Review workflow", control: "enum", safety_class: "advanced" }),
      "defaults.skill_policy": meta({ group: "team_gates", label: "Skill policy", control: "enum", safety_class: "advanced" }),
      "defaults.gates.auto_approve": meta({ group: "team_gates", label: "Gate auto-approve list", control: "multi_select", safety_class: "security_sensitive" }),
      // L3 RAISED advanced→security_sensitive: a tool allow-list is a permission grant (what an agent may invoke).
      "defaults.allowed_tools": meta({ group: "team_gates", label: "Allowed tools", control: "string_array", safety_class: "security_sensitive" }),
      // ── Wiki / quality / reporting ─────────────────────────────────────────
      "defaults.wiki.share_mode": meta({ group: "wiki_quality", label: "Wiki share mode", control: "enum", safety_class: "normal" }),
      "defaults.wiki.autopromote": meta({ group: "wiki_quality", label: "Wiki autopromote", control: "boolean", safety_class: "advanced" }),
      "defaults.quality.budget.per_class_minutes": meta({ group: "wiki_quality", label: "Quality budget \u2014 per class (min)", control: "number", safety_class: "normal" }),
      "defaults.quality.budget.total_minutes": meta({ group: "wiki_quality", label: "Quality budget \u2014 total (min)", control: "number", safety_class: "normal" }),
      "defaults.reporting": meta({ group: "wiki_quality", label: "Reporting verbosity", control: "enum", safety_class: "normal" }),
      // ── Indexing thresholds (defaults.index.*) ─────────────────────────────
      "defaults.index.enabled": meta({ group: "indexing", label: "Index enabled (retired)", control: "boolean", safety_class: "normal" }),
      "defaults.index.kg_node_threshold": meta({ group: "indexing", label: "Index \u2014 KG node threshold", control: "number", safety_class: "advanced" }),
      "defaults.index.kg_size_threshold_mb": meta({ group: "indexing", label: "Index \u2014 KG size threshold (MB)", control: "number", safety_class: "advanced" }),
      "defaults.index.links_edge_threshold": meta({ group: "indexing", label: "Index \u2014 links edge threshold", control: "number", safety_class: "advanced" }),
      "defaults.index.runs_threshold": meta({ group: "indexing", label: "Index \u2014 runs threshold", control: "number", safety_class: "advanced" }),
      "defaults.index.wiki_file_threshold": meta({ group: "indexing", label: "Index \u2014 wiki file threshold", control: "number", safety_class: "advanced" }),
      // ── Cross-host & runtime ───────────────────────────────────────────────
      "defaults.cross_host.enabled": meta({ group: "cross_host_runtime", label: "Cross-host dispatch enabled", control: "boolean", safety_class: "security_sensitive" }),
      "defaults.cross_host.hosts": meta({ group: "cross_host_runtime", label: "Cross-host endpoints", control: "object_editor", safety_class: "security_sensitive" }),
      "defaults.cross_host.fallback_to_claude": meta({ group: "cross_host_runtime", label: "Cross-host fallback to Claude", control: "boolean", safety_class: "security_sensitive" }),
      "defaults.retry.max_attempts": meta({ group: "cross_host_runtime", label: "Lane retry max attempts", control: "number", safety_class: "advanced" }),
      "defaults.retry.backoff": meta({ group: "cross_host_runtime", label: "Lane retry backoff", control: "enum", safety_class: "advanced" }),
      "defaults.resume.enabled": meta({ group: "cross_host_runtime", label: "Run resume enabled", control: "boolean", safety_class: "normal" }),
      "defaults.heartbeat_timeout_ms": meta({ group: "cross_host_runtime", label: "Heartbeat timeout (ms)", control: "number", safety_class: "advanced" }),
      "defaults.capability_manifest_ttl_s": meta({ group: "cross_host_runtime", label: "Capability manifest TTL (s)", control: "number", safety_class: "advanced" }),
      "defaults.update.mode": meta({ group: "cross_host_runtime", label: "Update check mode (auto|notify|off)", control: "enum", safety_class: "normal" }),
      "defaults.update.cadence_hours": meta({ group: "cross_host_runtime", label: "Update check cadence (hours)", control: "number", safety_class: "advanced" }),
      // ── Lifecycle guards (rf-wi-01 / G1) — advisory nags, no security impact ───
      "defaults.lean_lead.enabled": meta({ group: "lifecycle_guards", label: "Lean-lead inline-shortcut advisory", control: "boolean", safety_class: "normal" }),
      "defaults.lean_lead.hands_on_edit_threshold": meta({ group: "lifecycle_guards", label: "Lean-lead edit threshold", control: "number", safety_class: "normal" }),
      "defaults.lifecycle_gate.enabled": meta({ group: "lifecycle_guards", label: "Lifecycle-gate ad-hoc-activity advisory", control: "boolean", safety_class: "normal" }),
      "defaults.lifecycle_gate.adhoc_activity_threshold": meta({ group: "lifecycle_guards", label: "Lifecycle-gate activity threshold", control: "number", safety_class: "normal" }),
      // #93 — the #56 backend-degradation guard's STRICT rung. `security_sensitive`
      // (codex-review round-2 P1): the first cut called this `advanced` on the grounds
      // that turning it ON only adds denies — but that reads one direction only.
      // Turning it OFF removes a PreToolUse permission denial, so it belongs with the
      // enforcement keys, and `isSecuritySensitiveKey` must agree (V9 asserts the two
      // stay in lockstep, and the class is what makes `reconcile repair` security-hold
      // a malformed value instead of silently resolving the guard off).
      "defaults.dispatch.block_unmarked_lanes": meta({ group: "lifecycle_guards", label: "Block unmarked lane dispatches (strict)", control: "boolean", safety_class: "security_sensitive" }),
      // ── Safety / platform ──────────────────────────────────────────────────
      "security.bypass_permissions_policy": meta({ group: "safety_platform", label: "Bypass-permissions policy", control: "enum", safety_class: "security_sensitive" }),
      "secrets_policy.env_allowlist": meta({ group: "safety_platform", label: "Env var allow-list", control: "string_array", safety_class: "security_sensitive" }),
      "secrets_policy.redaction_patterns": meta({ group: "safety_platform", label: "Redaction patterns", control: "secret_array", safety_class: "secret" }),
      "secrets_policy.fail_mode_durable": meta({ group: "safety_platform", label: "Secrets fail-mode (durable)", control: "enum", safety_class: "security_sensitive" }),
      "secrets_policy.fail_mode_telemetry": meta({ group: "safety_platform", label: "Secrets fail-mode (telemetry)", control: "enum", safety_class: "security_sensitive" }),
      "mcp.tool_description_hashes": meta({ group: "safety_platform", label: "MCP tool-description trust hashes", control: "object_editor", safety_class: "security_sensitive" }),
      // L3 RAISED advanced→security_sensitive: spec line 162 — all mcp.* keys require strongest confirmation
      // (MCP transport/bridge governs what external servers/executables may connect).
      "mcp.stdio_available": meta({ group: "safety_platform", label: "MCP stdio transport", control: "boolean", safety_class: "security_sensitive" }),
      "mcp.http_available": meta({ group: "safety_platform", label: "MCP HTTP transport", control: "boolean", safety_class: "security_sensitive" }),
      // bridge_package selects an executable bridge — a code-execution surface.
      "mcp.bridge_package": meta({ group: "safety_platform", label: "MCP bridge package", control: "text", safety_class: "security_sensitive" }),
      // ── Workspace topology ─────────────────────────────────────────────────
      // workspace.mode is detection-only: it persists only to the current root/project
      // and local scopes, never as an inherited workspace write from a child (spec line 162).
      "workspace.mode": meta({
        group: "workspace",
        label: "Workspace mode (detection)",
        control: "enum",
        safety_class: "advanced",
        scope_support: ["project", "local"]
      })
    };
    TIER_MATRIX = {};
    for (const spec of CONFIG_SCHEMA) {
      if (!spec.key.startsWith("models.tiers.")) continue;
      const parts = spec.key.split(".");
      const tier = parts[2];
      const host = parts.slice(3).join(".");
      TIER_MATRIX[spec.key] = meta({
        group: "models",
        label: `Model \u2014 ${tier} tier \xB7 ${host}`,
        control: "text",
        safety_class: "advanced"
      });
    }
    CONFIG_UI_METADATA = deepFreeze({
      ...EXPLICIT,
      ...TIER_MATRIX
    });
  }
});

// src/domains/config/settings/config-ui-surface.ts
var CONFIG_UI_GROUP_ORDER, SCHEMA_KEY_ORDER, SCHEMA_KEY_INDEX;
var init_config_ui_surface = __esm({
  "src/domains/config/settings/config-ui-surface.ts"() {
    init_config_ui_metadata();
    init_config_schema();
    init_host_open_preflight();
    init_host_registry_schema();
    init_config_render();
    CONFIG_UI_GROUP_ORDER = Object.freeze([
      "startup",
      "host_roles",
      "models",
      "knowledge_recall",
      "team_gates",
      "wiki_quality",
      "indexing",
      "cross_host_runtime",
      // rf-wi-01 (G1): defaults.lean_lead.* + defaults.lifecycle_gate.* — session/run
      // hygiene advisories, no security impact (see config-ui-metadata.ts).
      // #93 adds defaults.dispatch.block_unmarked_lanes here too: same family of
      // run-hygiene guards, the only one that can BLOCK rather than merely advise.
      "lifecycle_guards",
      "safety_platform",
      "workspace"
    ]);
    SCHEMA_KEY_ORDER = CONFIG_SCHEMA.map((s) => s.key);
    SCHEMA_KEY_INDEX = new Map(
      SCHEMA_KEY_ORDER.map((k, i) => [k, i])
    );
  }
});

// src/domains/config/index.ts
var init_config2 = __esm({
  "src/domains/config/index.ts"() {
    init_host_id_namespace();
    init_adapter_fallback_ladders();
    init_host_profiles_validate();
    init_host_registry();
    init_host_registry_schema();
    init_host_adapter_contract();
    init_provider_detect();
    init_session_identity();
    init_model_discovery_contract();
    init_native_config_parser();
    init_config_defaults();
    init_policy_keys();
    init_policy_resolver();
    init_config_validation();
    init_settings_resolver();
    init_workspace_mode();
    init_tier_model();
    init_catalog_cache();
    init_compatibility_catalog();
    init_compatibility_usage();
    init_independence_predicates();
    init_independence_record();
    init_inspection_persist();
    init_inspection_record();
    init_model_catalog();
    init_model_inspect();
    init_model_policy();
    init_model_resolver();
    init_policy_migration();
    init_purpose_provenance();
    init_resolver_mode();
    init_rank();
    init_role_model_schema();
    init_routing_rollout();
    init_role_resolver();
    init_router();
    init_tiebreak();
    init_tier_defaults();
    init_compose_prompt();
    init_team_prompt();
    init_adapter_fallback_ladders();
    init_host_adapter_contract();
    init_host_capabilities_schema();
    init_host_id_namespace();
    init_host_open_preflight();
    init_host_profiles_validate();
    init_host_registry_schema();
    init_host_registry();
    init_models_command();
    init_tool_host_gate();
    init_lifetime_policy();
    init_embeddings_policy();
    init_knowledge_policy();
    init_runtime_policy();
    init_remote_store_policy();
    init_launch_mode();
    init_permission_policy();
    init_adoption_manifest();
    init_candidate_surface();
    init_context_manager_contract();
    init_federation_definition_manifest_ref();
    init_profile_emit();
    init_project_capability_profile();
    init_project_definition_ref();
    init_strangler_control();
    init_write_back_scored_tier();
    init_config_cli();
    init_config_reconcile_contract();
    init_config_reconcile();
    init_config_render();
    init_config_schema();
    init_config_ui_metadata();
    init_config_ui_surface();
    init_config_ui_surface();
    init_adoption_manifest();
    init_project_definition_ref();
  }
});

// scripts/learn/knowledge-orchestrator.ts
var knowledge_orchestrator_exports = {};
__export(knowledge_orchestrator_exports, {
  FALLBACK_ROOT_TOPIC_NAME: () => FALLBACK_ROOT_TOPIC_NAME,
  FALLBACK_ROOT_TOPIC_SEED: () => FALLBACK_ROOT_TOPIC_SEED,
  KnowledgePublicationRefused: () => KnowledgePublicationRefused,
  UNKNOWN_GRAPH_PROJECT: () => UNKNOWN_GRAPH_PROJECT,
  buildFileBackedSeams: () => buildFileBackedSeams,
  carriedForwardSubset: () => carriedForwardSubset,
  deriveFallbackRootTopicName: () => deriveFallbackRootTopicName,
  discoverFilePaths: () => discoverFilePaths,
  emitRound1Candidates: () => emitRound1Candidates,
  emitRound2Candidates: () => emitRound2Candidates,
  findOrphanWikiPages: () => findOrphanWikiPages,
  fromKnowledgeTier: () => fromKnowledgeTier,
  knowledgeTierRecord: () => knowledgeTierRecord,
  maybeSynthesizeFallbackRootTopic: () => maybeSynthesizeFallbackRootTopic,
  resolveGraphProject: () => resolveGraphProject,
  runKnowledgeStages: () => runKnowledgeStages
});
module.exports = __toCommonJS(knowledge_orchestrator_exports);
init_state();
var fs35 = __toESM(require("fs"));
var path44 = __toESM(require("path"));

// scripts/learn/content-analyze.ts
var fs15 = __toESM(require("fs"));
var path20 = __toESM(require("path"));
init_schema();

// scripts/learn/lib/languages.ts
var path19 = __toESM(require("path"));
var EXT_LANG = {
  ".ts": "typescript",
  ".tsx": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".js": "javascript",
  ".jsx": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".py": "python",
  ".rb": "ruby",
  ".go": "go",
  ".rs": "rust",
  ".java": "java",
  ".kt": "kotlin",
  ".kts": "kotlin",
  ".swift": "swift",
  ".c": "c",
  ".h": "c",
  ".cc": "cpp",
  ".cpp": "cpp",
  ".cxx": "cpp",
  ".hpp": "cpp",
  ".cs": "csharp",
  ".php": "php",
  ".scala": "scala",
  ".clj": "clojure",
  ".ex": "elixir",
  ".exs": "elixir",
  ".dart": "dart",
  ".sh": "shell",
  ".bash": "shell",
  ".sql": "sql",
  ".graphql": "graphql",
  ".gql": "graphql",
  ".proto": "protobuf",
  ".tf": "terraform",
  ".yaml": "yaml",
  ".yml": "yaml",
  ".json": "json",
  ".md": "markdown",
  ".mdx": "markdown",
  ".toml": "toml",
  ".html": "html",
  ".css": "css",
  ".scss": "scss",
  ".vue": "vue",
  ".svelte": "svelte"
};
var BASENAME_LANG = {
  Dockerfile: "dockerfile",
  Makefile: "makefile",
  ".gitignore": "config"
};
function detectLanguage(filePath) {
  const base = path19.basename(filePath);
  if (BASENAME_LANG[base]) return BASENAME_LANG[base];
  const ext = path19.extname(filePath).toLowerCase();
  return EXT_LANG[ext] ?? "unknown";
}
function isCodeLanguage(lang) {
  return [
    "typescript",
    "javascript",
    "python",
    "ruby",
    "go",
    "rust",
    "java",
    "kotlin",
    "swift",
    "c",
    "cpp",
    "csharp",
    "php",
    "scala",
    "dart"
  ].includes(lang);
}

// scripts/learn/lib/extract.ts
var BRANCH_KW = /\b(if|else|for|while|switch|case|catch|&&|\|\||\?\.|=>|return)\b/g;
function complexityScore(loc, branchCount) {
  const sizeC = Math.min(1, loc / 600);
  const branchC = Math.min(1, branchCount / 120);
  return Math.round((0.55 * sizeC + 0.45 * branchC) * 100) / 100;
}
function blockEnd(lines, start) {
  let depth = 0;
  let seen = false;
  for (let i = start; i < lines.length; i++) {
    for (const ch of lines[i]) {
      if (ch === "{") {
        depth++;
        seen = true;
      } else if (ch === "}") {
        depth--;
        if (seen && depth === 0) return i + 1;
      }
    }
  }
  return Math.min(lines.length, start + 1);
}
function indentEnd(lines, start) {
  const base = lines[start].match(/^\s*/)?.[0].length ?? 0;
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i].trim() === "") continue;
    const ind = lines[i].match(/^\s*/)?.[0].length ?? 0;
    if (ind <= base) return i;
  }
  return lines.length;
}
function staticRequiresByLine(content) {
  const out = /* @__PURE__ */ new Map();
  const gap = String.raw`(?:\s|\/\*(?:[^*]|\*(?!\/))*\*\/|\/\/[^\n]*\n)*`;
  const call = new RegExp(
    String.raw`require${gap}\(${gap}(?:"((?:[^"\\\n]|\\[^\n])+)"|'((?:[^'\\\n]|\\[^\n])+)')${gap}(?:,${gap})?\)`,
    "y"
  );
  const stack = [];
  let line = 0;
  let lastSig = "";
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (ch === "\n") line++;
    const top = stack[stack.length - 1];
    if (top?.tpl) {
      if (ch === "\\") {
        if (content[i + 1] === "\n") line++;
        i++;
      } else if (ch === "`") {
        stack.pop();
        lastSig = "`";
      } else if (ch === "$" && content[i + 1] === "{") {
        stack.push({ tpl: false, depth: 0 });
        i++;
        lastSig = "{";
      }
      continue;
    }
    if (ch === "/" && content[i + 1] === "/") {
      const nl = content.indexOf("\n", i);
      if (nl < 0) break;
      i = nl - 1;
      continue;
    }
    if (ch === "/" && content[i + 1] === "*") {
      const end = content.indexOf("*/", i + 2);
      const stop = end < 0 ? content.length : end + 2;
      for (let j = i; j < stop; j++) if (content[j] === "\n") line++;
      i = stop - 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < content.length && content[j] !== ch && content[j] !== "\n") {
        if (content[j] === "\\") {
          if (content[j + 1] === "\r" && content[j + 2] === "\n") {
            line++;
            j += 3;
            continue;
          }
          if (content[j + 1] === "\n") line++;
          j += 2;
          continue;
        }
        j++;
      }
      i = content[j] === "\n" ? j - 1 : j;
      lastSig = ch;
      continue;
    }
    if (ch === "`") {
      stack.push({ tpl: true });
      continue;
    }
    if (top && !top.tpl) {
      if (ch === "{") top.depth++;
      else if (ch === "}") {
        if (top.depth === 0) {
          stack.pop();
          continue;
        }
        top.depth--;
      }
    }
    if (ch === "r" && !/[\w$]/.test(content[i - 1] ?? "") && lastSig !== ".") {
      call.lastIndex = i;
      const m = call.exec(content);
      if (m) {
        const list = out.get(line) ?? [];
        list.push(m[1] ?? m[2]);
        out.set(line, list);
        line += m[0].split("\n").length - 1;
        i = call.lastIndex - 1;
        lastSig = ")";
        continue;
      }
    }
    if (ch === "." && content[i - 1] === "." && content[i - 2] === ".") lastSig = "...";
    else if (!/\s/.test(ch)) lastSig = ch;
  }
  return out;
}
function analyzeJsTs(lines, lang) {
  const functions = [];
  const classes = [];
  const imports = [];
  const exports2 = [];
  const reImport = /^\s*import\s+(?:type\s+)?(?:(\*\s+as\s+\w+|\{[^}]*\}|\w+)(?:\s*,\s*(\{[^}]*\}))?\s+from\s+)?["']([^"']+)["']/;
  const reRequire = /(?:const|let|var)\s+(\{[^}]*\}|\w+)\s*=\s*require\s*\(\s*["']([^"']+)["']\s*\)/;
  const reFn = /^\s*(export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/;
  const reArrow = /^\s*(export\s+)?(?:default\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?\([^)]*\)\s*(?::[^=]+)?=>/;
  const reClass = /^\s*(export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/;
  const reExport = /^\s*export\s+(?:default\s+)?(?:const|let|var|function|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/;
  const reExportList = /^\s*export\s*\{([^}]*)\}/;
  const reMethod = /^\s*(?:public|private|protected|static|async|get|set|\s)*([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{?/;
  const requiresByLine = staticRequiresByLine(lines.join("\n"));
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const mImp = line.match(reImport);
    if (mImp) {
      const specRaw = (mImp[1] ?? "") + (mImp[2] ? "," + mImp[2] : "");
      const specifiers = specRaw.replace(/[{}*]/g, "").split(",").map((s) => s.replace(/\s+as\s+\w+/, "").trim()).filter(Boolean);
      imports.push({ source: mImp[3], specifiers });
    }
    const mReq = line.match(reRequire);
    let declSource = mReq ? mReq[2] : null;
    for (const source of requiresByLine.get(i) ?? []) {
      if (source === declSource) {
        imports.push({
          source,
          specifiers: mReq[1].replace(/[{}]/g, "").split(",").map((s) => s.trim()).filter(Boolean)
        });
        declSource = null;
      } else {
        imports.push({ source, specifiers: [] });
      }
    }
    if (mImp || mReq) continue;
    const mClass = line.match(reClass);
    if (mClass) {
      const end = blockEnd(lines, i);
      const methods = [];
      for (let j = i + 1; j < end - 1; j++) {
        const mm = lines[j].match(reMethod);
        if (mm && !/^\s*(if|for|while|switch|catch|return)\b/.test(lines[j])) {
          methods.push(mm[1]);
        }
      }
      classes.push({
        name: mClass[2],
        lineRange: [i + 1, end],
        exported: Boolean(mClass[1]),
        methods: [...new Set(methods)]
      });
      if (mClass[1]) exports2.push(mClass[2]);
      continue;
    }
    const mFn = line.match(reFn);
    if (mFn) {
      functions.push({
        name: mFn[2],
        lineRange: [i + 1, blockEnd(lines, i)],
        exported: Boolean(mFn[1])
      });
      if (mFn[1]) exports2.push(mFn[2]);
      continue;
    }
    const mArrow = line.match(reArrow);
    if (mArrow) {
      functions.push({
        name: mArrow[2],
        lineRange: [i + 1, blockEnd(lines, i)],
        exported: Boolean(mArrow[1])
      });
      if (mArrow[1]) exports2.push(mArrow[2]);
      continue;
    }
    const mExp = line.match(reExport);
    if (mExp) exports2.push(mExp[1]);
    const mExpList = line.match(reExportList);
    if (mExpList) {
      for (const s of mExpList[1].split(",")) {
        const name = s.replace(/\s+as\s+\w+/, "").trim();
        if (name) exports2.push(name);
      }
    }
  }
  return finalize(lines, lang, functions, classes, imports, exports2);
}
function analyzePython(lines) {
  const functions = [];
  const classes = [];
  const imports = [];
  const exports2 = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const mFrom = line.match(/^\s*from\s+([.\w]+)\s+import\s+(.+)$/);
    if (mFrom) {
      imports.push({
        source: mFrom[1],
        specifiers: mFrom[2].replace(/[()]/g, "").split(",").map((s) => s.split(" as ")[0].trim()).filter(Boolean)
      });
      continue;
    }
    const mImp = line.match(/^\s*import\s+(.+)$/);
    if (mImp && !mFrom) {
      for (const part of mImp[1].split(",")) {
        const mod = part.trim().split(" as ")[0].trim();
        if (mod) imports.push({ source: mod, specifiers: [] });
      }
      continue;
    }
    const mClass = line.match(/^(\s*)class\s+([A-Za-z_]\w*)/);
    if (mClass) {
      const end = indentEnd(lines, i);
      const methods = [];
      for (let j = i + 1; j < end; j++) {
        const mm = lines[j].match(/^\s+def\s+([A-Za-z_]\w*)/);
        if (mm) methods.push(mm[1]);
      }
      const top = (mClass[1]?.length ?? 0) === 0;
      classes.push({ name: mClass[2], lineRange: [i + 1, end], exported: top, methods });
      if (top) exports2.push(mClass[2]);
      continue;
    }
    const mDef = line.match(/^(\s*)def\s+([A-Za-z_]\w*)/);
    if (mDef) {
      const top = (mDef[1]?.length ?? 0) === 0;
      functions.push({ name: mDef[2], lineRange: [i + 1, indentEnd(lines, i)], exported: top });
      if (top) exports2.push(mDef[2]);
    }
  }
  return finalize(lines, "python", functions, classes, imports, exports2);
}
function genericExported(lang, match) {
  const name = match[1];
  if (lang === "go") return /^[A-Z]/.test(name);
  const prefix = match[0].slice(0, match[0].lastIndexOf(name));
  return /\b(?:export|public)\b/.test(prefix) || /\bpub\b(?!\s*\()/.test(prefix);
}
function analyzeGeneric(lines, lang) {
  const functions = [];
  const classes = [];
  const imports = [];
  const exports2 = [];
  const reImp = /^\s*(?:import|use|#include|require_relative|require)\s+["'<]?([\w./:-]+)/;
  const reClass = /^\s*(?:pub\s+)?(?:public\s+|final\s+|abstract\s+|static\s+)*(?:class|struct|interface|enum|trait)\s+([A-Za-z_]\w*)/;
  const reFn = /^\s*(?:pub\s+|public\s+|private\s+|protected\s+|static\s+|async\s+|func\s+|fn\s+|def\s+)+?\s*([A-Za-z_]\w*)\s*\(/;
  const reGoFn = /^\s*func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*\(/;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const mImp = line.match(reImp);
    if (mImp) {
      imports.push({ source: mImp[1], specifiers: [] });
      continue;
    }
    const mClass = line.match(reClass);
    if (mClass) {
      classes.push({ name: mClass[1], lineRange: [i + 1, blockEnd(lines, i)], exported: genericExported(lang, mClass), methods: [] });
      continue;
    }
    const mGo = line.match(reGoFn);
    if (mGo) {
      functions.push({ name: mGo[1], lineRange: [i + 1, blockEnd(lines, i)], exported: genericExported(lang, mGo) });
      continue;
    }
    const mFn = line.match(reFn);
    if (mFn && !/\b(if|for|while|switch|return)\b/.test(mFn[1])) {
      functions.push({ name: mFn[1], lineRange: [i + 1, blockEnd(lines, i)], exported: genericExported(lang, mFn) });
    }
  }
  return finalize(lines, lang, functions, classes, imports, exports2);
}
function finalize(lines, language, functions, classes, imports, exports2) {
  const text = lines.join("\n");
  const loc = lines.filter((l) => l.trim() !== "").length;
  const branchCount = (text.match(BRANCH_KW) ?? []).length;
  return {
    language,
    loc,
    complexity: complexityScore(loc, branchCount),
    functions,
    classes,
    imports,
    exports: [...new Set(exports2)]
  };
}
function analyzeSource(filePath, content) {
  const lang = detectLanguage(filePath);
  const lines = content.split("\n");
  if (lang === "typescript" || lang === "javascript") return analyzeJsTs(lines, lang);
  if (lang === "python") return analyzePython(lines);
  if (["go", "rust", "java", "kotlin", "swift", "c", "cpp", "csharp", "php", "scala", "dart"].includes(lang)) {
    return analyzeGeneric(lines, lang);
  }
  return null;
}

// scripts/learn/content-analyze.ts
function headingSlug(rawText) {
  return rawText.trim().toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}
function extractDocCommentCandidates(repoRoot, codeRelPaths) {
  const results = [];
  for (const relPath2 of codeRelPaths) {
    const absPath = path20.join(repoRoot, relPath2);
    let content;
    try {
      content = fs15.readFileSync(absPath, "utf8");
    } catch {
      continue;
    }
    const lines = content.split("\n");
    let startIdx = -1;
    let endIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trimStart();
      if (startIdx === -1) {
        if (trimmed.startsWith("#!") || trimmed === "") continue;
        if (trimmed.startsWith("/**")) {
          startIdx = i;
          if (trimmed.includes("*/", 3)) {
            endIdx = i;
            break;
          }
        } else {
          break;
        }
      } else {
        if (trimmed.startsWith("*/") || trimmed.endsWith("*/")) {
          endIdx = i;
          break;
        }
      }
    }
    if (startIdx === -1 || endIdx === -1) continue;
    const bodyLines = lines.slice(startIdx, endIdx + 1).map((line) => {
      return line.replace(/^\s*\/\*\*\s?/, "").replace(/^\s*\*\/\s*$/, "").replace(/^\s*\*\s?/, "").trimEnd();
    });
    const rawText = bodyLines.filter((l) => l !== "").join("\n").trim();
    if (!rawText) continue;
    const startLine = startIdx + 1;
    const endLine = endIdx + 1;
    const anchor = `${relPath2}#L${startLine}-L${endLine}`;
    results.push({ relPath: relPath2, anchor, rawText });
  }
  return results;
}
function extractHeadingCandidates(repoRoot, docRelPaths) {
  const results = [];
  for (const relPath2 of docRelPaths) {
    const absPath = path20.join(repoRoot, relPath2);
    let content;
    try {
      content = fs15.readFileSync(absPath, "utf8");
    } catch {
      continue;
    }
    const headingRe = /^(#{1,6})\s+(.+)$/gm;
    let m;
    while ((m = headingRe.exec(content)) !== null) {
      const level = m[1].length;
      const text = m[2].trim();
      const slug = headingSlug(text);
      if (!slug) continue;
      const anchor = `${relPath2}#${slug}`;
      results.push({ relPath: relPath2, level, text, anchor });
    }
  }
  return results;
}
function extractClaimSections(repoRoot, docRelPaths) {
  const results = [];
  for (const relPath2 of docRelPaths) {
    const absPath = path20.join(repoRoot, relPath2);
    let content;
    try {
      content = fs15.readFileSync(absPath, "utf8");
    } catch {
      continue;
    }
    const lines = content.split("\n");
    let currentAnchor = null;
    let proseLines = [];
    const flushSection = () => {
      if (currentAnchor === null) return;
      const text = proseLines.join("\n").replace(/```[\s\S]*?```/g, "").trim();
      if (text) results.push({ relPath: relPath2, anchor: currentAnchor, text });
      proseLines = [];
    };
    for (const line of lines) {
      const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
      if (headingMatch) {
        flushSection();
        const text = headingMatch[2].trim();
        const slug = headingSlug(text);
        currentAnchor = slug ? `${relPath2}#${slug}` : null;
      } else {
        if (currentAnchor !== null) proseLines.push(line);
      }
    }
    flushSection();
  }
  return results;
}
function extractMermaidEntries(repoRoot, docRelPaths) {
  const results = [];
  for (const relPath2 of docRelPaths) {
    const absPath = path20.join(repoRoot, relPath2);
    let content;
    try {
      content = fs15.readFileSync(absPath, "utf8");
    } catch {
      continue;
    }
    const mermaidRe = /^```mermaid\s*\n([\s\S]*?)^```/gm;
    let m;
    let blockIndex = 0;
    while ((m = mermaidRe.exec(content)) !== null) {
      const anchor = `${relPath2}#mermaid-${blockIndex}`;
      const blockContent = m[1].trim();
      if (blockContent) {
        results.push({ anchor, content: blockContent });
        blockIndex++;
      }
    }
  }
  return results;
}
function extractFunctionIds(repoRoot, codeRelPaths) {
  const results = [];
  for (const relPath2 of codeRelPaths) {
    const absPath = path20.join(repoRoot, relPath2);
    let content;
    try {
      content = fs15.readFileSync(absPath, "utf8");
    } catch {
      continue;
    }
    const analysis = analyzeSource(relPath2, content);
    if (!analysis) continue;
    for (const fn of analysis.functions) {
      if (!fn.exported) continue;
      results.push(`function:${relPath2}:${fn.name}`);
    }
  }
  return results;
}
function buildContentClusters(codeRelPaths, functionIds, docSections, mermaidEntries) {
  const results = [];
  const seen = /* @__PURE__ */ new Set();
  const addCluster = (memberIds) => {
    if (memberIds.length < 2) return;
    const sorted = [...memberIds].sort();
    const key = sorted.join("|");
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ memberIds: sorted });
  };
  const funcNameToIds = /* @__PURE__ */ new Map();
  const funcIdToFileId = /* @__PURE__ */ new Map();
  for (const funcId of functionIds) {
    const parts = funcId.split(":");
    if (parts.length === 3) {
      const funcName = parts[2];
      const relPath2 = parts[1];
      const existing = funcNameToIds.get(funcName);
      if (existing) {
        existing.push(funcId);
      } else {
        funcNameToIds.set(funcName, [funcId]);
      }
      funcIdToFileId.set(funcId, `file:${relPath2}`);
    }
  }
  const funcNamePatterns = /* @__PURE__ */ new Map();
  for (const [funcName] of funcNameToIds) {
    const escaped = funcName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    funcNamePatterns.set(funcName, new RegExp(`\\b${escaped}\\b`));
  }
  for (const relPath2 of codeRelPaths) {
    const fileId = `file:${relPath2}`;
    const prefix = `function:${relPath2}:`;
    const fileFunctionIds = functionIds.filter((id2) => id2.startsWith(prefix));
    if (fileFunctionIds.length > 0) {
      addCluster([fileId, ...fileFunctionIds]);
    }
  }
  for (const section of docSections) {
    const fileIdsMentioned = /* @__PURE__ */ new Set();
    for (const [funcName, funcIds] of funcNameToIds) {
      if (funcNamePatterns.get(funcName).test(section.text)) {
        for (const funcId of funcIds) {
          const fileId = funcIdToFileId.get(funcId);
          if (fileId) fileIdsMentioned.add(fileId);
        }
      }
    }
    if (fileIdsMentioned.size >= 2) {
      addCluster([...fileIdsMentioned]);
    }
  }
  for (const entry of mermaidEntries) {
    const diagramId = `diagram:${entry.anchor}`;
    const fileIdsMentioned = /* @__PURE__ */ new Set();
    let firstFuncId = null;
    for (const [funcName, funcIds] of funcNameToIds) {
      if (funcNamePatterns.get(funcName).test(entry.content)) {
        if (firstFuncId === null) firstFuncId = funcIds[0];
        for (const funcId of funcIds) {
          const fileId = funcIdToFileId.get(funcId);
          if (fileId) fileIdsMentioned.add(fileId);
        }
      }
    }
    if (firstFuncId !== null) {
      addCluster([diagramId, firstFuncId]);
    }
    if (fileIdsMentioned.size >= 2) {
      addCluster([...fileIdsMentioned]);
    }
  }
  return results;
}
function buildConceptNode(anchor, name, confidence = "high") {
  return {
    id: makeConceptId(anchor, name),
    type: "concept",
    name,
    category: "concept",
    source_refs: [anchor],
    confidence
  };
}
function buildClaimNode(anchor, text, confidence = "high") {
  return {
    id: makeClaimId(anchor, text),
    type: "claim",
    name: text,
    category: "claim",
    source_refs: [anchor],
    confidence
  };
}
function buildEntityNode(name, anchor, confidence = "high") {
  return {
    id: makeEntityId(name),
    type: "entity",
    name,
    category: "definition",
    source_refs: [anchor],
    confidence
  };
}
async function analyzeContent(repoRoot, codeRelPaths, docRelPaths, opts) {
  if (!opts?.proposeConcepts && !opts?.proposeClaimsAndEntities) {
    throw new Error(
      "K1 analyzeContent requires at least one LLM adapter. Inject ProposeConceptsFn and/or ProposeClaimsAndEntitiesFn via ContentAnalyzeOptions. In tests, inject an oracle-backed mock. In production, inject the real LLM adapter (wired at L6)."
    );
  }
  const functionIds = extractFunctionIds(repoRoot, codeRelPaths);
  const mermaidEntries = extractMermaidEntries(repoRoot, docRelPaths);
  const claimSections = extractClaimSections(repoRoot, docRelPaths);
  const clusters = buildContentClusters(codeRelPaths, functionIds, claimSections, mermaidEntries);
  const nodeMap2 = /* @__PURE__ */ new Map();
  const addNode = (n) => {
    if (!nodeMap2.has(n.id)) nodeMap2.set(n.id, n);
  };
  if (opts?.proposeConcepts) {
    const docCommentCandidates = extractDocCommentCandidates(repoRoot, codeRelPaths);
    const conceptProposals = await opts.proposeConcepts(docCommentCandidates);
    for (const p of conceptProposals) {
      if (!p.anchor || !p.name) continue;
      if (!resolveAnchor(repoRoot, p.anchor)) continue;
      addNode(buildConceptNode(p.anchor, p.name, p.confidence ?? "high"));
    }
  }
  if (opts?.proposeClaimsAndEntities) {
    const headingCandidates = extractHeadingCandidates(repoRoot, docRelPaths);
    const { claims, entities } = await opts.proposeClaimsAndEntities(
      claimSections,
      headingCandidates
    );
    for (const c of claims) {
      if (!c.anchor || !c.text) continue;
      if (!resolveAnchor(repoRoot, c.anchor)) continue;
      addNode(buildClaimNode(c.anchor, c.text, c.confidence ?? "high"));
    }
    for (const e of entities) {
      if (!e.name || !e.anchor) continue;
      if (!resolveAnchor(repoRoot, e.anchor)) continue;
      addNode(buildEntityNode(e.name, e.anchor, e.confidence ?? "high"));
    }
  }
  return {
    nodes: [...nodeMap2.values()],
    edges: [],
    clusters
  };
}
if (require.main === module && /^content-analyze\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  const argv = process.argv.slice(2);
  if (argv.length < 1) {
    process.stderr.write(
      "Usage: npx tsx content-analyze.ts <repoRoot> [--code ...] [--docs ...]\n"
    );
    process.exit(1);
  }
  process.stderr.write(
    "[content-analyze] K1 stage loaded. Run via the K-tier pipeline or in tests.\n"
  );
}

// scripts/learn/diagram-analyze.ts
var fs16 = __toESM(require("fs"));
var path21 = __toESM(require("path"));
init_schema();
function extractMermaidBlocks(markdownContent) {
  const blocks = [];
  const fenceRe = /```mermaid[^\n]*\n([\s\S]*?)```/g;
  let m;
  while ((m = fenceRe.exec(markdownContent)) !== null) {
    blocks.push(m[1]);
  }
  return blocks;
}
function extractMermaidNodeId(token) {
  const t = token.trim();
  const quotedMatch = t.match(/^"([^"]+)"/);
  if (quotedMatch) return quotedMatch[1];
  const bareMatch = t.match(/^([A-Za-z0-9_][A-Za-z0-9_-]*)/);
  return bareMatch ? bareMatch[1] : null;
}
function parseMermaidBlock(blockBody) {
  const nodeSet = /* @__PURE__ */ new Set();
  const edges = [];
  const lines = blockBody.split("\n");
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("%%") || line.startsWith("//")) continue;
    if (/^(?:sub)?graph\b/i.test(line) || /^flowchart\b/i.test(line)) continue;
    if (line === "end") continue;
    if (/^(?:style|classDef|class|linkStyle|direction)\b/i.test(line)) continue;
    const normalized = line.replace(/\|[^|]*\|/g, "");
    const edgeMatch = normalized.match(
      /^(.+?)\s*(?:-->|---|==>|-\.->|--o|--x|o--|x--)\s*(.+)$/
    );
    if (edgeMatch) {
      const from = extractMermaidNodeId(edgeMatch[1]);
      const to = extractMermaidNodeId(edgeMatch[2]);
      if (from && to) {
        nodeSet.add(from);
        nodeSet.add(to);
        edges.push({ from, to });
        continue;
      }
    }
    const standaloneMatch = line.match(
      /^(?:"([^"]+)"|([A-Za-z0-9_][A-Za-z0-9_-]*))(?:\[[^\]]*\]|\([^)]*\)|\{[^}]*\})?$/
    );
    if (standaloneMatch) {
      nodeSet.add(standaloneMatch[1] ?? standaloneMatch[2]);
    }
  }
  return { nodes: Array.from(nodeSet), edges };
}
function parseSvgFile(content) {
  const titleMatch = content.match(
    /<(?:\w+:)?title(?:\s[^>]*)?>([^<]*)<\/(?:\w+:)?title>/i
  );
  const title = titleMatch ? titleMatch[1].trim() || void 0 : void 0;
  const textRe = /<(?:\w+:)?text\b[^>]*>([\s\S]*?)<\/(?:\w+:)?text>/gi;
  const labels = [];
  let tm;
  while ((tm = textRe.exec(content)) !== null) {
    const raw = tm[1].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (raw) labels.push(raw);
  }
  const idRe = /\bid=["']([^"']+)["']/g;
  const elementIds = [];
  let im;
  while ((im = idRe.exec(content)) !== null) {
    if (im[1]) elementIds.push(im[1]);
  }
  return { title, labels, elementIds };
}
function makeDiagramName(relPath2, kind) {
  const base = path21.basename(relPath2, path21.extname(relPath2));
  const title = base.charAt(0).toUpperCase() + base.slice(1);
  return kind === "mermaid" ? `${title} flow (mermaid)` : `${title} (svg)`;
}
function analyzeDiagrams(repoRoot, relFilePaths) {
  const nodes = [];
  for (const relPath2 of relFilePaths) {
    const absPath = path21.resolve(repoRoot, relPath2);
    let content;
    try {
      if (!fs16.existsSync(absPath)) continue;
      content = fs16.readFileSync(absPath, "utf8");
    } catch {
      continue;
    }
    const ext = relPath2.toLowerCase();
    if (ext.endsWith(".svg")) {
      const anchor = `${relPath2}#svg`;
      const { title, labels, elementIds } = parseSvgFile(content);
      const node = {
        id: makeDiagramId(anchor),
        type: "diagram",
        name: makeDiagramName(relPath2, "svg"),
        source_refs: [anchor],
        confidence: "high",
        category: "diagram",
        svg_title: title,
        svg_labels: labels,
        svg_element_ids: elementIds
        // svg_description intentionally omitted — LLM-judged field (SC-9)
      };
      nodes.push(node);
    } else if (ext.endsWith(".md") || ext.endsWith(".mdx")) {
      const blocks = extractMermaidBlocks(content);
      for (let idx = 0; idx < blocks.length; idx++) {
        const anchor = `${relPath2}#mermaid-${idx}`;
        const { nodes: mNodes, edges: mEdges } = parseMermaidBlock(blocks[idx]);
        const node = {
          id: makeDiagramId(anchor),
          type: "diagram",
          name: makeDiagramName(relPath2, "mermaid"),
          source_refs: [anchor],
          confidence: "high",
          category: "diagram",
          mermaid_nodes: mNodes,
          mermaid_edges: mEdges
        };
        nodes.push(node);
      }
    }
  }
  return { nodes, edges: [] };
}
if (require.main === module && /^diagram-analyze\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  const argv = process.argv.slice(2);
  const repoRoot = argv[0];
  if (!repoRoot) {
    process.stderr.write(
      "Usage: npx tsx diagram-analyze.ts <repoRoot> [--files relPath1 ...]\n"
    );
    process.exit(1);
  }
  const filesIdx = argv.indexOf("--files");
  const relPaths = filesIdx >= 0 ? argv.slice(filesIdx + 1) : [];
  const result2 = analyzeDiagrams(repoRoot, relPaths);
  process.stdout.write(JSON.stringify(result2, null, 2) + "\n");
}

// scripts/learn/wiki-index.ts
var fs17 = __toESM(require("fs"));
var path22 = __toESM(require("path"));
init_schema();
init_state();
function headingSlug2(raw) {
  return raw.trim().toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}
function extractH1(content) {
  const match = content.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : "";
}
function extractHeadings(content) {
  const re = /^#{1,6}\s+(.+)$/gm;
  const result2 = [];
  let m;
  while ((m = re.exec(content)) !== null) {
    result2.push(m[1].trim());
  }
  return result2;
}
function extractWikilinks(content) {
  const re = /\[\[([^\]]+)\]\]/g;
  const seen = /* @__PURE__ */ new Set();
  let m;
  while ((m = re.exec(content)) !== null) {
    const target = m[1].trim();
    seen.add(target);
  }
  return [...seen];
}
var EXCLUDED_WIKI_NAMES = /* @__PURE__ */ new Set([
  "README.md",
  "CHANGELOG.md",
  "CONTRIBUTING.md",
  "LICENSE.md"
]);
function collectWikiPageRelpaths(wikiDir) {
  const results = [];
  function walk(current, rel3) {
    let entries;
    try {
      entries = fs17.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const name = entry.name;
      if (name.startsWith(".")) continue;
      const relChild = rel3 ? `${rel3}/${name}` : name;
      if (entry.isDirectory()) {
        walk(path22.join(current, name), relChild);
      } else if (entry.isFile() && name.toLowerCase().endsWith(".md")) {
        if (!EXCLUDED_WIKI_NAMES.has(name)) {
          results.push(relChild);
        }
      }
    }
  }
  walk(wikiDir, "");
  return results.sort();
}
function toPosixRel(p) {
  return p.split(path22.sep).join("/");
}
function buildBasenameMapFromList(relpaths) {
  const map = /* @__PURE__ */ new Map();
  for (const relpath of relpaths) {
    const basename18 = path22.basename(relpath, path22.extname(relpath));
    if (!map.has(basename18)) {
      map.set(basename18, relpath);
    }
  }
  return map;
}
function buildBasenameMap(relpaths) {
  return buildBasenameMapFromList(relpaths);
}
var defaultClassifier = async (pages) => {
  const result2 = /* @__PURE__ */ new Map();
  for (const page of pages) {
    result2.set(page.id, { category: "note", importance: "low", labels: [] });
  }
  return result2;
};
async function indexWiki(wikiDir, opts) {
  const classifier = opts?.classifier ?? defaultClassifier;
  const relBase = opts?.repoRoot !== void 0 ? toPosixRel(path22.relative(opts.repoRoot, wikiDir)) : "";
  const toRepoRel = (fileRel) => relBase ? `${relBase}/${fileRel}` : fileRel;
  const fileRelpaths = collectWikiPageRelpaths(wikiDir);
  const pageDescriptors = [];
  for (const fileRel of fileRelpaths) {
    const absPath = path22.join(wikiDir, fileRel);
    let content;
    try {
      content = fs17.readFileSync(absPath, "utf8");
    } catch {
      continue;
    }
    const repoRel = toRepoRel(fileRel);
    const h1 = extractH1(content);
    const headings = extractHeadings(content);
    const wikilinks = extractWikilinks(content);
    const id2 = makeWikiPageId(repoRel);
    pageDescriptors.push({ id: id2, relpath: repoRel, name: h1, headings, content, wikilinks });
  }
  const classifications = await classifier(pageDescriptors);
  const basenameMap = buildBasenameMap(pageDescriptors.map((d) => d.relpath));
  const nodes = [];
  const edges = [];
  const suppressed = [];
  for (const desc of pageDescriptors) {
    const cls = classifications.get(desc.id);
    if (!cls) {
      suppressed.push({
        id: desc.id,
        source_ref: desc.relpath,
        reason: "classifier returned no judgment for this page id (unclassified)",
        stage: "wiki-index-unclassified"
      });
      continue;
    }
    const anchor = desc.name ? `${desc.relpath}#${headingSlug2(desc.name)}` : desc.relpath;
    const node = {
      id: desc.id,
      type: "wiki_page",
      name: desc.name || path22.basename(desc.relpath, ".md"),
      source_refs: [anchor],
      confidence: "high",
      category: cls.category,
      importance: cls.importance,
      labels: cls.labels
    };
    nodes.push(node);
    const emittedTargets = /* @__PURE__ */ new Set();
    for (const basename18 of desc.wikilinks) {
      const targetRelpath = basenameMap.get(basename18);
      if (!targetRelpath) continue;
      const targetId = makeWikiPageId(targetRelpath);
      if (emittedTargets.has(targetId)) continue;
      emittedTargets.add(targetId);
      const edge = {
        source: desc.id,
        target: targetId,
        type: "related",
        direction: "out",
        weight: 1
      };
      edges.push(edge);
    }
  }
  return { nodes, edges, suppressed };
}
if (require.main === module && /^wiki-index\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const argv = process.argv.slice(2);
  const wikiDir = argv[0];
  if (!wikiDir || wikiDir.startsWith("--")) {
    process.stderr.write(
      "Usage: npx tsx wiki-index.ts <wikiDir> [--cwd <repoRoot>] [--print]\n"
    );
    process.exit(1);
  }
  const cwdIdx = argv.indexOf("--cwd");
  const cwdArg = cwdIdx >= 0 ? argv[cwdIdx + 1] : void 0;
  const repoRoot = path22.resolve(cwdArg ?? process.cwd());
  const absWikiDir = path22.resolve(repoRoot, wikiDir);
  indexWiki(absWikiDir, { repoRoot }).then(({ nodes, edges }) => {
    const wikiPages = nodes.filter((n) => n.type === "wiki_page");
    const related = edges.filter((e) => e.type === "related");
    process.stderr.write(
      `[wiki-index] ${wikiPages.length} wiki_page nodes \xB7 ${related.length} related edges
`
    );
    if (argv.includes("--print")) {
      process.stdout.write(JSON.stringify({ nodes, edges }, null, 2) + "\n");
    } else {
      process.stdout.write(`wiki_pages=${wikiPages.length} related_edges=${related.length}
`);
    }
  }).catch((err) => {
    process.stderr.write(`[wiki-index] ERROR: ${err}
`);
    process.exit(1);
  });
}

// src/domains/knowledge/publish/source-basis.ts
var crypto6 = __toESM(require("node:crypto"));
var import_node_child_process2 = require("node:child_process");
var fs18 = __toESM(require("node:fs"));
var path23 = __toESM(require("node:path"));
function canonicalJson2(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("canonicalJson: non-finite number");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson2).join(",")}]`;
  if (typeof value === "object") {
    const obj = value;
    const keys = Object.keys(obj).filter((k) => obj[k] !== void 0).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson2(obj[k])}`).join(",")}}`;
  }
  throw new Error(`canonicalJson: unsupported ${typeof value}`);
}
function basisDigest(value) {
  return `sha256:${crypto6.createHash("sha256").update(canonicalJson2(value), "utf8").digest("hex")}`;
}
function bytesDigest(bytes) {
  return `sha256:${crypto6.createHash("sha256").update(bytes).digest("hex")}`;
}
function realRoot2(root) {
  try {
    return fs18.realpathSync(root);
  } catch {
    return path23.resolve(root);
  }
}
function sourceWorktreeId(root) {
  return `worktree-${crypto6.createHash("sha256").update(realRoot2(root), "utf8").digest("hex").slice(0, 32)}`;
}
function git(cwd, args) {
  try {
    return (0, import_node_child_process2.execFileSync)("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}
function resolveSourceWorktreeRoot(cwd) {
  const top = git(cwd, ["rev-parse", "--show-toplevel"])?.trim();
  return realRoot2(top ? top : cwd);
}
var OID = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
function probeWorktree(cwd) {
  const lines = git(cwd, ["rev-parse", "--show-toplevel", "HEAD", "HEAD^{tree}"])?.split("\n");
  if (lines && lines.length === 4 && lines[3] === "" && lines[0] && OID.test(lines[1]) && OID.test(lines[2])) {
    return { root: realRoot2(lines[0]), commit: lines[1], tree: lines[2] };
  }
  const root = resolveSourceWorktreeRoot(cwd);
  const commit = git(root, ["rev-parse", "--verify", "-q", "HEAD"])?.trim() || null;
  const tree = commit ? git(root, ["rev-parse", `${commit}^{tree}`])?.trim() || null : null;
  return { root, commit, tree };
}
function readWorktreeEntry(root, rel3) {
  if (path23.isAbsolute(rel3) || rel3.includes("\\")) return { kind: "refused" };
  const segs = rel3.split("/");
  if (segs.some((seg) => seg === "" || seg === "." || seg === "..")) return { kind: "refused" };
  let cur = root;
  for (let i = 0; i < segs.length; i++) {
    cur = path23.join(cur, segs[i]);
    let st;
    try {
      st = fs18.lstatSync(cur);
    } catch {
      return { kind: "absent" };
    }
    const last = i === segs.length - 1;
    if (st.isSymbolicLink()) return last ? { kind: "symlink", target: fs18.readlinkSync(cur) } : { kind: "refused" };
    if (!last && !st.isDirectory()) return { kind: "absent" };
    if (last) return st.isFile() ? { kind: "file", bytes: fs18.readFileSync(cur) } : { kind: "refused" };
  }
  return { kind: "refused" };
}
function readContainedFile(root, rel3) {
  const e = readWorktreeEntry(root, rel3);
  return e.kind === "file" ? e.bytes : null;
}
function gitBlobOid(e, algo) {
  const body = e.kind === "file" ? e.bytes : e.kind === "symlink" ? Buffer.from(e.target, "utf8") : null;
  if (!body) return null;
  const oid = crypto6.createHash(algo).update(`blob ${body.length}\0`).update(body).digest("hex");
  return { mode: e.kind === "symlink" ? "link" : "blob", oid };
}
var headEntriesCache = /* @__PURE__ */ new Map();
var HEAD_ENTRIES_CACHE_MAX = 8;
function headEntries(root, commit) {
  if (!commit) return /* @__PURE__ */ new Map();
  const key = `${root}\0${commit}`;
  const hit = headEntriesCache.get(key);
  if (hit) return hit;
  const map = /* @__PURE__ */ new Map();
  const out = git(root, ["ls-tree", "-r", "-z", "--full-tree", commit]);
  if (out === null) return map;
  for (const rec of out.split("\0")) {
    const tab = rec.indexOf("	");
    if (tab < 0) continue;
    const p = rec.slice(tab + 1);
    const [mode, , oid] = rec.slice(0, tab).split(" ");
    map.set(p, { mode: mode === "120000" ? "link" : mode.startsWith("100") ? "blob" : "other", oid });
  }
  if (headEntriesCache.size >= HEAD_ENTRIES_CACHE_MAX) headEntriesCache.delete(headEntriesCache.keys().next().value);
  headEntriesCache.set(key, map);
  return map;
}
var BasisDeadlineExceeded = class extends Error {
  constructor() {
    super("source basis: time budget exceeded");
    this.name = "BasisDeadlineExceeded";
  }
};
function computeSourceBasis(input) {
  const { root, commit, tree: treeOid } = input.probe ?? probeWorktree(input.sourceRoot);
  const algo = commit?.length === 64 ? "sha256" : "sha1";
  const head = headEntries(root, commit);
  const overdue = input.deadline === void 0 ? () => false : () => Date.now() >= input.deadline;
  const inventory = [];
  const dirty = [];
  for (const rel3 of [...new Set(input.files)].sort()) {
    if (overdue()) throw new BasisDeadlineExceeded();
    const e = readWorktreeEntry(root, rel3);
    if (e.kind !== "file") continue;
    const sha3 = bytesDigest(e.bytes);
    inventory.push({ path: rel3, sha256: sha3 });
    const h = head.get(rel3);
    const w = gitBlobOid(e, algo);
    if (!h || h.mode !== w.mode || h.oid !== w.oid) dirty.push({ path: rel3, sha256: sha3 });
  }
  const scanned = new Set(inventory.map((e) => e.path));
  for (const rel3 of head.keys()) {
    if (scanned.has(rel3) || !input.inScope(rel3)) continue;
    const kind = readWorktreeEntry(root, rel3).kind;
    if (kind === "absent" || kind === "refused") dirty.push({ path: rel3, sha256: null });
  }
  dirty.sort((x, y) => x.path < y.path ? -1 : x.path > y.path ? 1 : 0);
  const resolverUnresolved = [...new Set(input.resolverUnresolved ?? [])].sort();
  const resolverInputs = {};
  for (const rel3 of [...new Set(input.resolverInputs ?? [])].sort()) {
    const e = readWorktreeEntry(root, rel3);
    resolverInputs[rel3] = e.kind === "file" ? bytesDigest(e.bytes) : null;
  }
  if (overdue()) throw new BasisDeadlineExceeded();
  const basis = {
    commit,
    tree: basisDigest({ git_tree: treeOid }),
    dirty_blob_manifest: basisDigest(dirty),
    file_inventory: basisDigest(inventory),
    resolver_policy: basisDigest({ policy: input.resolverPolicy, inputs: resolverInputs, unresolved: resolverUnresolved }),
    scan_policy: basisDigest(input.scanPolicy),
    source_worktree_id: sourceWorktreeId(root)
  };
  return { source_root: root, basis, source_basis_hash: basisDigest(basis), inventory, dirty, resolver_unresolved: resolverUnresolved };
}
function freshnessFor(published, observed) {
  if (!observed) return "unknown";
  if (basisDigest(published.basis) !== published.source_basis_hash) return "unknown";
  if (basisDigest(observed.basis) !== observed.source_basis_hash) return "unknown";
  if (published.basis.source_worktree_id !== observed.basis.source_worktree_id) return "unknown";
  if (published.resolver_unresolved?.length || observed.resolver_unresolved?.length) return "unknown";
  return published.source_basis_hash === observed.source_basis_hash ? "current_for_basis" : "stale";
}

// scripts/learn/lib/ignore.ts
var DEFAULT_IGNORE_PATTERNS = Object.freeze([
  "node_modules/",
  ".git/",
  "vendor/",
  "venv/",
  ".venv/",
  "__pycache__/",
  // Guild derived-index dir is never itself indexed (derived, rebuildable).
  // Any external/forked plugin's dotfolder is excluded by the user's
  // .guildignore, not hardcoded here (keeps the engine free of external refs).
  ".guild/",
  "dist/",
  "build/",
  "out/",
  "coverage/",
  ".next/",
  ".cache/",
  ".turbo/",
  "target/",
  "obj/",
  // Generated module-resource mirrors (src/modules/<id>/resources/**) are
  // byte-for-byte copies of first-party source (scripts/**, hooks/**) produced by
  // sync:module-resources for host packaging — exactly like dist/. Indexing them
  // duplicates every mirrored node (~31% of the graph) and makes each source file
  // look like it has an exact clone. Exclude the generated tree; the canonical
  // source is indexed from its real path.
  "src/modules/*/resources/",
  // Test directories and fixtures are not first-party knowledge — they must be
  // excluded from the cost-gate corpus AND from knowledge discovery so the two
  // share one policy (L13-fix BLOCKER 2 / L17 residual). Without `tests/` the
  // L12 re-run produced 43 nodes sourced from plugin tests/ (boundary, evolve,
  // shadow, wiki-lint READMEs + workspace/_fixtures.ts). These dir patterns use
  // trailing-slash (dirOnly) matching — same as fixtures/ — so they prune whole
  // subtrees, not just files with those names.
  "tests/",
  "test/",
  "__tests__/",
  "fixtures/",
  "testdata/",
  "__fixtures__/",
  "*.lock",
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "*.png",
  "*.jpg",
  "*.jpeg",
  "*.gif",
  "*.svg",
  "*.ico",
  "*.woff",
  "*.woff2",
  "*.ttf",
  "*.eot",
  "*.mp3",
  "*.mp4",
  "*.pdf",
  "*.zip",
  "*.tar",
  "*.gz",
  "*.min.js",
  "*.min.css",
  "*.map",
  "*.generated.*",
  ".idea/",
  ".vscode/",
  "LICENSE",
  ".gitignore",
  ".editorconfig",
  ".prettierrc",
  ".eslintrc*",
  "*.log"
]);
function globToRegExp(pattern) {
  let p = pattern;
  const dirOnly = p.endsWith("/");
  if (dirOnly) p = p.slice(0, -1);
  const anchored = p.startsWith("/");
  if (anchored) p = p.slice(1);
  const hasSlash = p.includes("/");
  let re = "";
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === "*") {
      if (p[i + 1] === "*") {
        re += "(?:.*)";
        i++;
        if (p[i + 1] === "/") i++;
      } else {
        re += "[^/]*";
      }
    } else if (c === "?") {
      re += "[^/]";
    } else if ("\\^$.|+()[]{}".includes(c)) {
      re += "\\" + c;
    } else {
      re += c;
    }
  }
  let body;
  if (hasSlash || anchored) {
    body = "^" + re + (dirOnly ? "(?:/.*)?$" : "(?:/.*)?$");
  } else {
    body = "(?:^|/)" + re + (dirOnly ? "(?:/.*)?$" : "(?:/.*)?$");
  }
  return { source: body, dirOnly };
}
function compile(patterns) {
  const rules = [];
  for (const raw of patterns) {
    const line = raw.replace(/\r$/, "");
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    let body = trimmed;
    const negated = body.startsWith("!");
    if (negated) body = body.slice(1);
    const { source, dirOnly } = globToRegExp(body);
    rules.push({ re: new RegExp(source), negated, dirOnly });
  }
  return rules;
}
function createIgnoreFilter(projectRoot) {
  const patterns = [...DEFAULT_IGNORE_PATTERNS];
  const rootIgnore = readContainedFile(projectRoot, ".guildignore");
  if (rootIgnore) {
    patterns.push(...rootIgnore.toString("utf-8").split("\n"));
  }
  const rules = compile(patterns);
  return {
    isIgnored(relativePath) {
      const rel3 = relativePath.replace(/\\/g, "/").replace(/^\.\//, "");
      let ignored = false;
      for (const rule of rules) {
        if (rule.re.test(rel3)) ignored = !rule.negated;
      }
      return ignored;
    }
  };
}

// scripts/learn/lib/walk.ts
var fs19 = __toESM(require("fs"));
var path24 = __toESM(require("path"));
init_state();
function registeredSubGuildPaths(repoRoot) {
  const out = /* @__PURE__ */ new Set();
  let manifest;
  try {
    manifest = JSON.parse(fs19.readFileSync(path24.join(durableGuildDir(repoRoot), "workspace.json"), "utf8"));
  } catch {
    return out;
  }
  if (manifest === null || typeof manifest !== "object" || manifest.is_workspace !== true || !Array.isArray(manifest.sub_guilds)) return out;
  for (const sg of manifest.sub_guilds) {
    const p = sg?.path;
    if (typeof p === "string" && p !== "" && p !== "." && p !== ".." && !/[\\/]/.test(p)) out.add(p);
  }
  return out;
}
function walkRepo(repoRoot, maxFiles = 2e4) {
  const filter = createIgnoreFilter(repoRoot);
  const subGuilds = registeredSubGuildPaths(repoRoot);
  const out = [];
  let truncated = false;
  const unreadable = [];
  const unsupported = [];
  const visit = (absDir) => {
    if (truncated) return;
    let entries;
    try {
      entries = fs19.readdirSync(absDir, { withFileTypes: true });
    } catch {
      unreadable.push(path24.relative(repoRoot, absDir).replace(/\\/g, "/"));
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const abs = path24.join(absDir, e.name);
      if (path24.sep === "/" && e.name.includes("\\") || e.name.includes("\uFFFD")) {
        unsupported.push(path24.relative(repoRoot, abs));
        continue;
      }
      const rel3 = path24.relative(repoRoot, abs).replace(/\\/g, "/");
      if (e.isDirectory()) {
        if (subGuilds.has(rel3)) continue;
        if (filter.isIgnored(rel3) || filter.isIgnored(rel3 + "/")) continue;
        visit(abs);
      } else if (e.isFile()) {
        if (filter.isIgnored(rel3)) continue;
        if (out.length >= maxFiles) {
          truncated = true;
          return;
        }
        out.push(rel3);
      }
    }
  };
  visit(repoRoot);
  out.sort();
  return { files: out, filter, truncated, unreadable: unreadable.sort(), unsupported: unsupported.sort() };
}

// scripts/learn/lib/git.ts
var import_child_process = require("child_process");
function git2(cwd, args) {
  return (0, import_child_process.execFileSync)("git", args, { cwd, encoding: "utf-8" }).trim();
}
function headSha(cwd) {
  try {
    return git2(cwd, ["rev-parse", "HEAD"]);
  } catch {
    return "unknown";
  }
}

// scripts/learn/taxonomy-build.ts
var fs20 = __toESM(require("fs"));
init_schema();
function slugifyTopicName(name) {
  return name.toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}
function deriveDomainId(name) {
  return `domain:${slugifyTopicName(name)}`;
}
function deriveTopicPath(topicId, parentMap, nameMap) {
  const segments = [];
  let current = topicId;
  const visited = /* @__PURE__ */ new Set();
  while (current !== null) {
    if (visited.has(current)) break;
    visited.add(current);
    const name = nameMap.get(current);
    if (name) segments.unshift(slugifyTopicName(name));
    current = parentMap.get(current) ?? null;
  }
  return segments;
}
function collectTopicInputs(clusters) {
  const seen = /* @__PURE__ */ new Set();
  const results = [];
  for (const cluster of clusters) {
    const topicId = makeTopicId(cluster.memberIds);
    if (seen.has(topicId)) continue;
    seen.add(topicId);
    results.push({ topicId, memberIds: [...cluster.memberIds] });
  }
  return results;
}
function addHubTopics(clusters, baseInputs) {
  const funcRefCount = /* @__PURE__ */ new Map();
  for (const cluster of clusters) {
    for (const memberId of cluster.memberIds) {
      if (memberId.startsWith("function:")) {
        funcRefCount.set(memberId, (funcRefCount.get(memberId) ?? 0) + 1);
      }
    }
  }
  const existingIds = new Set(baseInputs.map((t) => t.topicId));
  const hubs = [];
  for (const [funcId, count] of funcRefCount) {
    if (count >= 2) {
      const memberIds = [funcId];
      const topicId = makeTopicId(memberIds);
      if (!existingIds.has(topicId)) {
        hubs.push({ topicId, memberIds });
        existingIds.add(topicId);
      }
    }
  }
  return [...baseInputs, ...hubs];
}
function validateAcyclicity(parentMap) {
  for (const [startId] of parentMap) {
    const visited = /* @__PURE__ */ new Set();
    let current = startId;
    while (current !== null) {
      if (visited.has(current)) {
        throw new Error(
          `K4 taxonomy-build: subtopic_of cycle detected involving topic "${current}". The parent assignment creates a cycle \u2014 all subtopic_of edges must form an acyclic tree.`
        );
      }
      visited.add(current);
      current = parentMap.get(current) ?? null;
    }
  }
}
function foldSubThreshold(proposals, minTopicImportance) {
  const parentMap = new Map(
    proposals.map((p) => [p.topicId, p.parentTopicId])
  );
  const subThreshold = new Set(
    proposals.filter((p) => p.importanceScore < minTopicImportance).map((p) => p.topicId)
  );
  const resolveParent = (topicId) => {
    let current = parentMap.get(topicId) ?? null;
    while (current !== null && subThreshold.has(current)) {
      current = parentMap.get(current) ?? null;
    }
    return current;
  };
  return proposals.filter((p) => !subThreshold.has(p.topicId)).map((p) => ({
    ...p,
    parentTopicId: resolveParent(p.topicId)
  }));
}
function getTopLevelDirs(repoRoot) {
  try {
    return fs20.readdirSync(repoRoot, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith(".")).map((e) => e.name);
  } catch {
    return [];
  }
}
var STRUCTURAL_DIR_EXPANSIONS = {
  src: ["source"],
  lib: ["library", "libraries"],
  pkg: ["package", "packages"]
};
function isForbiddenDomainName(domainSlug, topLevelDirs) {
  const domainTokens = domainSlug.split("-");
  for (const dir of topLevelDirs) {
    const dirSlug = dir.toLowerCase().replace(/[^a-z0-9]/g, "");
    const dirSingular = dirSlug.endsWith("s") && dirSlug.length > 2 ? dirSlug.slice(0, -1) : dirSlug;
    const dirForms = /* @__PURE__ */ new Set([
      dirSlug,
      dirSingular,
      ...STRUCTURAL_DIR_EXPANSIONS[dirSlug] ?? []
    ]);
    for (const form of dirForms) {
      if (domainSlug === form) return true;
      if (domainTokens.includes(form)) return true;
    }
  }
  return false;
}
function getDepth(topicId, parentMap, cache) {
  const cached = cache.get(topicId);
  if (cached !== void 0) return cached;
  const parent = parentMap.get(topicId) ?? null;
  const depth = parent === null ? 0 : 1 + getDepth(parent, parentMap, cache);
  cache.set(topicId, depth);
  return depth;
}
function importanceLabel(score) {
  if (score >= 0.8) return "high";
  if (score >= 0.5) return "medium";
  return "low";
}
async function buildTaxonomy(repoRoot, clusters, opts) {
  if (!opts?.proposeTaxonomy) {
    throw new Error(
      "K4 buildTaxonomy: requires proposeTaxonomy LLM adapter. Inject a ProposeTaxonomyFn via TaxonomyBuildOptions.proposeTaxonomy. In tests, inject an oracle-backed mock; in production, inject the real LLM adapter."
    );
  }
  const maxDepth = opts.maxDepth ?? KNOWLEDGE_CONFIG_DEFAULTS.maxDepth;
  const maxBranching = opts.maxBranching ?? KNOWLEDGE_CONFIG_DEFAULTS.maxBranching;
  const minTopicImportance = opts.minTopicImportance ?? KNOWLEDGE_CONFIG_DEFAULTS.minTopicImportance;
  const baseInputs = collectTopicInputs(clusters);
  const topicInputs = addHubTopics(clusters, baseInputs);
  const topLevelDirs = getTopLevelDirs(repoRoot);
  const { topicProposals: rawProposals, domainProposals } = await opts.proposeTaxonomy(topicInputs, { forbiddenDomainNames: topLevelDirs });
  const validTopicIds = new Set(topicInputs.map((t) => t.topicId));
  const validProposals = rawProposals.filter(
    (p) => validTopicIds.has(p.topicId) && p.sourceRef && resolveAnchor(repoRoot, p.sourceRef)
  );
  const keptProposals = foldSubThreshold(validProposals, minTopicImportance);
  const keptIds = new Set(keptProposals.map((p) => p.topicId));
  const parentMap = /* @__PURE__ */ new Map();
  const nameMap = /* @__PURE__ */ new Map();
  for (const p of keptProposals) {
    const parent = p.parentTopicId !== null && keptIds.has(p.parentTopicId) ? p.parentTopicId : null;
    parentMap.set(p.topicId, parent);
    nameMap.set(p.topicId, p.name);
  }
  validateAcyclicity(parentMap);
  const depthCache = /* @__PURE__ */ new Map();
  for (const p of keptProposals) {
    const depth = getDepth(p.topicId, parentMap, depthCache);
    if (depth > maxDepth) {
      throw new Error(
        `K4 taxonomy-build: topic "${p.name}" (${p.topicId}) exceeds maxDepth ${maxDepth}. Actual depth: ${depth}. The LLM-assigned parent chain is too deep. Reduce hierarchy depth or raise maxDepth in KNOWLEDGE_CONFIG_DEFAULTS.`
      );
    }
  }
  const childCount = /* @__PURE__ */ new Map();
  for (const p of keptProposals) {
    const parent = parentMap.get(p.topicId) ?? null;
    if (parent !== null) {
      childCount.set(parent, (childCount.get(parent) ?? 0) + 1);
    }
  }
  for (const [parentId, count] of childCount) {
    if (count > maxBranching) {
      throw new Error(
        `K4 taxonomy-build: topic "${nameMap.get(parentId) ?? parentId}" (${parentId}) has ${count} children, exceeding maxBranching ${maxBranching}. Reduce the fan-out or raise maxBranching in KNOWLEDGE_CONFIG_DEFAULTS.`
      );
    }
  }
  const nodes = [];
  const edges = [];
  for (const p of keptProposals) {
    const topicPath = deriveTopicPath(p.topicId, parentMap, nameMap);
    const topicNode = {
      id: p.topicId,
      type: "topic",
      name: p.name,
      category: "concept",
      source_refs: [p.sourceRef],
      confidence: "high",
      importance: importanceLabel(p.importanceScore),
      importance_score: p.importanceScore,
      topic_path: topicPath
    };
    nodes.push(topicNode);
    const parent = parentMap.get(p.topicId) ?? null;
    if (parent !== null) {
      edges.push({
        source: p.topicId,
        target: parent,
        type: "subtopic_of",
        direction: "out",
        weight: 1
      });
    }
  }
  for (const dp of domainProposals) {
    const domainId = deriveDomainId(dp.name);
    const normalizedName = domainId.slice("domain:".length);
    if (isForbiddenDomainName(normalizedName, topLevelDirs)) {
      continue;
    }
    if (!dp.sourceRef || !resolveAnchor(repoRoot, dp.sourceRef)) {
      continue;
    }
    const domainEdges = [];
    for (const topicId of dp.topicIds) {
      if (!keptIds.has(topicId)) continue;
      domainEdges.push({
        source: topicId,
        target: domainId,
        type: "belongs_to_domain",
        direction: "out",
        weight: 1
      });
    }
    if (domainEdges.length === 0) continue;
    const domainNode = {
      id: domainId,
      type: "domain",
      name: dp.name,
      source_refs: [dp.sourceRef],
      confidence: "high"
    };
    nodes.push(domainNode);
    edges.push(...domainEdges);
  }
  return { nodes, edges };
}

// scripts/learn/knowledge-orchestrator.ts
init_cross_link();
init_schema();

// scripts/learn/write-knowledge-links.ts
init_state();
var fs34 = __toESM(require("fs"));
var path43 = __toESM(require("path"));

// src/domains/knowledge/index/bm25.ts
init_kernel();

// src/domains/knowledge/sources/graph/graph-scoring.ts
function importanceMultiplier(node) {
  const n = node;
  if (typeof n.importance_score === "number") {
    return Math.max(0, Math.min(1, n.importance_score));
  }
  switch (n.importance) {
    case "high":
      return 0.8;
    case "medium":
      return 0.4;
    case "low":
      return 0.1;
    default:
      return 0;
  }
}
function confidenceBonus(node) {
  switch (node.confidence) {
    case "high":
      return 0.3;
    case "medium":
      return 0.1;
    default:
      return 0;
  }
}
function termMatchScore(node, terms) {
  const hay = `${node.name} ${node.id} ${(node.source_refs ?? []).join(" ")}`.toLowerCase();
  let termScore = 0;
  for (const t of terms) {
    if (!t) continue;
    if (node.name.toLowerCase() === t) termScore += 5;
    else if (node.name.toLowerCase().includes(t)) termScore += 3;
    else if (hay.includes(t)) termScore += 1;
  }
  return termScore;
}
function scoreNode(node, terms) {
  if (terms.length === 0) {
    return 1 * (1 + importanceMultiplier(node)) + confidenceBonus(node);
  }
  const termScore = termMatchScore(node, terms);
  if (termScore === 0) return 0;
  const imp = importanceMultiplier(node);
  const conf = confidenceBonus(node);
  return termScore * (1 + imp) + conf;
}
var PROXIMITY_WEIGHT = 0.1;
function rankKgNodes(candidates2, edges, terms, limit, allNodes = candidates2) {
  const candidateScored = candidates2.map((n) => ({ n, s: scoreNode(n, terms) })).filter((x) => x.s > 0);
  const proximityBonuses = buildProximityBonuses(candidateScored, edges, allNodes);
  return candidateScored.map((x) => ({ n: x.n, s: x.s + (proximityBonuses.get(x.n.id) ?? 0) })).sort((a, b) => b.s - a.s || a.n.id.localeCompare(b.n.id)).slice(0, limit);
}
function buildProximityBonuses(scored, edges, allNodes = []) {
  const bonuses = /* @__PURE__ */ new Map();
  const matchedTopics = scored.filter((x) => x.s > 0 && x.n.type === "topic");
  if (matchedTopics.length === 0) return bonuses;
  const nodeById = new Map([
    ...scored.map((x) => [x.n.id, x.n]),
    ...allNodes.map((n) => [n.id, n])
  ]);
  for (const { n: node, s } of matchedTopics) {
    for (const e of edges) {
      if (e.type !== "subtopic_of" || e.source !== node.id) continue;
      const parentId = e.target;
      const parentNode = nodeById.get(parentId);
      if (parentNode !== void 0 && parentNode.type !== "topic") continue;
      const bonus = s * PROXIMITY_WEIGHT;
      const current = bonuses.get(parentId) ?? 0;
      bonuses.set(parentId, Math.max(current, bonus));
    }
  }
  return bonuses;
}

// src/domains/knowledge/write/ingest-importance.ts
init_state();
var RECALL_IMPORTANCE_KEY = "recall_importance";
function isValidScore(n) {
  return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5;
}
function ingestImportanceScore(category) {
  switch ((category ?? "").toLowerCase()) {
    case "decisions":
    case "decision":
    case "adr":
      return 5;
    case "standards":
    case "standard":
    case "contracts":
    case "contract":
      return 4;
    case "recipes":
    case "recipe":
    case "concepts":
    case "concept":
    case "guides":
    case "guide":
    case "sources":
    case "source":
      return 3;
    case "context":
    case "notes":
    case "note":
    case "log":
    case "changelog":
    case "index":
      return 2;
    default:
      return 3;
  }
}
function parseRecallImportance(content) {
  const { frontmatter } = splitFrontmatter(content);
  if (frontmatter === null) return void 0;
  const raw = readScalarField(frontmatter, RECALL_IMPORTANCE_KEY);
  if (raw === void 0 || !/^\d+$/.test(raw)) return void 0;
  const n = Number(raw);
  return isValidScore(n) ? n : void 0;
}
function resolveRecallImportance(content, category) {
  return parseRecallImportance(content) ?? ingestImportanceScore(category);
}

// src/domains/knowledge/sources/graph/knowledge-links-contract.ts
var KNOWLEDGE_RECALL_SCHEMA_VERSION = "guild.knowledge_links.v2";
var KNOWLEDGE_LINKS_PROVENANCE_SCHEMA_VERSION = "guild.knowledge_links.provenance.v1";

// src/domains/knowledge/sources/wiki/wiki-frontmatter-contract.ts
var WIKI_PAGE_TYPES = Object.freeze([
  "context",
  "standard",
  "product",
  "entity",
  "concept",
  "decision",
  "source"
]);
var WIKI_CONFIDENCE_LEVELS = Object.freeze(["low", "medium", "high"]);
var WIKI_SENSITIVITY_LEVELS = Object.freeze(["public", "internal", "confidential", "secret"]);
var WIKI_FRONTMATTER_FIELDS = Object.freeze([
  "type",
  "owner",
  "confidence",
  "source_refs",
  "created_at",
  "updated_at",
  "expires_at",
  "supersedes",
  "sensitivity"
]);

// src/domains/knowledge/sources/wiki/glossary.ts
init_state();
var GLOSSARY_SCHEMA = "guild.glossary.v1";
var EMPTY = Object.freeze({ schema_version: GLOSSARY_SCHEMA, terms: [] });

// src/domains/telemetry/capture/receipt-journal.ts
var crypto7 = __toESM(require("node:crypto"));

// src/domains/telemetry/capture/receipt-journal-authority.ts
var fs22 = __toESM(require("node:fs"));
var path26 = __toESM(require("node:path"));
init_state();
var UNPINNED_FD = -1;
var JournalAuthorityDetachedError = class extends Error {
  failure;
  constructor(failure) {
    super(failure.message);
    this.name = "JournalAuthorityDetachedError";
    this.failure = failure;
  }
};
var ACTIVE_LOCK_PUBLICATION = null;
function openLockPublication(lockPath2) {
  const frame = { lockPath: lockPath2, outer: ACTIVE_LOCK_PUBLICATION, grant: null, open: true };
  ACTIVE_LOCK_PUBLICATION = frame;
  return frame;
}
function closeLockPublication(frame) {
  frame.open = false;
  ACTIVE_LOCK_PUBLICATION = frame.outer;
  const grant = frame.grant;
  frame.grant = null;
  return grant;
}
function publishLockGrant(grant) {
  const frame = ACTIVE_LOCK_PUBLICATION;
  if (frame === null || !frame.open || frame.lockPath !== grant.path) return grant;
  const earlier = frame.grant;
  if (earlier !== null && earlier.fd !== null && earlier.fd !== grant.fd) closeQuietly(earlier.fd);
  frame.grant = grant;
  return grant;
}
function writeAllSync(fd, text) {
  const buf = Buffer.from(text, "utf8");
  let written = 0;
  while (written < buf.length) {
    written += fs22.writeSync(fd, buf, written, buf.length - written);
  }
}
function readAllSync(fd) {
  const size = fs22.fstatSync(fd).size;
  if (size === 0) return "";
  const buf = Buffer.allocUnsafe(size);
  let read = 0;
  while (read < size) {
    const n = fs22.readSync(fd, buf, read, size - read, read);
    if (n <= 0) break;
    read += n;
  }
  return buf.subarray(0, read).toString("utf8");
}
var defaultJournalIo = {
  appendLine(journalPath, text, bound) {
    bound?.guard?.("immediately before the append syscall");
    if (bound && bound.writable && bound.fd >= 0) {
      writeAllSync(bound.fd, text);
      fs22.fsyncSync(bound.fd);
      return;
    }
    fs22.mkdirSync(path26.dirname(journalPath), { recursive: true });
    const fd = fs22.openSync(journalPath, "a");
    try {
      fs22.writeSync(fd, text, null, "utf8");
      fs22.fsyncSync(fd);
    } finally {
      fs22.closeSync(fd);
    }
  },
  readAll(journalPath, bound) {
    if (bound && bound.fd >= 0) {
      try {
        return readAllSync(bound.fd);
      } catch {
        return null;
      }
    }
    try {
      return fs22.readFileSync(journalPath, "utf8");
    } catch {
      return null;
    }
  },
  writeCheckpoint(checkpointPath, content, bound) {
    bound?.guard?.("immediately before the checkpoint replacement");
    atomicWrite(checkpointPath, content);
  },
  truncate(journalPath, size, bound) {
    bound?.guard?.("immediately before the truncation syscall");
    if (bound && bound.writable && bound.fd >= 0) {
      fs22.ftruncateSync(bound.fd, size);
      return;
    }
    fs22.truncateSync(journalPath, size);
  },
  // `mkdir` is the portable atomic test-and-set: it either creates the
  // directory or fails EEXIST, with no window in between. `open(O_CREAT|O_EXCL)`
  // has the same guarantee locally but is famously unreliable over NFS, and
  // Guild journals can live on a shared volume.
  acquireLock(lockPath2) {
    fs22.mkdirSync(path26.dirname(lockPath2), { recursive: true });
    try {
      fs22.mkdirSync(lockPath2);
    } catch (err) {
      if (err.code === "EEXIST") return false;
      throw err;
    }
    let fd = null;
    try {
      fd = fs22.openSync(lockPath2, "r");
    } catch {
      fd = null;
    }
    const stat = fd !== null ? fstatOrNull(fd) : lstatOrNull2(lockPath2);
    if (stat === null || !stat.isDirectory()) {
      if (fd !== null) closeQuietly(fd);
      throw new Error(
        `journal lock at ${lockPath2} could not be identified immediately after it was created \u2014 refusing to hold an exclusion this writer cannot name`
      );
    }
    return publishLockGrant({ path: lockPath2, device: stat.dev, inode: stat.ino, fd });
  },
  releaseLock(lockPath2) {
    try {
      fs22.rmdirSync(lockPath2);
    } catch {
    }
  }
};
var CANONICAL_PATH_MAX_LINK_HOPS = 32;
function realpathOrNull(target) {
  try {
    return (fs22.realpathSync.native ?? fs22.realpathSync)(target);
  } catch {
    return null;
  }
}
function readlinkOrNull(target) {
  try {
    return fs22.readlinkSync(target);
  } catch {
    return null;
  }
}
function canonicalJournalPath(journalPath) {
  let current = path26.resolve(journalPath);
  for (let hop = 0; hop < CANONICAL_PATH_MAX_LINK_HOPS; hop += 1) {
    const real = realpathOrNull(current);
    if (real !== null) return real;
    const link = readlinkOrNull(current);
    if (link !== null) {
      const next = path26.resolve(path26.dirname(current), link);
      if (next === current) return current;
      current = next;
      continue;
    }
    const parent = path26.dirname(current);
    if (parent === current) return current;
    return path26.join(canonicalJournalPath(parent), path26.basename(current));
  }
  return current;
}
var JournalIdentityError = class extends Error {
  code;
  constructor(failure) {
    super(failure.message);
    this.name = "JournalIdentityError";
    this.code = failure.code;
  }
};
function lstatOrNull2(target) {
  try {
    return fs22.lstatSync(target);
  } catch {
    return null;
  }
}
function resolveJournalIdentity(journalPath) {
  const refuse2 = (code, message) => ({
    ok: false,
    identity: null,
    failure: { code, message }
  });
  const canonical = canonicalJournalPath(journalPath);
  if (canonicalJournalPath(canonical) !== canonical) {
    return refuse2(
      "journal_identity_unstable",
      `journal path "${journalPath}" canonicalizes to "${canonical}", which itself resolves further \u2014 the name is moving and cannot be bound to a lock`
    );
  }
  const stat = lstatOrNull2(canonical);
  if (stat === null) {
    return { ok: true, identity: { path: canonical, lock: `${canonical}.lock`, device: null, inode: null, links: null }, failure: null };
  }
  if (stat.isSymbolicLink()) {
    return refuse2(
      "journal_identity_unstable",
      `a symlink appeared at the canonical journal name "${canonical}" after it was resolved`
    );
  }
  if (!stat.isFile()) {
    return refuse2(
      "journal_identity_unstable",
      `canonical journal name "${canonical}" does not name a regular file`
    );
  }
  if (stat.nlink > 1) {
    return refuse2(
      "journal_identity_ambiguous",
      `journal at "${canonical}" is one physical file with ${stat.nlink} names (hard links) \u2014 a path-keyed lock cannot serialise writers that name it differently, so this operation is refused (remove the extra link, or give each producer its own journal)`
    );
  }
  return {
    ok: true,
    identity: { path: canonical, lock: `${canonical}.lock`, device: stat.dev, inode: stat.ino, links: stat.nlink },
    failure: null
  };
}
function journalIdentityDrift(locked, current) {
  if (current.path !== locked.path) {
    return `the journal path now resolves to "${current.path}" while the lock is held on "${locked.path}" \u2014 refusing to write to a destination this writer does not hold`;
  }
  if (locked.inode !== null && (current.inode !== locked.inode || current.device !== locked.device)) {
    return `the journal at "${locked.path}" was replaced under the lock (device/inode ${locked.device}/${locked.inode} \u2192 ${current.device}/${current.inode})`;
  }
  return null;
}
function journalLockPath(paths) {
  const resolved = resolveJournalIdentity(paths.journal);
  if (!resolved.ok) throw new JournalIdentityError(resolved.failure);
  return resolved.identity.lock;
}
var JOURNAL_LOCK_MAX_ATTEMPTS = 600;
var JOURNAL_LOCK_WAIT_MS = 20;
function sleepSync(ms) {
  if (ms <= 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
function discardLockGrant(grant) {
  if (grant && grant.fd !== null) closeQuietly(grant.fd);
}
function lockRefusal(code, message) {
  return { grant: null, failure: { code, message } };
}
function asLockGrant(value, lockPath2) {
  if (typeof value !== "object" || value === null) return null;
  const claim = value;
  if (claim.path !== lockPath2) return null;
  if (typeof claim.device !== "number" || !Number.isFinite(claim.device)) return null;
  if (typeof claim.inode !== "number" || !Number.isFinite(claim.inode)) return null;
  if (claim.fd !== null && (typeof claim.fd !== "number" || !Number.isInteger(claim.fd) || claim.fd < 0)) return null;
  return {
    path: claim.path,
    device: claim.device,
    inode: claim.inode,
    fd: typeof claim.fd === "number" ? claim.fd : null
  };
}
function sameLockObject(a, b) {
  return a === b || a.path === b.path && a.device === b.device && a.inode === b.inode;
}
function discardDuplicateGrant(candidate, retained) {
  if (candidate === null || candidate === retained) return;
  if (candidate.fd !== null && candidate.fd !== retained.fd) closeQuietly(candidate.fd);
}
function acquireJournalLockHeld(lockPath2, io, options) {
  const acquire = io.acquireLock ?? defaultJournalIo.acquireLock;
  const attempts = Math.max(1, options.lock_max_attempts ?? JOURNAL_LOCK_MAX_ATTEMPTS);
  const wait = Math.max(0, options.lock_wait_ms ?? JOURNAL_LOCK_WAIT_MS);
  for (let i = 0; i < attempts; i += 1) {
    const publication = openLockPublication(lockPath2);
    let got;
    try {
      got = acquire(lockPath2);
    } catch (err) {
      discardLockGrant(closeLockPublication(publication));
      return lockRefusal(
        "journal_lock_failed",
        `journal lock could not be evaluated at ${lockPath2}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    const published = closeLockPublication(publication);
    if (got) {
      const returned = asLockGrant(got, lockPath2);
      if (published !== null) {
        if (returned !== null && !sameLockObject(returned, published)) {
          discardDuplicateGrant(returned, published);
          discardLockGrant(published);
          return lockRefusal(
            "journal_lock_failed",
            `the acquisition of the journal lock at ${lockPath2} returned a lock object that is not the one its own primitive created for this call \u2014 refusing to hold an exclusion whose identity the acquisition disputes`
          );
        }
        discardDuplicateGrant(returned, published);
        return { grant: published, failure: null };
      }
      if (returned !== null) return { grant: returned, failure: null };
      return lockRefusal(
        "journal_lock_failed",
        `the journal lock at ${lockPath2} was reported as taken by an acquisition that named no lock object \u2014 refusing to mutate under an exclusion this writer cannot identify, and leaving that lock in place rather than deleting an object it cannot recognise as its own`
      );
    }
    discardLockGrant(published);
    if (i < attempts - 1) sleepSync(wait);
  }
  return lockRefusal(
    "journal_lock_unavailable",
    `journal lock at ${lockPath2} is held by another writer after ${attempts} attempts \u2014 refusing to append without exclusive access (remove the lock only after confirming no writer is live)`
  );
}
function acquireJournalLock(lockPath2, io = defaultJournalIo, options = {}) {
  const held = acquireJournalLockHeld(lockPath2, io, options);
  discardLockGrant(held.grant);
  return held.failure;
}
function releaseJournalLock(lockPath2, io = defaultJournalIo) {
  const release = io.releaseLock ?? defaultJournalIo.releaseLock;
  try {
    release(lockPath2);
  } catch {
  }
}
function statOrNull(target) {
  try {
    return fs22.statSync(target);
  } catch {
    return null;
  }
}
function fstatOrNull(fd) {
  try {
    return fs22.fstatSync(fd);
  } catch {
    return null;
  }
}
function closeQuietly(fd) {
  try {
    fs22.closeSync(fd);
  } catch {
  }
}
var JOURNAL_ACCESS_FLAGS = {
  append: "a+",
  truncate: "r+",
  read: "r"
};
function acquireJournalAuthority(journalPath, io = defaultJournalIo, lockOptions = {}, access = "read", checkpointPath = null) {
  const resolved = resolveJournalIdentity(journalPath);
  if (!resolved.ok) return { ok: false, authority: null, identity: null, failure: resolved.failure };
  const identity = resolved.identity;
  const acquisition = acquireJournalLockHeld(identity.lock, io, lockOptions);
  if (acquisition.failure !== null) return { ok: false, authority: null, identity, failure: acquisition.failure };
  const grant = acquisition.grant;
  const journalParent = path26.dirname(identity.path);
  const parentStat = statOrNull(journalParent);
  const parentDevice = parentStat !== null ? parentStat.dev : null;
  const parentInode = parentStat !== null ? parentStat.ino : null;
  const checkpointParentPath = checkpointPath === null ? null : canonicalJournalPath(path26.dirname(checkpointPath));
  const checkpointCanonical = checkpointParentPath === null || checkpointPath === null ? null : path26.join(checkpointParentPath, path26.basename(checkpointPath));
  const checkpointParent = checkpointParentPath === null || checkpointParentPath === journalParent ? null : checkpointParentPath;
  let checkpointParentPin = null;
  let handle = null;
  let released = false;
  const unstable = (message) => ({ code: "journal_identity_unstable", message });
  const ambiguous = (message) => ({ code: "journal_identity_ambiguous", message });
  const pin = () => {
    const present = lstatOrNull2(identity.path);
    if (present === null) return null;
    if (present.isSymbolicLink() || !present.isFile()) {
      return unstable(`canonical journal name "${identity.path}" no longer names a regular file`);
    }
    let fd = null;
    let writable = false;
    try {
      fd = fs22.openSync(identity.path, JOURNAL_ACCESS_FLAGS[access]);
      writable = access !== "read";
    } catch {
      fd = null;
    }
    if (fd === null) {
      try {
        fd = fs22.openSync(identity.path, "r");
        writable = false;
      } catch (err) {
        return unstable(
          `the journal at "${identity.path}" could not be opened for ${access}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
    const st = fstatOrNull(fd);
    if (st === null || st.dev !== present.dev || st.ino !== present.ino) {
      closeQuietly(fd);
      return unstable(`the journal at "${identity.path}" was replaced while it was being opened`);
    }
    if (st.nlink > 1) {
      closeQuietly(fd);
      return ambiguous(
        `journal at "${identity.path}" is one physical file with ${st.nlink} names (hard links) \u2014 a path-keyed lock cannot serialise writers that name it differently, so this operation is refused`
      );
    }
    handle = { path: identity.path, fd, device: st.dev, inode: st.ino, writable };
    return null;
  };
  const pinCheckpointParent = () => {
    if (checkpointParent === null || checkpointParentPin !== null) return;
    let fd = null;
    try {
      fd = fs22.openSync(checkpointParent, "r");
    } catch {
      fd = null;
    }
    const st = fd !== null ? fstatOrNull(fd) : statOrNull(checkpointParent);
    if (st === null || !st.isDirectory()) {
      if (fd !== null) closeQuietly(fd);
      return;
    }
    checkpointParentPin = { device: st.dev, inode: st.ino, fd };
  };
  const verify = (stage) => {
    if (handle !== null) {
      const st = fstatOrNull(handle.fd);
      if (st === null) {
        return unstable(`the retained handle on "${identity.path}" can no longer be inspected ${stage}`);
      }
      if (st.dev !== handle.device || st.ino !== handle.inode) {
        return unstable(`the retained handle on "${identity.path}" no longer names the locked file ${stage}`);
      }
      if (st.nlink > 1) {
        return ambiguous(
          `the journal this writer holds gained a second name (${st.nlink} hard links) ${stage} \u2014 a path-keyed lock cannot serialise writers that name it differently, so this operation is refused (remove the extra link, or give each producer its own journal)`
        );
      }
      if (st.nlink < 1) {
        return unstable(`the journal this writer holds was unlinked ${stage} \u2014 its canonical name is gone`);
      }
    }
    const named = lstatOrNull2(identity.path);
    if (handle !== null) {
      if (named === null) return unstable(`canonical journal name "${identity.path}" disappeared ${stage}`);
      if (named.isSymbolicLink() || !named.isFile()) {
        return unstable(`canonical journal name "${identity.path}" no longer names a regular file ${stage}`);
      }
      if (named.dev !== handle.device || named.ino !== handle.inode) {
        return unstable(
          `canonical journal name "${identity.path}" now names a different physical file ${stage} (device/inode ${handle.device}/${handle.inode} \u2192 ${named.dev}/${named.ino})`
        );
      }
    } else if (named !== null) {
      if (named.isSymbolicLink() || !named.isFile()) {
        return unstable(`canonical journal name "${identity.path}" no longer names a regular file ${stage}`);
      }
      if (named.nlink > 1) {
        return ambiguous(
          `the journal at "${identity.path}" has ${named.nlink} names ${stage} \u2014 a path-keyed lock cannot serialise writers that name it differently, so this operation is refused`
        );
      }
    }
    if (parentInode !== null && parentDevice !== null) {
      const parentNow = statOrNull(path26.dirname(identity.path));
      if (parentNow === null || parentNow.dev !== parentDevice || parentNow.ino !== parentInode) {
        return unstable(
          `the directory holding "${identity.path}" and its lock was replaced ${stage} \u2014 this writer's exclusion moved with the old directory and no longer covers this path`
        );
      }
    }
    if (grant.fd !== null) {
      const heldLock = fstatOrNull(grant.fd);
      if (heldLock === null || heldLock.dev !== grant.device || heldLock.ino !== grant.inode) {
        return unstable(
          `the lock object this writer acquired at "${identity.lock}" can no longer be inspected ${stage}`
        );
      }
    }
    const lockNow = lstatOrNull2(identity.lock);
    if (lockNow === null || !lockNow.isDirectory() || lockNow.dev !== grant.device || lockNow.ino !== grant.inode) {
      return unstable(
        `the lock this writer acquired is no longer the lock at "${identity.lock}" ${stage} \u2014 another holder now owns that exclusion, so this operation is refused`
      );
    }
    const current = resolveJournalIdentity(journalPath);
    if (!current.ok) return current.failure;
    const drift = journalIdentityDrift(identity, current.identity);
    if (drift) return unstable(`${drift} (${stage})`);
    if (checkpointPath !== null) {
      pinCheckpointParent();
      const pinned2 = checkpointParentPin;
      if (checkpointParent !== null && pinned2 !== null) {
        if (pinned2.fd !== null) {
          const heldDir = fstatOrNull(pinned2.fd);
          if (heldDir === null || heldDir.dev !== pinned2.device || heldDir.ino !== pinned2.inode) {
            return unstable(
              `the directory holding the checkpoint "${checkpointCanonical}" can no longer be inspected ${stage}`
            );
          }
        }
        const parentNow = statOrNull(checkpointParent);
        if (parentNow === null || parentNow.dev !== pinned2.device || parentNow.ino !== pinned2.inode) {
          return unstable(
            `the directory holding the checkpoint "${checkpointCanonical}" was replaced ${stage} \u2014 this writer's exclusion does not cover the checkpoint it was about to write`
          );
        }
      }
      const parentNamedNow = canonicalJournalPath(path26.dirname(checkpointPath));
      if (parentNamedNow !== checkpointParentPath) {
        return unstable(
          `the checkpoint "${checkpointPath}" now resolves into "${parentNamedNow}" rather than "${checkpointParentPath}" ${stage} \u2014 this writer holds the directory it was granted, not that one`
        );
      }
    }
    return null;
  };
  const release = () => {
    if (released) return;
    released = true;
    if (handle !== null) {
      closeQuietly(handle.fd);
      handle = null;
    }
    const pinnedCheckpointParent = checkpointParentPin;
    if (pinnedCheckpointParent !== null && pinnedCheckpointParent.fd !== null) {
      closeQuietly(pinnedCheckpointParent.fd);
      checkpointParentPin = { ...pinnedCheckpointParent, fd: null };
    }
    const lockNow = lstatOrNull2(identity.lock);
    const stillOurs = lockNow !== null && lockNow.isDirectory() && lockNow.dev === grant.device && lockNow.ino === grant.inode;
    discardLockGrant(grant);
    if (stillOurs) {
      releaseJournalLock(identity.lock, io);
      return;
    }
  };
  const failClosed = (failure) => {
    release();
    return { ok: false, authority: null, identity, failure };
  };
  const pinned = pin();
  if (pinned) return failClosed(pinned);
  const held = verify("when the lock was taken");
  if (held) return failClosed(held);
  const authority = {
    identity,
    get handle() {
      return handle;
    },
    bind(target) {
      const gate = (stage) => {
        const failure = verify(stage);
        if (failure) throw new JournalAuthorityDetachedError(failure);
      };
      const forPath = (p) => {
        if (p !== identity.path) return null;
        if (handle !== null) return { ...handle, guard: gate };
        return { path: identity.path, fd: UNPINNED_FD, device: -1, inode: -1, writable: false, guard: gate };
      };
      const checkpointBinding = {
        path: checkpointCanonical ?? identity.path,
        fd: UNPINNED_FD,
        device: -1,
        inode: -1,
        writable: false,
        guard: gate
      };
      return {
        ...target,
        readAll: (p) => target.readAll(p, forPath(p)),
        appendLine: (p, text) => target.appendLine(p, text, forPath(p)),
        truncate: (p, size) => target.truncate(p, size, forPath(p)),
        writeCheckpoint: (p, content) => target.writeCheckpoint(p, content, checkpointBinding)
      };
    },
    verify,
    adopt(stage) {
      if (handle === null) {
        const opened = pin();
        if (opened) return opened;
      }
      return verify(stage);
    },
    release
  };
  return { ok: true, authority, identity, failure: null };
}

// src/domains/telemetry/capture/receipt-journal.ts
var RECEIPT_CONTRACT_VERSION = "guild.observability.v1";
var RECEIPT_DISPOSITIONS = Object.freeze([
  "succeeded",
  "refused",
  "unsupported",
  "failed",
  "degraded"
]);
var OBSERVATION_STATES = Object.freeze([
  "checked_clean",
  "not_applicable",
  "not_observed",
  "observation_failed"
]);
var RECEIPT_EVENT_NAMES = Object.freeze([
  "session.start",
  "prompt.submit",
  "tool.before",
  "tool.after",
  "context.compact",
  "task.dispatch",
  "task.collect",
  "run.resume",
  "run.stop",
  "session.end",
  "subagent.start",
  "tool.batch",
  "package.render",
  "package.install",
  "package.activate",
  "package.update",
  "runtime.verify",
  "receipt.append",
  "receipt.reconcile",
  "migration.shadow",
  "migration.cutover",
  "migration.rollback"
]);
var RECEIPT_OUTCOME_TYPES = Object.freeze([
  "guild.lifecycle_outcome.v1",
  "guild.normalized_event_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.capability_outcome.v1",
  "guild.policy_outcome.v1",
  "guild.receipt_outcome.v1",
  "guild.reconciliation_outcome.v1",
  "guild.boundary_outcome.v1",
  "guild.migration_outcome.v1",
  "guild.version_compatibility_outcome.v1"
]);
function makeReceiptInput(input) {
  return {
    run_id: input.run_id,
    operation_id: input.operation_id,
    correlation_id: input.correlation_id,
    event_id: input.event_id,
    causation_id: input.causation_id ?? null,
    scenario_id: input.scenario_id ?? null,
    event_name: input.event_name,
    outcome_type: input.outcome_type,
    disposition: input.disposition,
    observation_state: input.observation_state,
    input_hash: input.input_hash,
    output_hash: input.output_hash ?? null,
    terminal: input.terminal,
    recorded_at: input.recorded_at,
    observed_at: input.observed_at ?? null,
    versions: input.versions,
    affected_event_range: input.affected_event_range ?? null
  };
}
function canonicalJson3(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson3).join(",")}]`;
  const obj = value;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson3(obj[k])}`).join(",")}}`;
}
function sha2562(text) {
  return `sha256:${crypto7.createHash("sha256").update(text, "utf8").digest("hex")}`;
}
function sealReceiptRecord(input) {
  const body = {
    ...makeReceiptInput(input),
    schema_version: "guild.receipt_record.v1",
    sequence: input.sequence
  };
  return { ...body, record_hash: sha2562(canonicalJson3(body)) };
}
function verifyReceiptRecord(record) {
  const { record_hash, ...body } = record;
  return typeof record_hash === "string" && sha2562(canonicalJson3(body)) === record_hash;
}
function isValidCheckpointShape(value) {
  if (!value || typeof value !== "object") return false;
  const c = value;
  if (c.schema_version !== "guild.receipt_checkpoint.v1") return false;
  if (typeof c.run_id !== "string" || c.run_id.length === 0) return false;
  if (typeof c.last_sequence !== "number" || !Number.isInteger(c.last_sequence) || c.last_sequence < 0) return false;
  if (typeof c.record_count !== "number" || !Number.isInteger(c.record_count) || c.record_count < 0) return false;
  if (c.last_event_id !== null && (typeof c.last_event_id !== "string" || c.last_event_id.length === 0)) return false;
  if (typeof c.updated_at !== "string" || c.updated_at.length === 0) return false;
  if (typeof c.contract_version !== "string" || c.contract_version.length === 0) return false;
  return true;
}
function readCheckpointState(checkpointPath, io = defaultJournalIo) {
  const raw = io.readAll(checkpointPath);
  if (raw === null) return { state: "absent", checkpoint: null };
  if (raw.trim().length === 0) return { state: "malformed", checkpoint: null };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { state: "malformed", checkpoint: null };
  }
  if (!isValidCheckpointShape(parsed)) return { state: "malformed", checkpoint: null };
  return { state: "present", checkpoint: parsed };
}
function checkpointsIdentical(a, b) {
  return a.schema_version === b.schema_version && a.run_id === b.run_id && a.last_sequence === b.last_sequence && a.last_event_id === b.last_event_id && a.record_count === b.record_count && a.updated_at === b.updated_at && a.contract_version === b.contract_version;
}
function highestSequenceRecord(records) {
  let best = null;
  for (const r of records) if (!best || r.sequence >= best.sequence) best = r;
  return best;
}
function compareCheckpointToJournal(read, scan, run_id) {
  const journalLast = highestSequenceRecord(scan.records);
  if (read.state === "malformed") {
    return [{ code: "checkpoint_malformed", expected: run_id, actual: null }];
  }
  if (read.state === "absent" || read.checkpoint === null) {
    if (scan.record_count === 0) return [];
    return [{ code: "checkpoint_missing", expected: scan.last_sequence, actual: null }];
  }
  const cp = read.checkpoint;
  const out = [];
  if (cp.run_id !== run_id) out.push({ code: "checkpoint_run_mismatch", expected: run_id, actual: cp.run_id });
  if (cp.contract_version !== RECEIPT_CONTRACT_VERSION) {
    out.push({ code: "checkpoint_contract_mismatch", expected: RECEIPT_CONTRACT_VERSION, actual: cp.contract_version });
  }
  if (cp.last_sequence !== scan.last_sequence) {
    out.push({ code: "checkpoint_sequence_mismatch", expected: scan.last_sequence, actual: cp.last_sequence });
  }
  if (cp.record_count !== scan.record_count) {
    out.push({ code: "checkpoint_count_mismatch", expected: scan.record_count, actual: cp.record_count });
  }
  if (cp.last_event_id !== (journalLast?.event_id ?? null)) {
    out.push({ code: "checkpoint_event_mismatch", expected: journalLast?.event_id ?? null, actual: cp.last_event_id });
  }
  if (journalLast && cp.updated_at !== journalLast.recorded_at) {
    out.push({ code: "checkpoint_timestamp_mismatch", expected: journalLast.recorded_at, actual: cp.updated_at });
  }
  return out;
}
function analyzeReceiptRecords(records) {
  const seen = /* @__PURE__ */ new Map();
  const duplicate_sequences = [];
  const regressing_sequences = [];
  let prev = 0;
  for (const r of records) {
    seen.set(r.sequence, (seen.get(r.sequence) ?? 0) + 1);
    if ((seen.get(r.sequence) ?? 0) === 2) duplicate_sequences.push(r.sequence);
    if (r.sequence <= prev) regressing_sequences.push(r.sequence);
    prev = Math.max(prev, r.sequence);
  }
  const eventCounts = /* @__PURE__ */ new Map();
  const duplicate_event_ids = [];
  for (const r of records) {
    const n = (eventCounts.get(r.event_id) ?? 0) + 1;
    eventCounts.set(r.event_id, n);
    if (n === 2) duplicate_event_ids.push(r.event_id);
  }
  const bySequence = /* @__PURE__ */ new Map();
  for (const r of records) if (!bySequence.has(r.event_id)) bySequence.set(r.event_id, r.sequence);
  const order_violations = [];
  for (const r of records) {
    if (!r.causation_id) continue;
    const causeSeq = bySequence.get(r.causation_id) ?? null;
    if (causeSeq === null) {
      order_violations.push({
        event_id: r.event_id,
        sequence: r.sequence,
        reason: "cause_missing",
        causation_id: r.causation_id,
        cause_sequence: null
      });
    } else if (causeSeq >= r.sequence) {
      order_violations.push({
        event_id: r.event_id,
        sequence: r.sequence,
        reason: "cause_not_before_effect",
        causation_id: r.causation_id,
        cause_sequence: causeSeq
      });
    }
  }
  const lineageMap = /* @__PURE__ */ new Map();
  const run_ids = [];
  for (const r of records) {
    if (!run_ids.includes(r.run_id)) run_ids.push(r.run_id);
    let l = lineageMap.get(r.correlation_id);
    if (!l) {
      l = { correlation_id: r.correlation_id, operation_ids: [], event_ids: [] };
      lineageMap.set(r.correlation_id, l);
    }
    if (!l.operation_ids.includes(r.operation_id)) l.operation_ids.push(r.operation_id);
    l.event_ids.push(r.event_id);
  }
  const lineages = [...lineageMap.values()];
  const split_lineages = lineages.filter((l) => l.operation_ids.length > 1).map((l) => l.correlation_id);
  let structural_integrity = "intact";
  if (order_violations.length > 0 || duplicate_sequences.length > 0 || regressing_sequences.length > 0) {
    structural_integrity = "order_violation";
  } else if (split_lineages.length > 0 || run_ids.length > 1 || duplicate_event_ids.length > 0) {
    structural_integrity = "lineage_violation";
  }
  let observation_state = "checked_clean";
  if (records.length === 0) observation_state = "not_observed";
  else if (records.some((r) => r.observation_state === "observation_failed")) observation_state = "observation_failed";
  else if (records.some((r) => r.observation_state === "not_observed")) observation_state = "not_observed";
  return {
    duplicate_sequences,
    regressing_sequences,
    duplicate_event_ids,
    order_violations,
    lineages,
    split_lineages,
    run_ids,
    structural_integrity,
    observation_state
  };
}
var REQUIRED_STRING_FIELDS = [
  "run_id",
  "operation_id",
  "correlation_id",
  "event_id",
  "input_hash",
  "recorded_at"
];
function isValidReceiptRecordShape(value) {
  if (!value || typeof value !== "object") return false;
  const r = value;
  if (r.schema_version !== "guild.receipt_record.v1") return false;
  if (typeof r.sequence !== "number" || !Number.isInteger(r.sequence) || r.sequence < 1) return false;
  for (const f of REQUIRED_STRING_FIELDS) {
    if (typeof r[f] !== "string" || r[f].length === 0) return false;
  }
  if (!RECEIPT_DISPOSITIONS.includes(r.disposition)) return false;
  if (!OBSERVATION_STATES.includes(r.observation_state)) return false;
  if (!RECEIPT_EVENT_NAMES.includes(r.event_name)) return false;
  if (!RECEIPT_OUTCOME_TYPES.includes(r.outcome_type)) return false;
  const v = r.versions;
  if (!v || typeof v !== "object") return false;
  for (const f of ["host_id", "host_version", "runtime_version", "source_version", "contract_version"]) {
    if (typeof v[f] !== "string" || v[f].length === 0) return false;
  }
  return true;
}
function scanReceiptJournal(journalPath, io = defaultJournalIo) {
  const raw = io.readAll(journalPath);
  const empty = (integrity2) => ({
    schema_version: "guild.receipt_scan.v1",
    records: [],
    rejected: [],
    integrity: integrity2,
    observation_state: "not_observed",
    blocks_clean_close: true,
    last_sequence: 0,
    record_count: 0,
    duplicate_sequences: [],
    regressing_sequences: [],
    duplicate_event_ids: [],
    order_violations: [],
    lineages: [],
    split_lineages: [],
    run_ids: []
  });
  if (raw === null) return empty("absent");
  if (raw.length === 0) return empty("absent");
  const endsWithNewline = raw.endsWith("\n");
  const lines = raw.split("\n");
  if (endsWithNewline) lines.pop();
  const records = [];
  const rejected = [];
  lines.forEach((line, i) => {
    const lineNumber = i + 1;
    const isLast = i === lines.length - 1;
    const isTornTail = isLast && !endsWithNewline;
    if (line.length === 0) {
      if (!isTornTail) rejected.push({ line_number: lineNumber, reason: "unparsable" });
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      rejected.push({ line_number: lineNumber, reason: isTornTail ? "truncated" : "unparsable" });
      return;
    }
    if (!isValidReceiptRecordShape(parsed)) {
      rejected.push({ line_number: lineNumber, reason: isTornTail ? "truncated" : "schema_invalid" });
      return;
    }
    if (!verifyReceiptRecord(parsed)) {
      rejected.push({ line_number: lineNumber, reason: isTornTail ? "truncated" : "hash_mismatch" });
      return;
    }
    records.push(parsed);
  });
  const analysis = analyzeReceiptRecords(records);
  let integrity = analysis.structural_integrity;
  if (rejected.some((r) => r.reason === "hash_mismatch" || r.reason === "unparsable" || r.reason === "schema_invalid")) {
    integrity = "corrupt";
  } else if (rejected.some((r) => r.reason === "truncated")) {
    integrity = "truncated_tail";
  }
  const observation_state = analysis.observation_state === "checked_clean" && integrity !== "intact" ? "not_observed" : analysis.observation_state;
  return {
    schema_version: "guild.receipt_scan.v1",
    records,
    rejected,
    integrity,
    observation_state,
    blocks_clean_close: observation_state !== "checked_clean" || integrity !== "intact",
    last_sequence: records.reduce((m, r) => Math.max(m, r.sequence), 0),
    record_count: records.length,
    duplicate_sequences: analysis.duplicate_sequences,
    regressing_sequences: analysis.regressing_sequences,
    duplicate_event_ids: analysis.duplicate_event_ids,
    order_violations: analysis.order_violations,
    lineages: analysis.lineages,
    split_lineages: analysis.split_lineages,
    run_ids: analysis.run_ids
  };
}
function validateInput(input) {
  for (const f of REQUIRED_STRING_FIELDS) {
    const v = input[f];
    if (typeof v !== "string" || v.length === 0) return `missing or empty field: ${f}`;
  }
  if (!RECEIPT_DISPOSITIONS.includes(input.disposition)) return `disposition outside closed vocabulary: ${String(input.disposition)}`;
  if (!OBSERVATION_STATES.includes(input.observation_state)) return `observation_state outside closed vocabulary: ${String(input.observation_state)}`;
  if (!RECEIPT_EVENT_NAMES.includes(input.event_name)) return `event_name outside closed vocabulary: ${String(input.event_name)}`;
  if (!RECEIPT_OUTCOME_TYPES.includes(input.outcome_type)) return `outcome_type outside closed vocabulary: ${String(input.outcome_type)}`;
  if (!input.versions || typeof input.versions !== "object") return "missing versions";
  for (const f of ["host_id", "host_version", "runtime_version", "source_version", "contract_version"]) {
    if (typeof input.versions[f] !== "string" || input.versions[f].length === 0) return `missing or empty versions.${f}`;
  }
  return null;
}
function failed(input, code, message, disposition = "failed") {
  return {
    schema_version: "guild.receipt_outcome.v1",
    type: "guild.receipt_outcome.v1",
    disposition,
    event_id: input.event_id,
    operation_id: input.operation_id,
    sequence: null,
    observation_state: "observation_failed",
    durable: false,
    blocks_dependent_completion: true,
    checkpoint: null,
    record: null,
    failure: { code, message }
  };
}
function appendReceipt(paths, input, io = defaultJournalIo, lockOptions = {}, options = {}) {
  const invalid = validateInput(input);
  if (invalid) return failed(input, "invalid_record", invalid);
  const acquired = acquireJournalAuthority(paths.journal, io, lockOptions, "append", paths.checkpoint);
  if (!acquired.ok) return failed(input, acquired.failure.code, acquired.failure.message);
  const authority = acquired.authority;
  try {
    return appendLocked({ journal: authority.identity.path, checkpoint: paths.checkpoint }, input, io, authority, options);
  } finally {
    authority.release();
  }
}
function appendLocked(paths, input, io, authority, options) {
  const bound = authority.bind(io);
  const scan = scanReceiptJournal(paths.journal, bound);
  if (scan.integrity !== "intact" && scan.integrity !== "absent") {
    return failed(
      input,
      "journal_not_reconciled",
      `journal integrity is "${scan.integrity}" \u2014 reconcile before appending`
    );
  }
  if (scan.records.some((r) => r.event_id === input.event_id)) {
    return {
      ...failed(input, "duplicate_event_id", `event_id already present: ${input.event_id}`, "refused"),
      observation_state: input.observation_state,
      blocks_dependent_completion: false
    };
  }
  if (options.uniqueOperation && scan.records.some((r) => r.operation_id === input.operation_id)) {
    return {
      ...failed(input, "duplicate_operation_id", `operation_id already present: ${input.operation_id}`, "refused"),
      observation_state: input.observation_state,
      blocks_dependent_completion: false
    };
  }
  if (input.causation_id && !scan.records.some((r) => r.event_id === input.causation_id)) {
    return failed(input, "unknown_causation", `causation_id not present in journal: ${input.causation_id}`);
  }
  const foreignRun = scan.records.find((r) => r.run_id !== input.run_id);
  if (foreignRun) {
    return failed(
      input,
      "foreign_run_id",
      `journal belongs to run "${foreignRun.run_id}" \u2014 refusing to append run "${input.run_id}"`
    );
  }
  const otherOperation = scan.records.find(
    (r) => r.correlation_id === input.correlation_id && r.operation_id !== input.operation_id
  );
  if (otherOperation) {
    return failed(
      input,
      "correlation_lineage_split",
      `correlation_id "${input.correlation_id}" already resolves to operation "${otherOperation.operation_id}" \u2014 refusing to split it across "${input.operation_id}"`
    );
  }
  const record = sealReceiptRecord({ ...input, sequence: scan.last_sequence + 1 });
  const beforeAppend = authority.verify("before the append");
  if (beforeAppend) return failed(input, beforeAppend.code, beforeAppend.message);
  try {
    bound.appendLine(paths.journal, `${JSON.stringify(record)}
`);
  } catch (err) {
    if (err instanceof JournalAuthorityDetachedError) {
      return failed(input, err.failure.code, err.failure.message);
    }
    return failed(input, "journal_append_failed", err instanceof Error ? err.message : String(err));
  }
  const afterAppend = authority.adopt("after the append");
  if (afterAppend) return failed(input, afterAppend.code, afterAppend.message);
  const after = scanReceiptJournal(paths.journal, bound);
  const landed = after.records.find((r) => r.sequence === record.sequence && r.event_id === record.event_id);
  if (!landed || landed.record_hash !== record.record_hash) {
    return failed(
      input,
      "journal_append_unverified",
      `journal does not hold the sealed record for sequence ${record.sequence} after the append`
    );
  }
  if (after.integrity !== "intact" || after.record_count !== scan.record_count + 1) {
    return failed(
      input,
      "journal_append_unverified",
      `journal reads "${after.integrity}" with ${after.record_count} records after appending sequence ${record.sequence} (expected "intact" with ${scan.record_count + 1})`
    );
  }
  const checkpoint = {
    schema_version: "guild.receipt_checkpoint.v1",
    run_id: record.run_id,
    last_sequence: record.sequence,
    last_event_id: record.event_id,
    record_count: scan.record_count + 1,
    updated_at: record.recorded_at,
    contract_version: RECEIPT_CONTRACT_VERSION
  };
  const beforeCheckpoint = authority.verify("before the checkpoint replacement");
  if (beforeCheckpoint) return failed(input, beforeCheckpoint.code, beforeCheckpoint.message);
  try {
    bound.writeCheckpoint(paths.checkpoint, `${JSON.stringify(checkpoint, null, 2)}
`);
  } catch (err) {
    if (err instanceof JournalAuthorityDetachedError) {
      return failed(input, err.failure.code, err.failure.message);
    }
    return failed(input, "checkpoint_write_failed", err instanceof Error ? err.message : String(err));
  }
  const persisted = readCheckpointState(paths.checkpoint, io);
  if (persisted.state !== "present" || !checkpointsIdentical(persisted.checkpoint, checkpoint)) {
    return failed(
      input,
      "checkpoint_write_unverified",
      `checkpoint on disk reads "${persisted.state}" and does not match the checkpoint written for sequence ${record.sequence}`
    );
  }
  const beforeClaim = authority.verify("before the durable claim");
  if (beforeClaim) return failed(input, beforeClaim.code, beforeClaim.message);
  const blocked = input.observation_state === "not_observed" || input.observation_state === "observation_failed";
  return {
    schema_version: "guild.receipt_outcome.v1",
    type: "guild.receipt_outcome.v1",
    disposition: input.disposition,
    event_id: record.event_id,
    operation_id: record.operation_id,
    sequence: record.sequence,
    observation_state: record.observation_state,
    durable: true,
    blocks_dependent_completion: blocked,
    checkpoint,
    record,
    failure: null
  };
}

// src/domains/telemetry/capture/receipt-reconcile.ts
var INVALID_RECOVERY_REASONS = /* @__PURE__ */ new Set([
  "schema_invalid",
  "hash_mismatch",
  "foreign_run",
  "outside_declared_gap",
  "duplicate_sequence",
  "duplicate_event_id",
  "unknown_causation",
  "cause_not_before_effect"
]);
var REPAIR_ACCESS_DENIALS = /* @__PURE__ */ new Set([
  "repair_lock_unavailable",
  "repair_lock_failed",
  "repair_identity_ambiguous",
  "repair_identity_unstable"
]);
function payloadHash(record) {
  return `${record.input_hash}|${record.output_hash ?? "null"}`;
}
function toRuns(missing) {
  const runs = [];
  for (const n of missing) {
    const last = runs[runs.length - 1];
    if (last && n === last.to + 1) last.to = n;
    else runs.push({ from: n, to: n });
  }
  return runs;
}
var highest = highestSequenceRecord;
function candidateSortKey(rec) {
  const anyRec = rec;
  const seq = typeof anyRec.sequence === "number" && Number.isFinite(anyRec.sequence) ? anyRec.sequence : Number.MAX_SAFE_INTEGER;
  const eventId = typeof anyRec.event_id === "string" ? anyRec.event_id : "";
  const recordHash = typeof anyRec.record_hash === "string" ? anyRec.record_hash : "";
  return [seq, eventId, recordHash];
}
function compareCandidates(a, b) {
  const [as, ae, ah] = candidateSortKey(a);
  const [bs, be, bh] = candidateSortKey(b);
  if (as !== bs) return as - bs;
  if (ae !== be) return ae < be ? -1 : 1;
  if (ah !== bh) return ah < bh ? -1 : 1;
  return 0;
}
function structuralRejection(rec, ctx) {
  if (!isValidReceiptRecordShape(rec)) return "schema_invalid";
  if (!verifyReceiptRecord(rec)) return "hash_mismatch";
  if (rec.run_id !== ctx.run_id) return "foreign_run";
  if (!ctx.missing.has(rec.sequence)) return "outside_declared_gap";
  return null;
}
function cleanlinessRejection(rec) {
  if (rec.observation_state !== "checked_clean" && rec.observation_state !== "not_applicable") {
    return "unclean_observation";
  }
  if (rec.disposition === "failed" || rec.disposition === "degraded") return "unclean_disposition";
  return null;
}
function vetRecoveries(offered, ctx) {
  const rejected = [];
  const reject = (rec, reason) => {
    const anyRec = rec;
    rejected.push({
      sequence: typeof anyRec?.sequence === "number" ? anyRec.sequence : 0,
      event_id: typeof anyRec?.event_id === "string" ? anyRec.event_id : "",
      reason
    });
  };
  const ordered = [...offered].sort(compareCandidates);
  let alive = [];
  for (const rec of ordered) {
    const reason = structuralRejection(rec, ctx);
    if (reason) reject(rec, reason);
    else alive.push(rec);
  }
  const journalSequences = new Set(ctx.journal.map((r) => r.sequence));
  const journalEventIds = new Set(ctx.journal.map((r) => r.event_id));
  const claimedSequences = new Set(journalSequences);
  const claimedEventIds = new Set(journalEventIds);
  let next = [];
  for (const rec of alive) {
    if (claimedSequences.has(rec.sequence)) {
      reject(rec, "duplicate_sequence");
      continue;
    }
    if (claimedEventIds.has(rec.event_id)) {
      reject(rec, "duplicate_event_id");
      continue;
    }
    claimedSequences.add(rec.sequence);
    claimedEventIds.add(rec.event_id);
    next.push(rec);
  }
  alive = next;
  const unclean = [];
  next = [];
  for (const rec of alive) {
    const reason = cleanlinessRejection(rec);
    if (reason) unclean.push({ rec, reason });
    else next.push(rec);
  }
  alive = next;
  const frame = /* @__PURE__ */ new Map();
  for (const r of ctx.journal) if (!frame.has(r.event_id)) frame.set(r.event_id, r.sequence);
  for (const r of alive) frame.set(r.event_id, r.sequence);
  const causalRejection = (rec) => {
    if (!rec.causation_id) return null;
    const causeSeq = frame.get(rec.causation_id);
    if (causeSeq === void 0) return "unknown_causation";
    if (causeSeq >= rec.sequence) return "cause_not_before_effect";
    return null;
  };
  for (; ; ) {
    let changed = false;
    next = [];
    for (const rec of alive) {
      const reason = causalRejection(rec);
      if (reason) {
        reject(rec, reason);
        frame.delete(rec.event_id);
        changed = true;
        continue;
      }
      next.push(rec);
    }
    alive = next;
    if (!changed) break;
  }
  for (const { rec, reason } of unclean) reject(rec, causalRejection(rec) ?? reason);
  rejected.sort((a, b) => a.sequence - b.sequence || (a.event_id < b.event_id ? -1 : a.event_id > b.event_id ? 1 : 0) || (a.reason < b.reason ? -1 : a.reason > b.reason ? 1 : 0));
  return { accepted: alive, rejected };
}
function reconcileReceiptJournal(opts) {
  const io = opts.io ?? defaultJournalIo;
  if (opts.repair_checkpoint !== true) return reconcileWithin(opts, io, null, opts.journalPath, null);
  const acquired = acquireJournalAuthority(
    opts.journalPath,
    io,
    { lock_max_attempts: opts.lock_max_attempts, lock_wait_ms: opts.lock_wait_ms },
    "read",
    // The checkpoint this repair may MUTATE, named at acquisition so its own
    // directory is part of the domain when it is not the journal's (MH-06-R6-B3).
    opts.checkpointPath
  );
  if (!acquired.ok) {
    return reconcileWithin(
      opts,
      io,
      accessDenial(acquired.failure),
      acquired.identity?.path ?? opts.journalPath,
      null
    );
  }
  const authority = acquired.authority;
  try {
    return reconcileWithin(opts, io, null, authority.identity.path, authority);
  } finally {
    authority.release();
  }
}
function identityDenial(failure) {
  return {
    code: failure.code === "journal_identity_ambiguous" ? "repair_identity_ambiguous" : "repair_identity_unstable",
    message: failure.message
  };
}
function accessDenial(failure) {
  if (failure.code === "journal_lock_unavailable") return { code: "repair_lock_unavailable", message: failure.message };
  if (failure.code === "journal_lock_failed") return { code: "repair_lock_failed", message: failure.message };
  return identityDenial({ code: failure.code, message: failure.message });
}
function reconcileWithin(opts, io, denial, journalPath, authority) {
  const journalIo = authority !== null ? authority.bind(io) : io;
  const scan = scanReceiptJournal(journalPath, journalIo);
  const checkpointRead = readCheckpointState(opts.checkpointPath, io);
  const checkpoint_before = checkpointRead.checkpoint;
  const observed = new Set(scan.records.map((r) => r.sequence));
  const expectedMax = Math.max(opts.producerCheckpoint.last_sequence, scan.last_sequence);
  const missing = [];
  for (let s = 1; s <= expectedMax; s += 1) if (!observed.has(s)) missing.push(s);
  const gapRuns = toRuns(missing);
  const missingSet = new Set(missing);
  const { accepted: acceptedRecoveries, rejected: rejected_recoveries } = vetRecoveries(opts.recovered ?? [], {
    run_id: opts.run_id,
    missing: missingSet,
    journal: scan.records
  });
  const claimed = new Set(acceptedRecoveries.map((r) => r.sequence));
  const recovered_sequences = acceptedRecoveries.map((r) => r.sequence).sort((a, b) => a - b);
  const unresolved_sequences = missing.filter((s) => !claimed.has(s));
  const gaps = gapRuns.map((run) => {
    let recovered = true;
    for (let s = run.from; s <= run.to; s += 1) if (!claimed.has(s)) recovered = false;
    return {
      from: run.from,
      to: run.to,
      recovered,
      observation_state: recovered ? "checked_clean" : "not_observed"
    };
  });
  const merged = [...scan.records, ...acceptedRecoveries].sort((a, b) => a.sequence - b.sequence);
  const mergedAnalysis = analyzeReceiptRecords(merged);
  const byOperation = /* @__PURE__ */ new Map();
  for (const r of merged) {
    const list = byOperation.get(r.operation_id);
    if (list) list.push(r);
    else byOperation.set(r.operation_id, [r]);
  }
  const byEventId = /* @__PURE__ */ new Map();
  for (const r of merged) {
    const list = byEventId.get(r.event_id);
    if (list) list.push(r);
    else byEventId.set(r.event_id, [r]);
  }
  const event_identity_conflicts = [];
  for (const [event_id, group] of byEventId) {
    if (group.length < 2) continue;
    event_identity_conflicts.push({
      event_id,
      sequences: group.map((r) => r.sequence),
      operation_ids: [...new Set(group.map((r) => r.operation_id))]
    });
  }
  const duplicates = [];
  const conflicts = [];
  for (const [operation_id, group] of byOperation) {
    if (group.length < 2) continue;
    const hashes = group.map(payloadHash);
    const allEqual = hashes.every((h) => h === hashes[0]);
    if (allEqual) {
      duplicates.push({
        operation_id,
        event_ids: group.map((r) => r.event_id),
        authoritative_event_id: group[0].event_id,
        // lowest sequence is authoritative
        payload_hash: hashes[0],
        effects_applied: 1
      });
    } else {
      conflicts.push({
        operation_id,
        event_ids: group.map((r) => r.event_id),
        payload_hashes: hashes,
        reason: "payload_hash_mismatch"
      });
    }
  }
  const mergedLast = highest(merged);
  const checkpoint_after = {
    schema_version: "guild.receipt_checkpoint.v1",
    run_id: opts.run_id,
    last_sequence: mergedLast?.sequence ?? 0,
    last_event_id: mergedLast?.event_id ?? null,
    record_count: merged.length,
    updated_at: mergedLast?.recorded_at ?? opts.reconciled_at,
    contract_version: RECEIPT_CONTRACT_VERSION
  };
  const checkpoint_disagreements = [
    ...compareCheckpointToJournal(checkpointRead, scan, opts.run_id)
  ];
  const journalLast = highest(scan.records);
  if (checkpointRead.state === "absent" && scan.record_count === 0 && (opts.producerCheckpoint.record_count > 0 || opts.producerCheckpoint.last_sequence > 0)) {
    checkpoint_disagreements.push({
      code: "checkpoint_missing",
      expected: opts.producerCheckpoint.last_sequence,
      actual: null
    });
  }
  if (opts.producerCheckpoint.last_sequence !== checkpoint_after.last_sequence) {
    checkpoint_disagreements.push({
      code: "producer_sequence_mismatch",
      expected: checkpoint_after.last_sequence,
      actual: opts.producerCheckpoint.last_sequence
    });
  }
  if (opts.producerCheckpoint.record_count !== checkpoint_after.record_count) {
    checkpoint_disagreements.push({
      code: "producer_count_mismatch",
      expected: checkpoint_after.record_count,
      actual: opts.producerCheckpoint.record_count
    });
  }
  const foreignRun = mergedAnalysis.run_ids.find((id2) => id2 !== opts.run_id);
  if (foreignRun !== void 0) {
    checkpoint_disagreements.push({
      code: "merged_run_identity_mismatch",
      expected: opts.run_id,
      actual: foreignRun
    });
  }
  for (const conflict of event_identity_conflicts) {
    checkpoint_disagreements.push({
      code: "merged_event_identity_conflict",
      expected: conflict.event_id,
      actual: conflict.sequences.join(",")
    });
  }
  const tailDamaged = scan.integrity === "truncated_tail" || scan.integrity === "corrupt" || scan.integrity === "order_violation" || scan.integrity === "lineage_violation";
  const invalidRecovery = rejected_recoveries.some((r) => INVALID_RECOVERY_REASONS.has(r.reason));
  const hardFailure = conflicts.length > 0 || invalidRecovery || event_identity_conflicts.length > 0;
  const mergedIncoherent = mergedAnalysis.structural_integrity !== "intact";
  const observationUnclean = mergedAnalysis.observation_state !== "checked_clean";
  const checkpoint_repair = {
    requested: opts.repair_checkpoint === true,
    attempted: false,
    persisted: false,
    verified: false,
    residual_disagreements: [],
    failure: null
  };
  const lostAuthority = checkpoint_repair.requested && !denial && authority !== null ? authority.verify("before the checkpoint repair") : null;
  if (checkpoint_repair.requested && (denial || lostAuthority)) {
    const refusal = denial ?? identityDenial(lostAuthority);
    checkpoint_repair.failure = { code: refusal.code, message: refusal.message };
  } else if (checkpoint_repair.requested) {
    const blockers = [];
    if (hardFailure) blockers.push("conflicting or invalid records");
    if (unresolved_sequences.length > 0) blockers.push(`unresolved sequences ${unresolved_sequences.join(",")}`);
    if (tailDamaged) blockers.push(`journal integrity is "${scan.integrity}"`);
    if (mergedIncoherent) blockers.push(`merged lineage is "${mergedAnalysis.structural_integrity}"`);
    if (observationUnclean) blockers.push(`merged observation state is "${mergedAnalysis.observation_state}"`);
    if (foreignRun !== void 0) {
      blockers.push(`journal belongs to run "${foreignRun}", not "${opts.run_id}"`);
    }
    if (acceptedRecoveries.length > 0) {
      blockers.push(
        `${acceptedRecoveries.length} recovered record(s) are not durable in the journal \u2014 the checkpoint may only describe durable content`
      );
    }
    if (opts.producerCheckpoint.last_sequence !== checkpoint_after.last_sequence || opts.producerCheckpoint.record_count !== checkpoint_after.record_count) {
      blockers.push("producer checkpoint does not describe the merged view");
    }
    const stillHeldToWrite = blockers.length === 0 && authority !== null ? authority.verify("before the repair write") : null;
    if (blockers.length > 0) {
      checkpoint_repair.failure = {
        code: "repair_not_permitted",
        message: `checkpoint repair refused: ${blockers.join("; ")}`
      };
    } else if (stillHeldToWrite) {
      checkpoint_repair.failure = identityDenial(stillHeldToWrite);
    } else {
      checkpoint_repair.attempted = true;
      try {
        journalIo.writeCheckpoint(opts.checkpointPath, `${JSON.stringify(checkpoint_after, null, 2)}
`);
        checkpoint_repair.persisted = true;
      } catch (err) {
        if (err instanceof JournalAuthorityDetachedError) {
          checkpoint_repair.attempted = false;
          checkpoint_repair.failure = identityDenial(err.failure);
        } else {
          checkpoint_repair.failure = {
            code: "repair_write_failed",
            message: err instanceof Error ? err.message : String(err)
          };
        }
      }
      if (checkpoint_repair.persisted) {
        const currentScan = scanReceiptJournal(journalPath, journalIo);
        const reread = readCheckpointState(opts.checkpointPath, io);
        const identical = reread.checkpoint !== null && checkpointsIdentical(reread.checkpoint, checkpoint_after);
        checkpoint_repair.residual_disagreements = compareCheckpointToJournal(reread, currentScan, opts.run_id);
        const stillHeld = authority !== null ? authority.verify("before the repair is reported verified") : null;
        checkpoint_repair.verified = identical && checkpoint_repair.residual_disagreements.length === 0 && stillHeld === null;
        if (!checkpoint_repair.verified) {
          checkpoint_repair.failure = stillHeld ? identityDenial(stillHeld) : {
            code: "repair_verify_failed",
            message: identical ? `checkpoint was written but still disagrees with the journal: ${checkpoint_repair.residual_disagreements.map((d) => d.code).join(", ")}` : "checkpoint on disk does not match the reconciled checkpoint after write"
          };
        }
      }
    }
  }
  const repairAccessDenied = checkpoint_repair.requested && checkpoint_repair.failure !== null && REPAIR_ACCESS_DENIALS.has(checkpoint_repair.failure.code);
  const repairFailed = (checkpoint_repair.attempted || repairAccessDenied) && !checkpoint_repair.verified;
  const checkpointUnresolved = checkpoint_disagreements.length > 0 && !checkpoint_repair.verified;
  let disposition = "succeeded";
  if (hardFailure || mergedIncoherent || repairFailed) disposition = "failed";
  else if (gaps.length > 0 || tailDamaged || observationUnclean || checkpointUnresolved) {
    disposition = "degraded";
  }
  const blocks_clean_close = hardFailure || mergedIncoherent || repairFailed || rejected_recoveries.length > 0 || unresolved_sequences.length > 0 || tailDamaged || observationUnclean || checkpointUnresolved;
  return {
    schema_version: "guild.reconciliation_outcome.v1",
    type: "guild.reconciliation_outcome.v1",
    disposition,
    run_id: opts.run_id,
    journal_integrity: scan.integrity,
    journal_observation_state: scan.observation_state,
    merged_observation_state: mergedAnalysis.observation_state,
    merged_integrity: mergedAnalysis.structural_integrity,
    gaps,
    recovered_sequences,
    unresolved_sequences,
    rejected_recoveries,
    duplicates,
    conflicts,
    event_identity_conflicts,
    authoritative_effect_count: byOperation.size,
    reconciled_order: merged.map((r) => ({ sequence: r.sequence, event_id: r.event_id })),
    checkpoint_before,
    checkpoint_before_state: checkpointRead.state,
    checkpoint_after,
    checkpoint_disagreements,
    checkpoint_repair,
    blocks_clean_close,
    contract_version: RECEIPT_CONTRACT_VERSION,
    reconciled_at: opts.reconciled_at
  };
}

// src/domains/telemetry/trace/debug-bundle.ts
var DEBUG_BUNDLE_SECTION_KINDS = Object.freeze([
  "capability_snapshot",
  "normalized_event",
  "policy_decision",
  "transport_attempt",
  "artifact",
  "conformance"
]);

// src/domains/telemetry/capture/receipt-journal-conformance-evaluator.ts
var fs23 = __toESM(require("node:fs"));
var path27 = __toESM(require("node:path"));
function freezeDeep(value) {
  const seen = /* @__PURE__ */ new Set();
  const walk = (node) => {
    if (node === null || typeof node !== "object") return;
    if (seen.has(node)) return;
    seen.add(node);
    Object.freeze(node);
    for (const key of Object.keys(node)) {
      walk(node[key]);
    }
  };
  walk(value);
  return value;
}
var MH06_OWNER_KEY = "W1/MH-06";
var MH06_SCENARIO_IDS = Object.freeze([
  "MHRC-RCT-001",
  "MHRC-RCT-002",
  "MHRC-RCT-003",
  "MHRC-RCT-004",
  "MHRC-RCT-005"
]);
var MH06_CATEGORY = "receipt_integrity";
var MH06_EVIDENCE_PROFILE = "E-RECEIPT";
var MH06_EXPECTED_OUTCOMES = Object.freeze({
  "MHRC-RCT-001": { type: "guild.receipt_outcome.v1", disposition: "succeeded", reason_code: null },
  "MHRC-RCT-002": { type: "guild.receipt_outcome.v1", disposition: "failed", reason_code: "execution_failed" },
  "MHRC-RCT-003": {
    type: "guild.receipt_outcome.v1",
    disposition: "failed",
    reason_code: "required_observation_failed"
  },
  "MHRC-RCT-004": {
    type: "guild.reconciliation_outcome.v1",
    disposition: "degraded",
    reason_code: "required_observation_missing"
  },
  "MHRC-RCT-005": { type: "guild.reconciliation_outcome.v1", disposition: "succeeded", reason_code: null }
});
var EVIDENCE_FRESHNESS_VERDICTS = Object.freeze(["fresh", "stale", "unknown"]);
var EVIDENCE_IDENTITY_FIELDS = Object.freeze([
  "source_commit",
  "package_hash",
  "runtime_version",
  "adapter_version",
  "host_id",
  "host_version",
  "platform",
  "contract_version",
  "scenario_suite_id",
  "scenario_suite_version",
  "release_id"
]);
var MH06_WAVE_OWNER = Object.freeze({ wave_id: "W1", work_item_id: "MH-06", key: MH06_OWNER_KEY });
function defineScenario(stableId2, title, eventName2, preconditions, outcomeAssertions, evidenceAssertions) {
  const expected = MH06_EXPECTED_OUTCOMES[stableId2];
  return {
    stable_id: stableId2,
    category: MH06_CATEGORY,
    title,
    preconditions: [...preconditions],
    action_event: { name: eventName2, input: {} },
    expected_typed_outcome: {
      type: expected.type,
      disposition: expected.disposition,
      assertions: [...outcomeAssertions]
    },
    evidence_requirements: [{ profile: MH06_EVIDENCE_PROFILE, assertions: [...evidenceAssertions] }],
    implementation_wave_owner: MH06_WAVE_OWNER
  };
}
var MH06_SCENARIOS = Object.freeze(freezeDeep([
  defineScenario(
    "MHRC-RCT-001",
    "Receipt journal preserves total logical order",
    "receipt.append",
    [
      "one run emits multiple operations",
      "each operation has stable operation and correlation ids",
      "the journal starts from a known checkpoint"
    ],
    [
      "every durable append takes a unique, strictly increasing sequence",
      "cause precedes effect in the recovered logical order",
      "a writer without exclusive access claims no sequence at all"
    ],
    ["every observation is bound to the durable journal entry it was taken from"]
  ),
  defineScenario(
    "MHRC-RCT-002",
    "Interrupted append never produces a valid partial receipt",
    "receipt.append",
    ["a prior valid journal checkpoint exists", "receipt persistence is interrupted before atomic replacement"],
    [
      "an interrupted append reports no durable evidence and no sequence",
      "the torn bytes are rejected, never parsed into a record",
      "the checkpoint still describes exactly the prior durable state"
    ],
    ["the rejected line and the surviving checkpoint are both cited"]
  ),
  defineScenario(
    "MHRC-RCT-003",
    "Observation loss is explicit",
    "receipt.append",
    ["a required event source becomes unavailable", "the lifecycle decision depends on that observation"],
    [
      "an unobserved journal is never read as checked_clean",
      "the loss is durably recorded and blocks dependent completion",
      "the affected sequence range is bounded, not alluded to"
    ],
    ["the durable observation-failure record and its affected range are cited"]
  ),
  defineScenario(
    "MHRC-RCT-004",
    "Reconciliation detects and classifies sequence gaps",
    "receipt.reconcile",
    [
      "the journal and producer checkpoint disagree",
      "the expected sequence range is known",
      "operation identities are stable"
    ],
    [
      "every gap is bounded and classified recovered or unresolved",
      "a recovered entry keeps the identity it was offered under",
      "an unresolved gap blocks a clean close"
    ],
    ["the checkpoint pair either side of reconciliation is cited"]
  ),
  defineScenario(
    "MHRC-RCT-005",
    "Duplicate delivery is idempotent",
    "receipt.reconcile",
    ["the same operation receipt is delivered more than once", "operation id and payload hash are identical"],
    [
      "one operation id and payload hash stays one logical receipt with one effect",
      "the dedup cites the operation id and the payload hash it grouped on",
      "the same id carrying a different payload is a conflict, never a duplicate"
    ],
    ["the duplicate group and the payload-mismatch probe are both cited"]
  )
]));
var MH06_PRODUCTION_JOURNAL = Object.freeze({
  get appendReceipt() {
    return appendReceipt;
  },
  get scanReceiptJournal() {
    return scanReceiptJournal;
  },
  get reconcileReceiptJournal() {
    return reconcileReceiptJournal;
  },
  get sealReceiptRecord() {
    return sealReceiptRecord;
  },
  get readCheckpointState() {
    return readCheckpointState;
  },
  get journalLockPath() {
    return journalLockPath;
  },
  get acquireJournalLock() {
    return acquireJournalLock;
  },
  get releaseJournalLock() {
    return releaseJournalLock;
  },
  get defaultJournalIo() {
    return defaultJournalIo;
  }
});
var MH06_REFUSAL_CONTROLS = Object.freeze({
  callerSuppliedIds: "caller_supplied_scenario_ids",
  callerSuppliedResults: "caller_supplied_results",
  identityIncomplete: "evidence_identity_incomplete",
  evidenceBindingMissing: "evidence_binding_missing",
  journalRootUnusable: "journal_root_unusable"
});
var MH06_SOURCE_VERSION = "guild.mh06.receipt-conformance.v1";
var PROBE_RECORDED_AT = "2026-01-01T00:00:00.000Z";
var PROBE_RECONCILED_AT = "2026-01-01T00:00:05.000Z";
var TORN_APPEND_CUT_BYTES = 40;
var PROBE_DIRS = Object.freeze({
  "MHRC-RCT-001": "rct001",
  "MHRC-RCT-002": "rct002",
  "MHRC-RCT-003": "rct003",
  "MHRC-RCT-004": "rct004",
  "MHRC-RCT-005": "rct005"
});
var JOURNAL_LEAF = "journal-lines";
var CHECKPOINT_LEAF = "checkpoint-state";
var CHECKPOINT_SCHEMA = "guild.receipt_checkpoint.v1";
function makeProbePaths(parent, name) {
  const dir = path27.join(parent, name);
  fs23.mkdirSync(dir, { recursive: true });
  return { dir, journal: path27.join(dir, JOURNAL_LEAF), checkpoint: path27.join(dir, CHECKPOINT_LEAF) };
}
function probeInput(identity, runId, over) {
  const base = makeReceiptInput({
    run_id: runId,
    operation_id: "op-1",
    correlation_id: "corr-op-1",
    event_id: "evt-1",
    event_name: "receipt.append",
    outcome_type: "guild.receipt_outcome.v1",
    disposition: "succeeded",
    observation_state: "checked_clean",
    input_hash: `sha256:${"1".repeat(64)}`,
    output_hash: `sha256:${"2".repeat(64)}`,
    terminal: false,
    recorded_at: PROBE_RECORDED_AT,
    observed_at: PROBE_RECORDED_AT,
    versions: {
      host_id: identity.host_id,
      host_version: identity.host_version,
      runtime_version: identity.runtime_version,
      source_version: MH06_SOURCE_VERSION,
      contract_version: RECEIPT_CONTRACT_VERSION
    }
  });
  return { ...base, ...over };
}
function evidenceBindings(identity, runId, stableId2, record) {
  return {
    scenario_id: stableId2,
    run_id: runId,
    operation_id: record.operation_id,
    correlation_id: record.correlation_id,
    sequence: record.sequence,
    source_version: MH06_SOURCE_VERSION,
    runtime_version: identity.runtime_version,
    record_hash: record.record_hash
  };
}
function tornAppendIo(realIo, cutAfterBytes) {
  return {
    // Name every required method explicitly. Besides making the sabotage seam
    // honest under transpilers that do not preserve enumerable method
    // descriptors through object spread, this prevents a missing method from
    // surfacing later as an unrelated journal-authority failure.
    readAll: realIo.readAll,
    writeCheckpoint: realIo.writeCheckpoint,
    truncate: realIo.truncate,
    acquireLock: realIo.acquireLock,
    releaseLock: realIo.releaseLock,
    appendLine(journalPath, text, bound) {
      realIo.appendLine(journalPath, text.slice(0, cutAfterBytes), bound);
      throw new Error("receipt persistence was interrupted before the record was complete");
    }
  };
}
function layDownSealedJournal(port, paths, records, runId) {
  fs23.writeFileSync(paths.journal, `${records.map((record) => JSON.stringify(record)).join("\n")}
`, "utf8");
  const last = records[records.length - 1];
  const checkpoint = {};
  checkpoint["schema_version"] = CHECKPOINT_SCHEMA;
  checkpoint["run_id"] = runId;
  checkpoint["last_sequence"] = last.sequence;
  checkpoint["last_event_id"] = last.event_id;
  checkpoint["record_count"] = records.length;
  checkpoint["updated_at"] = last.recorded_at;
  checkpoint["contract_version"] = RECEIPT_CONTRACT_VERSION;
  fs23.writeFileSync(paths.checkpoint, `${JSON.stringify(checkpoint, null, 2)}
`, "utf8");
  const read = port.readCheckpointState(paths.checkpoint);
  if (read.state !== "present") {
    throw new Error(`the laid-down checkpoint reads "${read.state}" through the production reader`);
  }
}
function strictlyIncreasing(values) {
  for (let index = 1; index < values.length; index += 1) {
    if (values[index] <= values[index - 1]) return false;
  }
  return true;
}
function allDistinct(values) {
  const seen = [];
  for (const value of values) {
    if (seen.indexOf(value) !== -1) return false;
    seen.push(value);
  }
  return true;
}
function probeAppendOrder(port, workspace, identity, runId) {
  const paths = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-001"]);
  const appends = [1, 2, 3].map(
    (n) => port.appendReceipt(
      paths,
      probeInput(identity, runId, {
        scenario_id: "MHRC-RCT-001",
        operation_id: `op-${n}`,
        correlation_id: `corr-op-${n}`,
        event_id: `evt-${n}`,
        causation_id: n === 1 ? null : `evt-${n - 1}`
      })
    )
  );
  const lockPath2 = port.journalLockPath(paths);
  const lockFailure = port.acquireJournalLock(lockPath2, port.defaultJournalIo, {
    lock_max_attempts: 1,
    lock_wait_ms: 0
  });
  const contention = (() => {
    try {
      const attempted = port.appendReceipt(
        paths,
        probeInput(identity, runId, {
          scenario_id: "MHRC-RCT-001",
          operation_id: "op-4",
          correlation_id: "corr-op-4",
          event_id: "evt-4",
          causation_id: "evt-3"
        }),
        port.defaultJournalIo,
        { lock_max_attempts: 2, lock_wait_ms: 0 }
      );
      return { contended: attempted, underContention: port.scanReceiptJournal(paths.journal) };
    } finally {
      if (lockFailure === null) port.releaseJournalLock(lockPath2, port.defaultJournalIo);
    }
  })();
  const contended = contention.contended;
  const scan = port.scanReceiptJournal(paths.journal);
  const firstSequenceOf = {};
  for (const record of scan.records) {
    if (firstSequenceOf[record.event_id] === void 0) firstSequenceOf[record.event_id] = record.sequence;
  }
  const durable = appends.filter((outcome) => outcome.durable && outcome.record !== null);
  const sequences = durable.map((outcome) => outcome.sequence);
  const operations = durable.map((outcome) => outcome.operation_id);
  const causalOrder = scan.records.map((record) => ({
    event_id: record.event_id,
    sequence: record.sequence,
    causation_id: record.causation_id,
    cause_sequence: record.causation_id === null ? null : firstSequenceOf[record.causation_id] ?? null
  }));
  const last = durable.length === 0 ? null : durable[durable.length - 1];
  const lastRecord = last === null ? null : last.record;
  const observed = {
    ...evidenceBindings(identity, runId, "MHRC-RCT-001", {
      operation_id: last === null ? "" : last.operation_id,
      correlation_id: lastRecord === null ? "" : lastRecord.correlation_id,
      sequence: last === null || last.sequence === null ? 0 : last.sequence,
      record_hash: lastRecord === null ? "" : lastRecord.record_hash
    }),
    lock_acquired_by_competitor: lockFailure === null,
    durable_sequences: [...sequences],
    durable_operation_ids: [...operations],
    causal_order: causalOrder,
    journal_integrity: scan.integrity,
    record_count: scan.record_count,
    last_sequence: scan.last_sequence,
    duplicate_sequences: [...scan.duplicate_sequences],
    regressing_sequences: [...scan.regressing_sequences],
    order_violations: scan.order_violations.length,
    split_lineages: [...scan.split_lineages],
    run_ids: [...scan.run_ids],
    contended_append: {
      disposition: contended.disposition,
      durable: contended.durable,
      sequence: contended.sequence,
      failure_code: contended.failure === null ? null : contended.failure.code
    },
    record_count_after_contention: contention.underContention.record_count
  };
  const satisfied = sequences.length >= 3 && sequences[0] === 1 && strictlyIncreasing(sequences) && allDistinct(operations) && scan.duplicate_sequences.length === 0 && scan.regressing_sequences.length === 0 && scan.order_violations.length === 0 && scan.integrity === "intact" && scan.split_lineages.length === 0 && scan.run_ids.length === 1 && lockFailure === null && contended.disposition !== "succeeded" && contended.durable === false && contended.sequence === null && contended.failure !== null && contention.underContention.record_count === scan.record_count && causalOrder.every(
    (entry) => entry.causation_id === null || entry.cause_sequence !== null && entry.cause_sequence < entry.sequence
  );
  return { satisfied, observed };
}
function probeInterruptedAppend(port, workspace, identity, runId) {
  const paths = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-002"]);
  const prior = port.appendReceipt(
    paths,
    probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-002",
      operation_id: "op-1",
      correlation_id: "corr-op-1",
      event_id: "evt-1"
    })
  );
  const interrupted = port.appendReceipt(
    paths,
    probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-002",
      operation_id: "op-2",
      correlation_id: "corr-op-2",
      event_id: "evt-2",
      causation_id: "evt-1"
    }),
    tornAppendIo(port.defaultJournalIo, TORN_APPEND_CUT_BYTES)
  );
  const post = port.scanReceiptJournal(paths.journal);
  const checkpoint = port.readCheckpointState(paths.checkpoint);
  const subsequent = port.appendReceipt(
    paths,
    probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-002",
      operation_id: "op-3",
      correlation_id: "corr-op-3",
      event_id: "evt-3"
    })
  );
  const priorRecord = prior.record;
  const observed = {
    ...evidenceBindings(identity, runId, "MHRC-RCT-002", {
      operation_id: prior.operation_id,
      correlation_id: priorRecord === null ? "" : priorRecord.correlation_id,
      sequence: prior.sequence === null ? 0 : prior.sequence,
      record_hash: priorRecord === null ? "" : priorRecord.record_hash
    }),
    prior: { disposition: prior.disposition, durable: prior.durable, sequence: prior.sequence },
    interrupted: {
      disposition: interrupted.disposition,
      durable: interrupted.durable,
      sequence: interrupted.sequence,
      failure_code: interrupted.failure === null ? null : interrupted.failure.code,
      observation_state: interrupted.observation_state,
      blocks_dependent_completion: interrupted.blocks_dependent_completion
    },
    post_fault: {
      integrity: post.integrity,
      record_count: post.record_count,
      last_sequence: post.last_sequence,
      rejected: post.rejected.map((entry) => ({ line_number: entry.line_number, reason: entry.reason })),
      observation_state: post.observation_state,
      blocks_clean_close: post.blocks_clean_close
    },
    checkpoint_after_fault: {
      state: checkpoint.state,
      last_sequence: checkpoint.checkpoint === null ? null : checkpoint.checkpoint.last_sequence,
      record_count: checkpoint.checkpoint === null ? null : checkpoint.checkpoint.record_count,
      last_event_id: checkpoint.checkpoint === null ? null : checkpoint.checkpoint.last_event_id
    },
    subsequent_append: {
      disposition: subsequent.disposition,
      durable: subsequent.durable,
      failure_code: subsequent.failure === null ? null : subsequent.failure.code
    }
  };
  const satisfied = prior.durable === true && interrupted.disposition !== "succeeded" && interrupted.durable === false && interrupted.sequence === null && interrupted.failure !== null && post.record_count === 1 && post.last_sequence === prior.sequence && post.rejected.length >= 1 && post.integrity !== "intact" && post.blocks_clean_close === true && checkpoint.state === "present" && checkpoint.checkpoint !== null && checkpoint.checkpoint.last_sequence === prior.sequence && checkpoint.checkpoint.record_count === 1 && subsequent.disposition !== "succeeded" && subsequent.durable === false;
  return { satisfied, observed };
}
function probeObservationLoss(port, workspace, identity, runId) {
  const paths = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-003"]);
  const absent2 = port.scanReceiptJournal(paths.journal);
  const recorded = port.appendReceipt(
    paths,
    probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-003",
      operation_id: "op-observation-loss",
      correlation_id: "corr-op-observation-loss",
      event_id: "evt-observation-loss",
      disposition: "failed",
      observation_state: "observation_failed",
      affected_event_range: { from: 2, to: 4 },
      output_hash: null,
      observed_at: null
    })
  );
  const post = port.scanReceiptJournal(paths.journal);
  const record = recorded.record;
  const observed = {
    ...evidenceBindings(identity, runId, "MHRC-RCT-003", {
      operation_id: recorded.operation_id,
      correlation_id: record === null ? "" : record.correlation_id,
      sequence: recorded.sequence === null ? 0 : recorded.sequence,
      record_hash: record === null ? "" : record.record_hash
    }),
    absent_journal: {
      integrity: absent2.integrity,
      observation_state: absent2.observation_state,
      blocks_clean_close: absent2.blocks_clean_close,
      record_count: absent2.record_count
    },
    recorded: {
      disposition: recorded.disposition,
      durable: recorded.durable,
      observation_state: recorded.observation_state,
      blocks_dependent_completion: recorded.blocks_dependent_completion,
      affected_event_range: record === null ? null : record.affected_event_range
    },
    post: {
      integrity: post.integrity,
      observation_state: post.observation_state,
      blocks_clean_close: post.blocks_clean_close,
      record_count: post.record_count
    }
  };
  const range = record === null ? null : record.affected_event_range;
  const satisfied = absent2.observation_state === "not_observed" && absent2.blocks_clean_close === true && recorded.durable === true && recorded.disposition !== "succeeded" && recorded.observation_state === "observation_failed" && recorded.blocks_dependent_completion === true && range !== null && Number.isInteger(range.from) && Number.isInteger(range.to) && range.from >= 1 && range.from <= range.to && post.observation_state === "observation_failed" && post.blocks_clean_close === true;
  return { satisfied, observed };
}
function probeSequenceGaps(port, workspace, identity, runId) {
  const paths = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-004"]);
  const seal = (sequence) => port.sealReceiptRecord({
    ...probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-004",
      operation_id: `op-${sequence}`,
      correlation_id: `corr-op-${sequence}`,
      event_id: `evt-${sequence}`
    }),
    sequence
  });
  layDownSealedJournal(port, paths, [seal(1), seal(3), seal(5)], runId);
  const offered = seal(2);
  const out = port.reconcileReceiptJournal({
    journalPath: paths.journal,
    checkpointPath: paths.checkpoint,
    run_id: runId,
    producerCheckpoint: { last_sequence: 5, record_count: 5 },
    reconciled_at: PROBE_RECONCILED_AT,
    recovered: [offered]
  });
  const placed = out.reconciled_order.find((entry) => entry.sequence === offered.sequence);
  const offeredIdentity = {
    sequence: offered.sequence,
    event_id: offered.event_id,
    operation_id: offered.operation_id,
    correlation_id: offered.correlation_id
  };
  const recoveredIdentity = placed === void 0 ? null : {
    sequence: placed.sequence,
    event_id: placed.event_id,
    operation_id: placed.event_id === offered.event_id ? offered.operation_id : null,
    correlation_id: placed.event_id === offered.event_id ? offered.correlation_id : null
  };
  const observed = {
    ...evidenceBindings(identity, runId, "MHRC-RCT-004", {
      operation_id: offered.operation_id,
      correlation_id: offered.correlation_id,
      sequence: offered.sequence,
      record_hash: offered.record_hash
    }),
    disposition: out.disposition,
    gaps: out.gaps.map((gap) => ({
      from: gap.from,
      to: gap.to,
      recovered: gap.recovered,
      observation_state: gap.observation_state
    })),
    recovered_sequences: [...out.recovered_sequences],
    unresolved_sequences: [...out.unresolved_sequences],
    rejected_recoveries: out.rejected_recoveries.map((entry) => ({
      sequence: entry.sequence,
      event_id: entry.event_id,
      reason: entry.reason
    })),
    reconciled_order: out.reconciled_order.map((entry) => ({ sequence: entry.sequence, event_id: entry.event_id })),
    offered_identity: offeredIdentity,
    recovered_identity: recoveredIdentity,
    checkpoint_before: {
      state: out.checkpoint_before_state,
      last_sequence: out.checkpoint_before === null ? null : out.checkpoint_before.last_sequence,
      record_count: out.checkpoint_before === null ? null : out.checkpoint_before.record_count,
      last_event_id: out.checkpoint_before === null ? null : out.checkpoint_before.last_event_id
    },
    checkpoint_after: {
      last_sequence: out.checkpoint_after.last_sequence,
      record_count: out.checkpoint_after.record_count,
      last_event_id: out.checkpoint_after.last_event_id
    },
    checkpoint_disagreements: out.checkpoint_disagreements.map((entry) => ({
      code: entry.code,
      expected: entry.expected,
      actual: entry.actual
    })),
    blocks_clean_close: out.blocks_clean_close,
    merged_observation_state: out.merged_observation_state,
    merged_integrity: out.merged_integrity
  };
  const inGap = (sequence, recovered) => out.gaps.some((gap) => gap.recovered === recovered && sequence >= gap.from && sequence <= gap.to);
  const satisfied = out.disposition === "degraded" && out.gaps.length >= 1 && out.gaps.every((gap) => Number.isInteger(gap.from) && Number.isInteger(gap.to) && gap.from <= gap.to) && out.gaps.every((gap) => gap.recovered === true || gap.observation_state === "not_observed") && out.recovered_sequences.length >= 1 && out.unresolved_sequences.length >= 1 && out.recovered_sequences.every((sequence) => out.unresolved_sequences.indexOf(sequence) === -1) && out.recovered_sequences.every((sequence) => inGap(sequence, true)) && out.unresolved_sequences.every((sequence) => inGap(sequence, false)) && out.rejected_recoveries.length === 0 && strictlyIncreasing(out.reconciled_order.map((entry) => entry.sequence)) && out.recovered_sequences.every(
    (sequence) => out.reconciled_order.some((entry) => entry.sequence === sequence)
  ) && recoveredIdentity !== null && recoveredIdentity.event_id === offeredIdentity.event_id && recoveredIdentity.sequence === offeredIdentity.sequence && recoveredIdentity.operation_id === offeredIdentity.operation_id && recoveredIdentity.correlation_id === offeredIdentity.correlation_id && out.checkpoint_before_state === "present" && out.checkpoint_before !== null && out.checkpoint_after.record_count > out.checkpoint_before.record_count && out.blocks_clean_close === true;
  return { satisfied, observed };
}
function probeDuplicateDelivery(port, workspace, identity, runId) {
  const paths = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-005"]);
  const seal = (sequence, eventId, over = {}) => port.sealReceiptRecord({
    ...probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-005",
      operation_id: "op-duplicated",
      correlation_id: "corr-op-duplicated",
      event_id: eventId,
      ...over
    }),
    sequence
  });
  const first = seal(1, "evt-delivery-a");
  const second = seal(2, "evt-delivery-b");
  layDownSealedJournal(port, paths, [first, second], runId);
  const out = port.reconcileReceiptJournal({
    journalPath: paths.journal,
    checkpointPath: paths.checkpoint,
    run_id: runId,
    producerCheckpoint: { last_sequence: 2, record_count: 2 },
    reconciled_at: PROBE_RECONCILED_AT
  });
  const mismatchPaths = makeProbePaths(paths.dir, "payload-mismatch");
  const conflicting = seal(2, "evt-delivery-c", { input_hash: `sha256:${"3".repeat(64)}` });
  layDownSealedJournal(port, mismatchPaths, [first, conflicting], runId);
  const mismatch = port.reconcileReceiptJournal({
    journalPath: mismatchPaths.journal,
    checkpointPath: mismatchPaths.checkpoint,
    run_id: runId,
    producerCheckpoint: { last_sequence: 2, record_count: 2 },
    reconciled_at: PROBE_RECONCILED_AT
  });
  const observed = {
    ...evidenceBindings(identity, runId, "MHRC-RCT-005", {
      operation_id: first.operation_id,
      correlation_id: first.correlation_id,
      sequence: first.sequence,
      record_hash: first.record_hash
    }),
    disposition: out.disposition,
    duplicates: out.duplicates.map((group) => ({
      operation_id: group.operation_id,
      event_ids: [...group.event_ids],
      authoritative_event_id: group.authoritative_event_id,
      payload_hash: group.payload_hash,
      effects_applied: group.effects_applied
    })),
    conflicts: out.conflicts.map((group) => ({
      operation_id: group.operation_id,
      payload_hashes: [...group.payload_hashes],
      reason: group.reason
    })),
    event_identity_conflicts: out.event_identity_conflicts.map((entry) => ({
      event_id: entry.event_id,
      sequences: [...entry.sequences]
    })),
    authoritative_effect_count: out.authoritative_effect_count,
    blocks_clean_close: out.blocks_clean_close,
    mismatch_probe: {
      disposition: mismatch.disposition,
      duplicates: mismatch.duplicates.length,
      conflicts: mismatch.conflicts.map((group) => ({
        operation_id: group.operation_id,
        payload_hashes: [...group.payload_hashes],
        reason: group.reason
      })),
      blocks_clean_close: mismatch.blocks_clean_close
    }
  };
  const satisfied = out.disposition === "succeeded" && out.duplicates.length === 1 && out.duplicates.every(
    (group) => group.operation_id.length > 0 && group.payload_hash.length > 0 && group.event_ids.length >= 2 && allDistinct(group.event_ids) && group.event_ids.indexOf(group.authoritative_event_id) !== -1 && group.effects_applied === 1
  ) && out.authoritative_effect_count === 1 && out.conflicts.length === 0 && out.event_identity_conflicts.length === 0 && out.blocks_clean_close === false && mismatch.disposition !== "succeeded" && mismatch.conflicts.length >= 1 && mismatch.conflicts.every(
    (group) => group.reason === "payload_hash_mismatch" && group.payload_hashes.length >= 2 && allDistinct(group.payload_hashes)
  ) && mismatch.blocks_clean_close === true;
  return { satisfied, observed };
}
var PROBES = Object.freeze({
  "MHRC-RCT-001": probeAppendOrder,
  "MHRC-RCT-002": probeInterruptedAppend,
  "MHRC-RCT-003": probeObservationLoss,
  "MHRC-RCT-004": probeSequenceGaps,
  "MHRC-RCT-005": probeDuplicateDelivery
});

// src/domains/telemetry/capture/guild-trace-events.ts
var ANALYSIS_EVENT_CLASSES = Object.freeze([
  "run_started",
  "run_closed",
  "run_attachment_resolved",
  "config_snapshot_written",
  "prompt_received",
  "prompt_normalized",
  "clarifying_question_asked",
  "implementation_authorized",
  "agent_dispatched",
  "agent_prompt_sent",
  "agent_response_received",
  "agent_handoff_written",
  "knowledge_lookup_started",
  "knowledge_lookup_result",
  "memory_lookup_started",
  "memory_lookup_result",
  "tool_call_started",
  "tool_call_finished",
  "tool_call_denied",
  "tool_call_failed",
  "loop_entered",
  "loop_iteration",
  "loop_exited",
  "loop_cap_hit",
  "phase_entered",
  "phase_concluded",
  "gate_started",
  "gate_concluded",
  "instruction_violation_detected",
  "user_steering_received",
  "correction_applied",
  "repeated_failure_detected",
  "recommendation_created",
  "recommendation_routed",
  "bug_report_prompted"
]);
var GUILD_TRACE_SCHEMA_VERSIONS = Object.freeze([
  "guild.trace.dispatch.v1",
  "guild.trace.recall.v1",
  "guild.trace.recall_decision.v1",
  "guild.trace.config_resolution.v1",
  "guild.trace.security_decision.v1",
  "guild.trace.degradation.v1",
  "guild.trace.model_inspection.v1",
  "guild.trace.analysis.v2"
]);
var ANALYSIS_CLASS_REQUIREMENTS = Object.freeze({
  run_started: ["run_scope"],
  run_closed: ["run_scope"],
  run_attachment_resolved: ["run_scope", "signature"],
  config_snapshot_written: [],
  prompt_received: ["prompt_hash", "redaction", "span_id"],
  prompt_normalized: ["prompt_hash", "redaction", "span_id"],
  clarifying_question_asked: ["prompt_hash", "redaction", "span_id"],
  implementation_authorized: ["span_id", "signature"],
  agent_dispatched: ["task_id", "span_id"],
  agent_prompt_sent: ["prompt_hash", "redaction", "span_id", "task_id"],
  agent_response_received: ["span_id"],
  agent_handoff_written: ["task_id", "span_id", "payload_ref"],
  knowledge_lookup_started: ["span_id", "prompt_hash"],
  knowledge_lookup_result: ["span_id", "prompt_hash"],
  memory_lookup_started: ["span_id", "prompt_hash"],
  memory_lookup_result: ["span_id", "prompt_hash"],
  tool_call_started: ["span_id"],
  tool_call_finished: ["span_id", "duration_ms"],
  tool_call_denied: ["span_id", "signature"],
  tool_call_failed: ["span_id", "duration_ms"],
  loop_entered: ["span_id", "signature"],
  loop_iteration: ["span_id", "signature"],
  loop_exited: ["span_id", "signature"],
  loop_cap_hit: ["span_id", "signature"],
  phase_entered: ["span_id", "phase"],
  phase_concluded: ["span_id", "phase"],
  gate_started: ["span_id", "signature"],
  gate_concluded: ["span_id", "signature"],
  instruction_violation_detected: ["span_id", "signature"],
  user_steering_received: ["span_id", "signature"],
  correction_applied: ["span_id", "signature"],
  repeated_failure_detected: ["span_id", "signature"],
  recommendation_created: ["span_id", "signature"],
  recommendation_routed: ["span_id", "signature"],
  bug_report_prompted: ["span_id", "signature"]
});
var TOOL_DENIAL_CAUSES = Object.freeze(["policy", "user", "host_unavailable", "capability_absent"]);
var TOOL_DENIAL_SIGNATURE = new RegExp(`^(?:${TOOL_DENIAL_CAUSES.join("|")}):[A-Za-z0-9_.:-]{1,200}$`);
function requireFields(e, eventClass) {
  const missing = ANALYSIS_CLASS_REQUIREMENTS[eventClass].filter((key) => e[key] === void 0);
  return missing.length === 0 ? { ok: true } : { ok: false, reason: `${eventClass} requires ${missing.join(", ")}` };
}
function classValidator(eventClass, extra) {
  return (e) => {
    const required = requireFields(e, eventClass);
    if (!required.ok || !extra) return required;
    const reason = extra(e);
    return reason === null ? { ok: true } : { ok: false, reason: `${eventClass}: ${reason}` };
  };
}
var redactedPrompt = (e) => e["redaction"] === "none" ? "redaction must be redacted|omitted for a prompt-bearing class" : null;
var ANALYSIS_CLASS_VALIDATORS = Object.freeze(
  Object.fromEntries(ANALYSIS_EVENT_CLASSES.map((eventClass) => {
    switch (eventClass) {
      case "run_attachment_resolved":
        return [eventClass, classValidator(eventClass, (e) => String(e["signature"]).startsWith(`${e["run_scope"]}:`) ? null : "signature must start with <run_scope>:")];
      case "config_snapshot_written":
        return [eventClass, classValidator(eventClass, (e) => e["config_snapshot_ref"] === void 0 && e["payload_ref"] === void 0 ? "requires config_snapshot_ref or payload_ref" : null)];
      case "prompt_received":
      case "prompt_normalized":
      case "clarifying_question_asked":
      case "agent_prompt_sent":
        return [eventClass, classValidator(eventClass, redactedPrompt)];
      case "tool_call_denied":
        return [eventClass, classValidator(eventClass, (e) => e["status"] !== "denied" ? "status must be denied" : !TOOL_DENIAL_SIGNATURE.test(String(e["signature"])) ? `signature must be <${TOOL_DENIAL_CAUSES.join("|")}>:<tool>[:<action>]` : null)];
      case "instruction_violation_detected":
      case "user_steering_received":
      case "correction_applied":
      case "repeated_failure_detected":
      case "recommendation_created":
      case "recommendation_routed":
      case "bug_report_prompted":
        return [eventClass, classValidator(eventClass, (e) => /^\S{1,256}$/.test(String(e["signature"])) ? null : "signature must be 1-256 non-whitespace chars")];
      case "tool_call_failed":
        return [eventClass, classValidator(eventClass, (e) => e["status"] !== "error" ? "status must be error" : null)];
      default:
        return [eventClass, classValidator(eventClass)];
    }
  }))
);

// src/domains/telemetry/capture/guild-trace-emit.ts
init_state();

// src/domains/telemetry/capture/task-cell-telemetry.ts
init_kernel();
init_state();
var TASK_CELL_LIFECYCLE_EVENTS = Object.freeze([
  "spawn_started",
  "spawned",
  "ready",
  "assignment_delivered",
  "assignment_acknowledged",
  "running",
  "handoff_submitted",
  "handoff_validated",
  "handoff_accepted",
  "termination_started",
  "terminated",
  "failed",
  "cancelled",
  "timed_out",
  "rejected",
  "orphaned",
  "reaped"
]);
var EVENT_NAMES = new Set(TASK_CELL_LIFECYCLE_EVENTS);

// src/domains/telemetry/analysis/run-analysis.ts
init_state();

// src/domains/telemetry/analysis/run-analysis-records.ts
var path28 = __toESM(require("node:path"));
init_kernel();
init_state();
var SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
var REQUIRED_COVERAGE = Object.freeze(["prompt", "agent", "tool", "phase", "loop", "gate", "close"]);
var COMPLETENESS_REQUIREMENTS = Object.freeze(["run identity", "plugin-config-snapshot.json", "trace parseability", "trace validity", ...REQUIRED_COVERAGE]);
var DETECTOR_IDS = Object.freeze([
  "clarification",
  "instruction_following",
  "knowledge_memory",
  "outcome_quality",
  "prompt_action_latency",
  "recommendation_scope",
  "redundant_prompt",
  "repeated_mistake",
  "steering",
  "tool_coverage",
  "usage_outlier",
  "workflow_churn"
]);
var USAGE_METRICS = Object.freeze(["input", "output", "cached", "cost_usd", "duration_ms"]);
function asRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}
var RECOMMENDATION_SCOPES = sealSet(["plugin", "project"]);
var RECOMMENDATION_STATUSES = sealSet(["proposed", "accepted", "filed", "queued", "rejected", "implemented", "superseded"]);
var SEVERITY_VALUES = sealSet(["low", "medium", "high"]);
var FINDING_KINDS = sealSet(["instruction_violation", "repeated_failure", "runaway_repetition", "tool_gap", "workflow_churn", "prompt_inefficiency", "telemetry_gap"]);
function validEvidenceRef(value) {
  if (!value.startsWith(`${GUILD_DIR_NAME}/`) || value.includes("\\") || /[\0\r\n]/.test(value)) return false;
  const filePart = value.split("#", 1)[0];
  const normalized = path28.posix.normalize(filePart);
  return normalized === filePart && !normalized.split("/").includes("..");
}
function evidenceRunId(value) {
  const match = /^\.guild\/runs\/([^/]+)\//.exec(value.split("#", 1)[0]);
  return match?.[1] ?? null;
}
function nonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}
function integerAtLeast(value, minimum) {
  return typeof value === "number" && Number.isInteger(value) && value >= minimum;
}
function hasOnlyKeys(value, allowed) {
  return Object.keys(value).every((key) => allowed.has(key));
}
var EVENT_CLASS_CATEGORY = Object.freeze({
  run_started: null,
  run_closed: "close",
  run_attachment_resolved: null,
  config_snapshot_written: null,
  prompt_received: "prompt",
  prompt_normalized: "prompt",
  clarifying_question_asked: "prompt",
  implementation_authorized: "gate",
  agent_dispatched: "agent",
  agent_prompt_sent: "agent",
  agent_response_received: "agent",
  agent_handoff_written: "agent",
  knowledge_lookup_started: "knowledge",
  knowledge_lookup_result: "knowledge",
  memory_lookup_started: "memory",
  memory_lookup_result: "memory",
  tool_call_started: "tool",
  tool_call_finished: "tool",
  tool_call_denied: "tool",
  tool_call_failed: "tool",
  loop_entered: "loop",
  loop_iteration: "loop",
  loop_exited: "loop",
  loop_cap_hit: "loop",
  phase_entered: "phase",
  phase_concluded: "phase",
  gate_started: "gate",
  gate_concluded: "gate",
  instruction_violation_detected: "steering",
  user_steering_received: "steering",
  correction_applied: "correction",
  repeated_failure_detected: "correction",
  recommendation_created: null,
  recommendation_routed: null,
  bug_report_prompted: null
});

// src/domains/telemetry/analysis/run-analysis-detectors.ts
init_state();
var HASH_REF = /^sha256:[a-f0-9]{64}$/;
var SIDECAR_MAX_BYTES = 1024 * 1024;
var PROJECT_CAPABILITY_KINDS = Object.freeze({
  skill: "create_skill",
  agent: "create_agent",
  workflow: "update_workflow",
  knowledge: "update_knowledge",
  settings: "change_settings"
});
var PLUGIN_CAPABILITY_KINDS = Object.freeze({
  plugin_behavior: "tooling_gap",
  plugin_invariant: "bug_report"
});
var SIDECAR_CARRIERS = Object.freeze({
  "guild.analysis_declaration.v1": ["run_started", "implementation_authorized"],
  "guild.instruction_evidence.v1": ["gate_concluded"],
  "guild.outcome_record.v1": ["gate_concluded"],
  "guild.capability_evidence.v1": ["tool_call_denied", "tool_call_failed"],
  "guild.lookup_result.v1": ["knowledge_lookup_result", "memory_lookup_result"],
  "guild.prompt_context.v1": ["prompt_normalized", "agent_prompt_sent"],
  "guild.phase_cursor.v1": ["run_closed", "phase_concluded"]
});
var SIDECAR_CARRIER_CLASSES = new Set(Object.values(SIDECAR_CARRIERS).flat());
var arrayOf = (value, test) => Array.isArray(value) && value.every(test);
var keysOf = (...keys) => /* @__PURE__ */ new Set(["schema_version", "run_id", ...keys]);
var hashRef = (value) => typeof value === "string" && HASH_REF.test(value);
var runEvidenceRef = (runId) => (value) => typeof value === "string" && validEvidenceRef(value) && evidenceRunId(value) === runId;
var SIDECAR_VALIDATORS = Object.freeze({
  "guild.analysis_declaration.v1": (v) => {
    const instructions = Array.isArray(v["instructions"]) ? v["instructions"].map(asRecord) : null;
    return hasOnlyKeys(v, keysOf("assessed_input_hash", "assessed_input_ref", "instructions", "instructions_complete", "clarification_required_tasks", "required_phases")) && hashRef(v["assessed_input_hash"]) && nonEmptyString(v["assessed_input_ref"]) && instructions !== null && instructions.every((item) => hasOnlyKeys(item, /* @__PURE__ */ new Set(["instruction_id", "requirement_hash"])) && typeof item["instruction_id"] === "string" && SAFE_ID.test(item["instruction_id"]) && hashRef(item["requirement_hash"])) && new Set(instructions.map((item) => item["instruction_id"])).size === instructions.length && typeof v["instructions_complete"] === "boolean" && arrayOf(v["clarification_required_tasks"], nonEmptyString) && arrayOf(v["required_phases"], nonEmptyString);
  },
  "guild.instruction_evidence.v1": (v, runId) => hasOnlyKeys(v, keysOf("instruction_id", "requirement_hash", "verifier_kind", "verifier_ref", "result", "verified_input_hash", "verification_input_ref", "evidence_refs")) && typeof v["instruction_id"] === "string" && SAFE_ID.test(v["instruction_id"]) && hashRef(v["requirement_hash"]) && ["done_when", "configured_check", "review_gate"].includes(String(v["verifier_kind"])) && runEvidenceRef(runId)(v["verifier_ref"]) && ["passed", "failed", "unobservable"].includes(String(v["result"])) && hashRef(v["verified_input_hash"]) && nonEmptyString(v["verification_input_ref"]) && arrayOf(v["evidence_refs"], runEvidenceRef(runId)),
  "guild.outcome_record.v1": (v) => hasOnlyKeys(v, keysOf("kind", "result", "verified_input_hash", "reopen_transitions", "findings_complete", "unresolved_finding_ids")) && ["review", "verify"].includes(String(v["kind"])) && ["passed", "failed"].includes(String(v["result"])) && hashRef(v["verified_input_hash"]) && integerAtLeast(v["reopen_transitions"], 0) && typeof v["findings_complete"] === "boolean" && arrayOf(v["unresolved_finding_ids"], (id2) => typeof id2 === "string" && SAFE_ID.test(id2)),
  "guild.capability_evidence.v1": (v, runId) => hasOnlyKeys(v, keysOf("action_signature", "owner", "capability_kind", "target", "evidence_refs")) && typeof v["action_signature"] === "string" && /^\S{1,256}$/.test(v["action_signature"]) && (v["owner"] === "project" && String(v["capability_kind"]) in PROJECT_CAPABILITY_KINDS || v["owner"] === "plugin" && String(v["capability_kind"]) in PLUGIN_CAPABILITY_KINDS) && typeof v["target"] === "string" && SAFE_ID.test(v["target"]) && arrayOf(v["evidence_refs"], runEvidenceRef(runId)),
  "guild.lookup_result.v1": (v, runId) => hasOnlyKeys(v, keysOf("outcome", "result_ref")) && ["hit", "miss"].includes(String(v["outcome"])) && runEvidenceRef(runId)(v["result_ref"]),
  "guild.prompt_context.v1": (v) => hasOnlyKeys(v, keysOf("prompt_hash", "context_hash", "retry_authorized")) && nonEmptyString(v["prompt_hash"]) && hashRef(v["context_hash"]) && typeof v["retry_authorized"] === "boolean",
  "guild.phase_cursor.v1": (v) => hasOnlyKeys(v, keysOf("visited_phases", "bypassed_phases")) && arrayOf(v["visited_phases"], nonEmptyString) && arrayOf(v["bypassed_phases"], nonEmptyString)
});

// src/domains/telemetry/capture/trace-capture-v3.ts
init_kernel();
init_security();

// src/domains/telemetry/analysis/trace-analysis-v3.ts
var TRACE_ANALYSIS_V3_SCHEMA = "guild.trace.analysis.v3";
var TRACE_EVENT_CLASSES = Object.freeze([
  "prompt",
  "dispatch",
  "request_started",
  "request_completed",
  "handoff",
  "phase",
  "obligation",
  "transfer",
  "knowledge",
  "retrieval",
  "loss"
]);
var TRACE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
var HASH_RE = /^sha256:[a-f0-9]{64}$/;
var TIME_RE = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:[Zz]|[+-](\d{2}):(\d{2}))$/;
var REL_PATH_RE = /^(?!\/)(?!.*(?:^|\/)\.{1,2}(?:\/|$))(?!.*[\\%\x00-\x1f])[^:]+$/u;
var own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
var isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
var fail = (errs, at, msg) => {
  errs.push(`${at}: ${msg}`);
};
var cpLength = (s) => [...s].length;
function isRfc3339(v) {
  const m = TIME_RE.exec(v);
  if (!m) return false;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map(Number);
  const daysIn = [31, y % 4 === 0 && y % 100 !== 0 || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn[mo - 1] || h > 23 || mi > 59 || s > 59) return false;
  if (m[7] !== void 0 && (Number(m[7]) > 23 || Number(m[8]) > 59)) return false;
  return true;
}
var id = (v, at, e) => {
  if (typeof v !== "string" || !TRACE_ID_RE.test(v)) fail(e, at, "not an id");
};
var hash = (v, at, e) => {
  if (typeof v !== "string" || !HASH_RE.test(v)) fail(e, at, "not a sha256 hash");
};
var time = (v, at, e) => {
  if (typeof v !== "string" || !isRfc3339(v)) fail(e, at, "not a date-time");
};
var str = (v, at, e) => {
  if (typeof v !== "string" || cpLength(v) < 1 || cpLength(v) > 4096) fail(e, at, "not a bounded string");
};
var int0 = (v, at, e) => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0) fail(e, at, "not a non-negative integer");
};
var num0 = (v, at, e) => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) fail(e, at, "not a non-negative number");
};
var bool = (v, at, e) => {
  if (typeof v !== "boolean") fail(e, at, "not a boolean");
};
var konst = (c) => (v, at, e) => {
  if (v !== c) fail(e, at, `must equal ${c}`);
};
var oneOf = (...vals) => (v, at, e) => {
  if (typeof v !== "string" || !vals.includes(v)) fail(e, at, `not one of ${vals.join("|")}`);
};
var nullable = (c) => (v, at, e) => {
  if (v !== null) c(v, at, e);
};
var relPath = (v, at, e) => {
  if (typeof v !== "string" || cpLength(v) < 1 || cpLength(v) > 1024 || !REL_PATH_RE.test(v)) fail(e, at, "not a contained relative path");
};
var array = (item, max) => (v, at, e) => {
  if (!Array.isArray(v)) return fail(e, at, "not an array");
  if (v.length > max) fail(e, at, `more than ${max} items`);
  for (let i = 0; i < v.length; i++) item(v[i], `${at}[${i}]`, e);
};
var object = (shape2) => (v, at, e) => {
  if (!isObj(v)) return fail(e, at, "not an object");
  for (const k of Object.keys(v)) if (!own(shape2, k)) fail(e, `${at}.${k}`, "unknown field");
  for (const k of Object.keys(shape2)) {
    if (!own(v, k)) fail(e, `${at}.${k}`, "required");
    else shape2[k](v[k], `${at}.${k}`, e);
  }
};
var evidence = object({
  source_id: id,
  path: relPath,
  sha256: hash,
  schema_version: str,
  observed_at: time,
  availability: oneOf("available", "expired", "redacted", "missing", "unsupported"),
  reason: nullable(str)
});
var coverage = object({
  eligible: nullable(int0),
  covered: int0,
  excluded: int0,
  missing: nullable(int0),
  state: oneOf("complete", "partial", "unavailable"),
  reason: nullable(str),
  exclusion_reasons: array(object({ code: id, count: int0 }), 100)
});
var lineage = object({
  source_id: id,
  run_id: id,
  execution_id: id,
  host_session_id: nullable(id),
  initiative_id: nullable(id),
  goal_id: nullable(id),
  logical_task_id: nullable(id),
  attempt_id: nullable(id),
  agent_instance_id: nullable(id),
  request_id: nullable(id)
});
var pins = object({ assignment: hash, definition: hash, configuration: hash, workflow: hash, policy: hash });
var interval = object({
  start: time,
  end: nullable(time),
  duration_ms: nullable(num0),
  clock: object({ domain: id, basis: oneOf("controller", "local_monotonic", "provider", "unknown"), comparable: bool, skew_bound_ms: nullable(num0) })
});
var usage = object({
  granularity: oneOf("leaf_request", "native_session"),
  observation_id: id,
  revision: int0,
  final: bool,
  accounting_identity: id,
  parent_accounting_identity: nullable(id),
  inclusion: oneOf("leaf_exclusive", "parent_inclusive", "session_cumulative"),
  input_inclusive: nullable(int0),
  output: nullable(int0),
  cache_read_subset: nullable(int0),
  cache_write_subset: nullable(int0),
  total: nullable(int0),
  cost_usd: nullable(num0),
  cost_basis: oneOf("measured", "derived_estimate", "native_estimate", "unavailable"),
  currency: konst("USD"),
  pricing_version: nullable(str),
  usage_semantics: oneOf("inclusive_input_cache_subset.v1", "provider_session_only.v1", "unknown"),
  coverage,
  native_baseline_usd: nullable(num0),
  native_cumulative_usd: nullable(num0)
});
var shape = object({
  schema_version: konst(TRACE_ANALYSIS_V3_SCHEMA),
  event_id: id,
  sequence: int0,
  event_class: oneOf(...TRACE_EVENT_CLASSES),
  at: time,
  lineage,
  operation_id: nullable(id),
  component_invocation_id: nullable(id),
  actor_id: id,
  pins,
  requested_model: nullable(str),
  observed_identity: object({ provider: nullable(str), model: nullable(str), status: oneOf("observed", "unavailable"), reason: nullable(str) }),
  usage: nullable(usage),
  payload_ref: nullable(evidence),
  prompt_hash: nullable(hash),
  redaction_version: str,
  capture: coverage,
  interval: nullable(interval)
});
var TRACE_V3_CHECKS = Object.freeze({ id, hash, time, str, int0, num0, bool, konst, oneOf, nullable, relPath, array, object, evidence, coverage, usage });

// src/domains/telemetry/capture/trace-capture-v3.ts
init_state();
var TRACE_CAPTURE_LIMITS = Object.freeze({
  max_host_event_bytes: 256 * 1024,
  max_sidecar_bytes: 32 * 1024,
  max_trace_events: 1e5,
  max_json_depth: 16,
  lock_wait_ms: 2e3,
  stale_lock_ms: 3e4
});
var DISPATCH_CAPTURE_PATHS = Object.freeze(["agent", "cmux", "tmux", "remote", "task_cell", "stack_launch", "unknown"]);
var SENSITIVE_KEY_SRC = "(?:[A-Za-z0-9]+[_-])*(?:password|passwd|passphrase|secret|api[_-]?key|apikey|token|authorization|credential|credentials|private[_-]?key|client[_-]?secret|cookie|reasoning|thinking|chain[_-]?of[_-]?thought|redacted[_-]?thinking|encrypted[_-]?reasoning)(?:[_-][A-Za-z0-9]+)*";
var CREDENTIAL_KEY_RE = new RegExp(`^${SENSITIVE_KEY_SRC}$`, "i");
var QUOTED_KEY_RE = new RegExp(`(["'])(${SENSITIVE_KEY_SRC})\\1\\s*:\\s*`, "gi");
var UNQUOTED_KEY_RE = new RegExp(`\\b(${SENSITIVE_KEY_SRC})\\s*[:=]\\s*(?=[{\\["'])`, "gi");
var USAGE_FAMILY_BY_HOST = Object.freeze({
  claude: "anthropic_messages",
  codex: "openai_responses"
});

// src/domains/telemetry/trace/event-log-schema.ts
init_kernel();
init_kernel();
var TOOL_CALL_TOOL_VALUES = Object.freeze([
  "Read",
  "Write",
  "Edit",
  "Grep",
  "Glob",
  "Bash",
  "Agent",
  "Skill",
  "AskUserQuestion",
  "TaskCreate",
  "TaskUpdate",
  "TaskList",
  "WebFetch",
  "WebSearch",
  "NotebookEdit",
  "BashOutput",
  "KillShell"
]);
var HOOK_EVENT_NAMES = Object.freeze([
  "SessionStart",
  "SessionEnd",
  "UserPromptSubmit",
  "PreToolUse",
  "PostToolUse",
  "Notification",
  "Stop",
  "SubagentStop",
  "PreCompact",
  "TaskCreated",
  "TaskCompleted",
  "TeammateIdle"
]);
var EVENT_TYPES = sealSet([
  "phase_start",
  "phase_end",
  "specialist_dispatch",
  "specialist_receipt",
  "loop_round_start",
  "loop_round_end",
  "tool_call",
  "hook_event",
  "gate_decision",
  "assumption_logged",
  "escalation",
  "codex_review_round",
  "harvest_event",
  "redirect_event",
  "cas_event",
  "curator_event"
], "EVENT_TYPES");

// src/domains/telemetry/trace/event-log-writer.ts
init_security();
init_state();

// src/domains/telemetry/trace/trace-v2.ts
init_state();
var SIDECAR_MAX_BYTES2 = 16 * 1024;

// src/domains/telemetry/trace/event-log-writer.ts
var ROTATION_THRESHOLD_BYTES = 10 * 1024 * 1024;

// src/domains/telemetry/trace/event-log-sidecar.ts
init_security();
init_state();
var SIDECAR_MAX_BYTES3 = 1024 * 1024;
var renameWait = new Int32Array(new SharedArrayBuffer(4));

// src/domains/telemetry/trace/run-events.ts
var path34 = __toESM(require("path"));
var CANONICAL_EVENTS_RELPATH = path34.join("logs", "v1.4-events.jsonl");

// src/domains/telemetry/capture/emit-readback-degradation.ts
init_state();

// src/domains/telemetry/capture/lane-attribution.ts
init_kernel();
init_state();

// src/domains/telemetry/capture/emit-remote-orphan.ts
init_state();

// src/domains/knowledge/write/harvest.ts
init_security();

// src/domains/knowledge/retrieval/recall-protect.ts
init_security();
init_state();

// src/domains/knowledge/write/harvest.ts
init_security();
init_security();
init_state();

// src/domains/knowledge/write/harvest-journal.ts
init_state();
init_kernel();
var TERMINAL_STATUSES2 = sealSet([
  "reported",
  "refused",
  "reverted",
  "failed",
  "candidate"
]);
var RESUMABLE_STATUSES = sealSet([
  "planned",
  "probed",
  "written",
  "indexed",
  "replan_queued"
]);

// src/domains/knowledge/write/decision-catalog.ts
init_security();

// src/domains/knowledge/write/harvest.ts
init_kernel();

// src/domains/knowledge/write/decision-propagation.ts
var crypto10 = __toESM(require("node:crypto"));
var fs29 = __toESM(require("node:fs"));
var path36 = __toESM(require("node:path"));
init_kernel();
init_state();

// src/domains/knowledge/publish/publication.ts
var crypto9 = __toESM(require("node:crypto"));
var fs28 = __toESM(require("node:fs"));
var os3 = __toESM(require("node:os"));
var path35 = __toESM(require("node:path"));
init_kernel();
init_state();
var PUBLICATION_FAULT_STEPS = Object.freeze([
  "lock_acquired",
  "artifact:knowledge-graph.json",
  "artifact:knowledge-recall.json",
  "layers_written",
  "manifest_written",
  "record_written",
  "generation_renamed",
  "successor_claimed",
  "pointer_tmp_written",
  "pointer_renamed",
  "export:knowledge-graph.json",
  "export:knowledge-recall.json",
  "reclaimed"
]);
var ARTIFACT_NAME = /^[a-z0-9][a-z0-9._-]{0,127}\.json$/;
var GEN_DIR = /^[a-f0-9]{64}$/;
var HOST = crypto9.createHash("sha256").update(os3.hostname()).digest("hex").slice(0, 12);
function publicationDir(indexesDir) {
  return path35.join(indexesDir, "publication");
}
function generationsDir(indexesDir) {
  return path35.join(publicationDir(indexesDir), "generations");
}
function sha(bytes) {
  return `sha256:${crypto9.createHash("sha256").update(bytes).digest("hex")}`;
}
function hex(g) {
  return g.slice("sha256:".length);
}
function isGenerationHash(v) {
  return typeof v === "string" && v.startsWith("sha256:") && GEN_DIR.test(v.slice(7));
}
function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}
function fsyncPath(p) {
  let fd;
  try {
    fd = fs28.openSync(p, "r");
    fs28.fsyncSync(fd);
  } catch {
  } finally {
    if (fd !== void 0) fs28.closeSync(fd);
  }
}
function writeDurable(p, bytes, mode = 420) {
  const fd = fs28.openSync(p, "wx", mode);
  try {
    fs28.writeSync(fd, typeof bytes === "string" ? Buffer.from(bytes, "utf8") : bytes);
    fs28.fsyncSync(fd);
  } finally {
    fs28.closeSync(fd);
  }
}
function contained(indexesDir, target, leafFile = false) {
  const r = checkContained(indexesDir, target, { policy: "physical", requireRegularFileLeaf: leafFile });
  return isRefused(r) ? `${r.code}: ${r.detail}` : null;
}
function ensureDir(indexesDir, dir) {
  const r = prepareContainedWrite(indexesDir, path35.join(dir, ".probe"), { policy: "physical" });
  if (isRefused(r)) throw new PublicationError("containment", `${r.code}: ${r.detail}`);
}
function removeContained(indexesDir, target) {
  if (contained(indexesDir, path35.dirname(target))) return;
  let st;
  try {
    st = fs28.lstatSync(target);
  } catch {
    return;
  }
  if (st.isSymbolicLink()) fs28.unlinkSync(target);
  else fs28.rmSync(target, { recursive: true, force: true });
}
var PublicationError = class extends Error {
  constructor(code, detail) {
    super(`publication ${code}: ${detail}`);
    this.code = code;
  }
  code;
};
function readOwner(lockDir) {
  try {
    const o = JSON.parse(fs28.readFileSync(path35.join(lockDir, "owner.json"), "utf8"));
    return o && typeof o.pid === "number" && typeof o.token === "string" ? o : null;
  } catch {
    return null;
  }
}
function createOwned(parent, name) {
  const owner = { pid: process.pid, host: HOST, token: crypto9.randomUUID(), acquired_at: (/* @__PURE__ */ new Date()).toISOString() };
  const tmp = path35.join(parent, `.${name}.${owner.token}`);
  fs28.mkdirSync(tmp);
  try {
    writeDurable(path35.join(tmp, "owner.json"), JSON.stringify(owner));
    fs28.renameSync(tmp, path35.join(parent, name));
    return owner;
  } catch (err) {
    const code = err.code;
    if (code === "ENOTEMPTY" || code === "EEXIST" || code === "EPERM" || code === "EISDIR") return null;
    throw err;
  } finally {
    fs28.rmSync(tmp, { recursive: true, force: true });
  }
}
function staleToken(dir) {
  const owner = readOwner(dir);
  return owner && owner.host === HOST && !pidAlive(owner.pid) ? owner.token : null;
}
function removeIfToken2(parent, name, token) {
  const dir = path35.join(parent, name);
  const grave = path35.join(parent, `.${name}.dead.${crypto9.randomUUID()}`);
  try {
    fs28.renameSync(dir, grave);
  } catch {
    return false;
  }
  if (readOwner(grave)?.token !== token) {
    try {
      fs28.renameSync(grave, dir);
    } catch {
    }
    return false;
  }
  fs28.rmSync(grave, { recursive: true, force: true });
  return true;
}
function reclaimStaleLock(pubDir) {
  const mutexOwner = createOwned(pubDir, "lock.reclaim");
  if (!mutexOwner) {
    const t = staleToken(path35.join(pubDir, "lock.reclaim"));
    if (t) removeIfToken2(pubDir, "lock.reclaim", t);
    return;
  }
  try {
    const t = staleToken(path35.join(pubDir, "lock"));
    if (t) removeIfToken2(pubDir, "lock", t);
  } finally {
    removeIfToken2(pubDir, "lock.reclaim", mutexOwner.token);
  }
}
function acquirePublisherLock(pubDir, opts = {}) {
  const lockDir = path35.join(pubDir, "lock");
  const deadline = Date.now() + (opts.timeoutMs ?? 3e4);
  fs28.mkdirSync(pubDir, { recursive: true });
  for (let wait = 5; ; wait = Math.min(wait * 2, 100)) {
    let owner;
    try {
      owner = createOwned(pubDir, "lock");
    } catch (err) {
      return { ok: false, detail: String(err) };
    }
    if (owner) {
      const token = owner.token;
      let released = false;
      return {
        ok: true,
        token,
        holds: () => readOwner(lockDir)?.token === token,
        release: () => {
          if (released) return;
          released = true;
          removeIfToken2(pubDir, "lock", token);
        }
      };
    }
    if (staleToken(lockDir)) reclaimStaleLock(pubDir);
    if (Date.now() >= deadline) return { ok: false, detail: `publisher lock held: ${JSON.stringify(readOwner(lockDir))}` };
    sleep(wait);
  }
}
function parsePointer(file, indexesDir) {
  const bad = contained(indexesDir, file, true);
  if (bad) throw new PublicationError("containment", bad);
  const ptr = JSON.parse(fs28.readFileSync(file, "utf8"));
  if (!isGenerationHash(ptr?.generation) || !isGenerationHash(ptr.publication_sha256)) throw new PublicationError("corrupt", "pointer malformed");
  return ptr;
}
function successorFile(indexesDir, parent) {
  return path35.join(publicationDir(indexesDir), "successors", parent ? hex(parent) : "root");
}
function readPointer(indexesDir) {
  const cur = path35.join(publicationDir(indexesDir), "CURRENT");
  let ptr = fs28.existsSync(cur) ? parsePointer(cur, indexesDir) : null;
  if (!ptr) {
    const root = successorFile(indexesDir, null);
    if (!fs28.existsSync(root)) return null;
    ptr = parsePointer(root, indexesDir);
  }
  for (let i = 0; i < 1e5; i++) {
    const next = successorFile(indexesDir, ptr.generation);
    if (!fs28.existsSync(next)) return ptr;
    ptr = parsePointer(next, indexesDir);
  }
  throw new PublicationError("corrupt", "successor chain does not terminate");
}
function readVerified(indexesDir, file, expected) {
  const bad = contained(indexesDir, file, true);
  if (bad) throw new PublicationError("containment", bad);
  const bytes = fs28.readFileSync(file);
  if (sha(bytes) !== expected) throw new PublicationError("corrupt", `hash mismatch for ${path35.basename(file)}`);
  return bytes;
}
function loadGeneration(indexesDir, generation, publicationSha) {
  const dir = path35.join(generationsDir(indexesDir), hex(generation));
  const recBytes = publicationSha ? readVerified(indexesDir, path35.join(dir, "publication.json"), publicationSha) : fs28.readFileSync(path35.join(dir, "publication.json"));
  const record = JSON.parse(recBytes.toString("utf8"));
  if (record.generation !== generation) throw new PublicationError("corrupt", "record names another generation");
  const manBytes = readVerified(indexesDir, path35.join(dir, "manifest.json"), record.manifest.sha256);
  const manifest = JSON.parse(manBytes.toString("utf8"));
  if (manifest.generation !== generation) throw new PublicationError("corrupt", "manifest names another generation");
  const artifacts = {};
  for (const [name, a] of Object.entries(manifest.artifacts)) {
    if (!ARTIFACT_NAME.test(name)) throw new PublicationError("corrupt", `artifact name ${JSON.stringify(name)}`);
    artifacts[name] = readVerified(indexesDir, path35.join(dir, name), a.sha256);
  }
  if (generationId(manifest) !== generation) throw new PublicationError("corrupt", "generation id does not match its manifest");
  const pointer = {
    schema_version: "guild.knowledge_publication_pointer.v1",
    generation,
    destination_layer_digest: record.destination_layer_digest,
    publication_sha256: sha(recBytes)
  };
  return { pointer, record, manifest, artifacts };
}
function pinFile(indexesDir, generation) {
  try {
    const dir = path35.join(publicationDir(indexesDir), "pins");
    if (contained(indexesDir, dir)) return null;
    fs28.mkdirSync(dir, { recursive: true });
    const id2 = `${process.pid}-${crypto9.randomUUID()}`;
    const tmp = path35.join(dir, `.tmp-${id2}`);
    writeDurable(tmp, JSON.stringify({ pid: process.pid, host: HOST, generation }));
    const f = path35.join(dir, `${id2}.json`);
    fs28.renameSync(tmp, f);
    return f;
  } catch {
    return null;
  }
}
function readPublication(indexesDir, opts = {}) {
  for (let attempt = 0; ; attempt++) {
    const ptr = opts.generation ? null : readPointer(indexesDir);
    const gen = opts.generation ?? ptr?.generation;
    if (!gen) return null;
    const pin = pinFile(indexesDir, gen);
    try {
      const pg = loadGeneration(indexesDir, gen, ptr?.publication_sha256 ?? null);
      if (ptr && pg.pointer.destination_layer_digest !== ptr.destination_layer_digest) {
        throw new PublicationError("corrupt", "pointer layer digest differs from its record");
      }
      return pg;
    } catch (err) {
      if (err.code === "ENOENT" && !opts.generation && attempt < 3) continue;
      if (err.code === "ENOENT" && opts.generation) return null;
      throw err;
    } finally {
      if (pin) fs28.rmSync(pin, { force: true });
    }
  }
}
function exportProvenance(indexesDir, name) {
  const file = path35.join(indexesDir, name);
  let bytes;
  try {
    if (contained(indexesDir, file, true)) return { provenance: "bypassed", sha256: null };
    bytes = fs28.readFileSync(file);
  } catch {
    return { provenance: "absent", sha256: null };
  }
  const h = sha(bytes);
  const pub = readPublication(indexesDir);
  if (!pub) return { provenance: "unpublished", sha256: h };
  if (pub.manifest.artifacts[name]?.sha256 === h) return { provenance: "current", sha256: h };
  for (const g of safeReaddir(generationsDir(indexesDir))) {
    if (!GEN_DIR.test(g)) continue;
    try {
      const m = JSON.parse(fs28.readFileSync(path35.join(generationsDir(indexesDir), g, "manifest.json"), "utf8"));
      if (m.artifacts?.[name]?.sha256 === h) return { provenance: "lagging", sha256: h };
    } catch {
    }
  }
  return { provenance: "bypassed", sha256: h };
}
function generationId(m) {
  return basisDigest({
    previous_generation: m.previous_generation,
    artifacts: Object.fromEntries(Object.entries(m.artifacts).map(([k, v]) => [k, v.sha256])),
    layers: m.layers,
    source_basis_hash: m.source_basis.source_basis_hash,
    exports: m.exports,
    ...m.decisions ? { decisions: m.decisions } : {}
  });
}
function layerDigest(layers) {
  return basisDigest(
    Object.entries(layers).map(([c, l]) => [c, l.layer_hash]).sort((a, b) => a[0].localeCompare(b[0]))
  );
}
function toBuffers(a) {
  const out = {};
  for (const [k, v] of Object.entries(a)) out[k] = typeof v === "string" ? Buffer.from(v, "utf8") : v;
  return out;
}
function sameBase(base, cur) {
  if (!base || !cur) return !base && !cur;
  return base.generation === cur.generation && base.destination_layer_digest === cur.destination_layer_digest;
}
function validateJob(job) {
  if (!job.channels.length) return "a job declares at least one channel";
  for (const c of job.channels) if (!job.layers[c]) return `channel ${c} has no layer spec`;
  for (const n of [...Object.keys(job.artifacts), ...job.exports ?? []]) if (!ARTIFACT_NAME.test(n)) return `artifact name ${JSON.stringify(n)}`;
  for (const c of job.channels) if (!(job.layers[c].artifact in job.artifacts)) return `channel ${c} artifact ${job.layers[c].artifact} not written`;
  if (basisDigest(job.basis.basis) !== job.basis.source_basis_hash) return "job basis hash is not the digest of its basis";
  return null;
}
function relFromOwner(indexesDir, abs) {
  return path35.join(GUILD_DIR_NAME, "indexes", path35.relative(indexesDir, abs)).split(path35.sep).join("/");
}
function reclaimStaging(indexesDir) {
  const sdir = path35.join(publicationDir(indexesDir), "successors");
  if (!contained(indexesDir, sdir)) {
    for (const n of safeReaddir(sdir)) {
      const m = /^\.claim-([a-f0-9]{12})-(\d+)-/.exec(n);
      if (m && m[1] === HOST && !pidAlive(Number(m[2]))) removeContained(indexesDir, path35.join(sdir, n));
    }
  }
  const gdir = generationsDir(indexesDir);
  let names = [];
  try {
    names = fs28.readdirSync(gdir);
  } catch {
    return;
  }
  for (const n of names) {
    const m = /^\.(?:stage|reclaim)-([a-f0-9]{12})-(\d+)-/.exec(n);
    if (!m) continue;
    if (m[1] === HOST && !pidAlive(Number(m[2]))) removeContained(indexesDir, path35.join(gdir, n));
  }
}
function livePins(indexesDir) {
  const out = /* @__PURE__ */ new Set();
  const dir = path35.join(publicationDir(indexesDir), "pins");
  if (fs28.existsSync(dir) && contained(indexesDir, dir)) return null;
  let names = [];
  try {
    names = fs28.readdirSync(dir);
  } catch {
    return out;
  }
  for (const n of names) {
    const f = path35.join(dir, n);
    const tmp = /^\.tmp-(\d+)-/.exec(n);
    if (tmp) {
      if (!pidAlive(Number(tmp[1]))) removeContained(indexesDir, f);
      continue;
    }
    let pin;
    try {
      pin = JSON.parse(fs28.readFileSync(f, "utf8"));
    } catch {
      return null;
    }
    if (pin.host === HOST && !pidAlive(pin.pid)) {
      removeContained(indexesDir, f);
      continue;
    }
    if (!isGenerationHash(pin.generation)) return null;
    out.add(hex(pin.generation));
  }
  return out;
}
var ORPHAN_GRACE_MS = 10 * 6e4;
function reclaimGenerations(indexesDir, opts = {}) {
  const keep = opts.keep ?? 3;
  const now = opts.now ?? Date.now();
  const removed = [];
  const gdir = generationsDir(indexesDir);
  if (contained(indexesDir, gdir) || contained(indexesDir, path35.join(publicationDir(indexesDir), "successors"))) return removed;
  const tip = readPointer(indexesDir);
  if (!tip) return removed;
  advanceCurrent(indexesDir, tip);
  const pins2 = livePins(indexesDir);
  if (!pins2) return removed;
  const chain = [];
  for (let g = tip.generation; g && chain.length < 1e5; ) {
    chain.push(hex(g));
    try {
      g = JSON.parse(fs28.readFileSync(path35.join(gdir, hex(g), "publication.json"), "utf8")).previous_generation;
    } catch {
      g = null;
    }
  }
  const depth = new Map(chain.map((g, i) => [g, i]));
  for (const n of safeReaddir(gdir)) {
    if (!GEN_DIR.test(n) || pins2.has(n)) continue;
    const d = depth.get(n);
    if (d !== void 0 && d <= keep) continue;
    if (d === void 0) {
      let age = 0;
      try {
        age = now - fs28.statSync(path35.join(gdir, n)).mtimeMs;
      } catch {
        continue;
      }
      if (age < ORPHAN_GRACE_MS) continue;
    }
    const aside = path35.join(gdir, `.reclaim-${HOST}-${process.pid}-${n}`);
    try {
      fs28.renameSync(path35.join(gdir, n), aside);
    } catch {
      continue;
    }
    const again = livePins(indexesDir);
    if (!again || again.has(n)) {
      try {
        fs28.renameSync(aside, path35.join(gdir, n));
      } catch {
      }
      continue;
    }
    removeContained(indexesDir, aside);
    for (const side of ["hints", "verifications"]) {
      removeContained(indexesDir, path35.join(publicationDir(indexesDir), side, `${n}.jsonl`));
      removeContained(indexesDir, path35.join(publicationDir(indexesDir), side, `${n}.json`));
    }
    removed.push(n);
  }
  reclaimStaging(indexesDir);
  return removed;
}
function advanceCurrent(indexesDir, tip) {
  const pubDir = publicationDir(indexesDir);
  const cur = path35.join(pubDir, "CURRENT");
  if (contained(indexesDir, cur, true)) return;
  try {
    if (JSON.parse(fs28.readFileSync(cur, "utf8")).generation === tip.generation) return;
  } catch {
  }
  const tmp = path35.join(pubDir, `.CURRENT.${process.pid}.${crypto9.randomUUID()}`);
  writeDurable(tmp, JSON.stringify(tip, null, 2) + "\n");
  fs28.renameSync(tmp, cur);
  fsyncPath(pubDir);
}
function channelOrder(c) {
  return ["structural_graph", "semantic_graph", "recall"].indexOf(c);
}
function publishGeneration(job) {
  const invalid = validateJob(job);
  if (invalid) return { status: "refused", reason: "invalid", detail: invalid };
  const pubDir = publicationDir(job.indexesDir);
  const gdir = generationsDir(job.indexesDir);
  try {
    fs28.mkdirSync(job.indexesDir, { recursive: true });
    ensureDir(job.indexesDir, gdir);
  } catch (err) {
    return { status: "refused", reason: "containment", detail: String(err.message) };
  }
  const fault = job.fault ?? (() => {
  });
  const now = job.now ?? (() => (/* @__PURE__ */ new Date()).toISOString());
  const lock = acquirePublisherLock(pubDir, { timeoutMs: job.lockTimeoutMs });
  if (!lock.ok) return { status: "refused", reason: "lock_timeout", detail: lock.detail };
  let staging = null;
  let inflightPin = null;
  try {
    fault("lock_acquired");
    reclaimStaging(job.indexesDir);
    let base = job.base;
    let rebases = 0;
    for (let round = 0; ; round++) {
      const current = readPublication(job.indexesDir);
      let artifacts = toBuffers(job.artifacts);
      if (!sameBase(base, current?.pointer ?? null)) {
        if (!job.rebase || !current) {
          return {
            status: "refused",
            reason: "destination_moved",
            detail: `built from ${base?.generation ?? "nothing"}, destination is ${current?.pointer.generation ?? "nothing"}`
          };
        }
        artifacts = toBuffers(job.rebase(current));
        rebases++;
      }
      if (job.preserve) {
        const lost = job.preserve(current?.artifacts ?? null, { ...current?.artifacts ?? {}, ...artifacts });
        if (lost) return { status: "refused", reason: "undeclared_layer_change", detail: lost };
      }
      const observed = job.observe();
      const sameShape = (r) => !!r && basisDigest(r.basis) === r.source_basis_hash;
      if (!sameShape(observed) || observed.basis.source_worktree_id !== job.basis.basis.source_worktree_id) {
        return { status: "refused", reason: "source_unknown", detail: "observed basis is missing, malformed or from another worktree" };
      }
      if (observed.source_basis_hash !== job.basis.source_basis_hash) {
        return { status: "refused", reason: "source_drift", detail: `source moved from ${job.basis.source_basis_hash} to ${observed.source_basis_hash}` };
      }
      const unresolved = freshnessFor(job.basis, observed) === "unknown";
      const verifiedAt = now();
      let decisions = null;
      try {
        decisions = job.decisions ? job.decisions() : null;
      } catch (err) {
        return { status: "refused", reason: "invalid", detail: `decision refs unreadable: ${err.message}` };
      }
      const all = { ...current?.artifacts ?? {}, ...artifacts };
      const declared = new Set(job.channels);
      const layers = {};
      const carriedReason = {};
      const channelSet = /* @__PURE__ */ new Set([
        ...job.channels,
        ...Object.keys(current?.manifest.layers ?? {}),
        ...Object.keys(job.layers)
      ]);
      for (const c of [...channelSet].sort((a, b) => channelOrder(a) - channelOrder(b))) {
        const spec = job.layers[c];
        const prev = current?.manifest.layers[c];
        if (!spec) {
          if (prev) {
            layers[c] = prev;
            if (prev.unknown_reason) carriedReason[c] = prev.unknown_reason;
          }
          continue;
        }
        if (!(spec.artifact in all)) continue;
        const layer_hash = spec.digest(all);
        if (declared.has(c)) {
          const how = job.provenance?.[c] ?? "rebuilt";
          if (how === "rebuilt") {
            layers[c] = { artifact: spec.artifact, layer_hash, basis_hash: job.basis.source_basis_hash };
          } else if (how === "derived" && prev) {
            layers[c] = { artifact: spec.artifact, layer_hash, basis_hash: prev.basis_hash, ...prev.unknown_reason ? { unknown_reason: prev.unknown_reason } : {} };
            if (prev.unknown_reason) carriedReason[c] = prev.unknown_reason;
          } else {
            const why = how === "derived" ? "derived from a layer that was never built from source" : job.provenanceReason?.[c] ?? "ingested layer; the basis it was built for is not recorded";
            layers[c] = { artifact: spec.artifact, layer_hash, basis_hash: job.basis.source_basis_hash, unknown_reason: why };
            carriedReason[c] = why;
          }
        } else if (prev) {
          const why = prev.layer_hash !== layer_hash ? "layer changed by a writer that did not rebuild it from source" : prev.unknown_reason;
          layers[c] = { artifact: spec.artifact, layer_hash, basis_hash: prev.basis_hash, ...why ? { unknown_reason: why } : {} };
          if (why) carriedReason[c] = why;
        } else {
          const why = "layer was never published by a writer that builds it";
          layers[c] = { artifact: spec.artifact, layer_hash, basis_hash: job.basis.source_basis_hash, unknown_reason: why };
          carriedReason[c] = why;
        }
      }
      const exportsList = [...new Set(job.exports ?? [])].filter((n) => n in all).sort();
      const manifestBase = {
        previous_generation: current?.pointer.generation ?? null,
        artifacts: Object.fromEntries(
          Object.entries(all).filter((e) => e[1] !== void 0).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => [k, { sha256: sha(v), bytes: v.length }])
        ),
        layers,
        source_basis: { basis: job.basis.basis, source_basis_hash: job.basis.source_basis_hash, inventory: [...job.basis.inventory ?? []] },
        exports: exportsList,
        ...decisions ? { decisions } : {}
      };
      const generation = generationId(manifestBase);
      const finalDir = path35.join(gdir, hex(generation));
      const reused = fs28.existsSync(finalDir);
      inflightPin = pinFile(job.indexesDir, generation);
      if (!inflightPin) return { status: "refused", reason: "containment", detail: "cannot pin the in-flight generation" };
      if (!reused) {
        staging = path35.join(gdir, `.stage-${HOST}-${process.pid}-${crypto9.randomUUID()}`);
        fs28.mkdirSync(staging);
        for (const [name, bytes] of Object.entries(all)) {
          if (!bytes) continue;
          writeDurable(path35.join(staging, name), bytes, 292);
          fault(`artifact:${name}`);
        }
        fault("layers_written");
        const manifest = { schema_version: "guild.knowledge_publication_manifest.v1", generation, ...manifestBase };
        const manBytes = JSON.stringify(manifest, null, 2) + "\n";
        writeDurable(path35.join(staging, "manifest.json"), manBytes, 292);
        fault("manifest_written");
        const evidence2 = (p, s, schema) => ({
          source_id: job.identity.source_id,
          path: relFromOwner(job.indexesDir, p),
          sha256: s,
          schema_version: schema,
          observed_at: verifiedAt,
          availability: "available",
          reason: null
        });
        const channels = Object.entries(layers).map(([c, l]) => {
          const current4basis = l.basis_hash === job.basis.source_basis_hash;
          const state = carriedReason[c] || unresolved ? "unknown" : current4basis ? "current_for_basis" : "stale";
          return {
            channel: c,
            state,
            basis_hash: l.basis_hash,
            layer_hash: l.layer_hash,
            output: evidence2(path35.join(finalDir, l.artifact), manifestBase.artifacts[l.artifact].sha256, "guild.knowledge_layer_artifact.v1"),
            reason: carriedReason[c] ?? (unresolved ? "resolver inputs outside the basis are unresolved" : current4basis ? null : "layer was built for an older source basis")
          };
        });
        const record = {
          schema_version: "guild.stack.knowledge-publication.v1",
          source_id: job.identity.source_id,
          source_worktree_id: job.basis.basis.source_worktree_id,
          durable_owner_source_id: job.identity.durable_owner_source_id,
          publication_scope_source_id: job.identity.publication_scope_source_id,
          basis: job.basis.basis,
          source_basis_hash: job.basis.source_basis_hash,
          basis_verified_at: unresolved ? null : verifiedAt,
          generation,
          previous_generation: manifestBase.previous_generation,
          destination_layer_digest: layerDigest(layers),
          manifest: evidence2(path35.join(finalDir, "manifest.json"), sha(manBytes), manifest.schema_version),
          channels: decisions ? [
            ...channels,
            {
              channel: "project_memory",
              state: decisions.project_memory.state,
              basis_hash: job.basis.source_basis_hash,
              layer_hash: decisions.project_memory.digest,
              output: null,
              reason: decisions.project_memory.reason
            }
          ] : channels,
          decision_refs: decisions?.decision_refs ?? [],
          replan_required: decisions?.replan_required ?? []
        };
        writeDurable(path35.join(staging, "publication.json"), JSON.stringify(record, null, 2) + "\n", 292);
        fault("record_written");
        fsyncPath(staging);
        fs28.renameSync(staging, finalDir);
        staging = null;
        fsyncPath(gdir);
        fault("generation_renamed");
      }
      const loaded = loadGeneration(job.indexesDir, generation, null);
      const pointer = loaded.pointer;
      ensureDir(job.indexesDir, path35.join(pubDir, "successors"));
      const claim = successorFile(job.indexesDir, current?.pointer.generation ?? null);
      const badClaim = contained(job.indexesDir, claim, true);
      if (badClaim) return { status: "refused", reason: "containment", detail: badClaim };
      const claimTmp = path35.join(path35.dirname(claim), `.claim-${HOST}-${process.pid}-${crypto9.randomUUID()}`);
      writeDurable(claimTmp, JSON.stringify(pointer, null, 2) + "\n");
      fault("successor_tmp");
      try {
        fs28.linkSync(claimTmp, claim);
      } catch (err) {
        fs28.rmSync(claimTmp, { force: true });
        if (err.code !== "EEXIST") throw err;
        base = current?.pointer ?? null;
        if (inflightPin) fs28.rmSync(inflightPin, { force: true });
        inflightPin = null;
        if (!job.rebase || round >= 3) {
          return { status: "refused", reason: "destination_moved", detail: `successor of ${current?.pointer.generation ?? "root"} already claimed` };
        }
        continue;
      }
      fs28.rmSync(claimTmp, { force: true });
      fsyncPath(path35.dirname(claim));
      fault("successor_claimed");
      const tmp = path35.join(pubDir, `.CURRENT.${process.pid}.${crypto9.randomUUID()}`);
      writeDurable(tmp, JSON.stringify(pointer, null, 2) + "\n");
      fault("pointer_tmp_written");
      const curFile = path35.join(pubDir, "CURRENT");
      const badPtr = contained(job.indexesDir, curFile, true);
      if (!badPtr) {
        fs28.renameSync(tmp, curFile);
        fsyncPath(pubDir);
      }
      fault("pointer_renamed");
      exportLegacy(job.indexesDir, loaded, fault);
      reclaimGenerations(job.indexesDir, { keep: job.keep });
      fault("reclaimed");
      return { status: "published", generation, rebases, reused };
    }
  } finally {
    if (inflightPin) fs28.rmSync(inflightPin, { force: true });
    if (staging) fs28.rmSync(staging, { recursive: true, force: true });
    for (const n of safeReaddir(pubDir)) {
      if (n.startsWith(`.CURRENT.${process.pid}.`)) fs28.rmSync(path35.join(pubDir, n), { force: true });
    }
    lock.release();
  }
}
function safeReaddir(d) {
  try {
    return fs28.readdirSync(d);
  } catch {
    return [];
  }
}
function exportLegacy(indexesDir, gen, fault) {
  for (const name of gen.manifest.exports) {
    const bytes = gen.artifacts[name];
    if (!bytes) continue;
    const target = path35.join(indexesDir, name);
    const bad = contained(indexesDir, target, true);
    if (bad) throw new PublicationError("containment", bad);
    try {
      if (sha(fs28.readFileSync(target)) === gen.manifest.artifacts[name].sha256) {
        fault(`export:${name}`);
        continue;
      }
    } catch {
    }
    const tmp = path35.join(indexesDir, `.${name}.${process.pid}.${crypto9.randomUUID()}.tmp`);
    writeDurable(tmp, bytes);
    fs28.renameSync(tmp, target);
    fault(`export:${name}`);
  }
}

// src/domains/knowledge/write/decision-propagation.ts
var DECISION_EVENT_SCHEMA = "guild.decision_event.v1";
var DECISION_PIN_SCHEMA = "guild.decision_pin.v1";
var DECISION_PROPAGATION_SCHEMA = "guild.decision_propagation.v1";
var ENTITY_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
var EVENT_FILE = /^(\d{12})\.json$/;
var SHA = /^sha256:[a-f0-9]{64}$/;
var C13_ENTITY_CAP = 100;
var DecisionLedgerError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "DecisionLedgerError";
  }
};
function absent(code) {
  return code === "root-unresolvable" || code === "no-existing-ancestor";
}
function sha2(bytes) {
  return `sha256:${crypto10.createHash("sha256").update(bytes).digest("hex")}`;
}
function decisionsHome(guildDir) {
  return path36.join(guildDir, "knowledge", "decisions");
}
function ownerSourceId(guildDir) {
  return sourceWorktreeId(path36.dirname(path36.resolve(guildDir)));
}
function readInside(root, abs) {
  const c = checkContained(root, abs, { policy: "physical", requireRegularFileLeaf: true });
  if (isRefused(c)) {
    if (absent(c.code)) return null;
    throw new DecisionLedgerError(`${abs}: ${c.code}`);
  }
  try {
    return fs29.readFileSync(c.realPath);
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}
function isEntity(v, kind) {
  const e = v;
  return !!e && typeof e === "object" && typeof e.source_id === "string" && ENTITY_ID.test(e.source_id) && typeof e.id === "string" && ENTITY_ID.test(e.id) && typeof e.revision === "string" && SHA.test(e.revision) && (kind === void 0 || e.kind === kind);
}
function parseEvent(bytes, seq, prev) {
  let ev;
  try {
    ev = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new DecisionLedgerError(`event ${seq} is not JSON`);
  }
  if (ev.schema_version !== DECISION_EVENT_SCHEMA || ev.event !== "accepted") throw new DecisionLedgerError(`event ${seq} has an unknown schema or kind`);
  if (ev.seq !== seq) throw new DecisionLedgerError(`event ${seq} names seq ${String(ev.seq)}`);
  if (ev.prev_event_sha256 !== prev) throw new DecisionLedgerError(`event ${seq} does not chain to its predecessor`);
  if (!isEntity(ev.decision, "decision")) throw new DecisionLedgerError(`event ${seq} has an invalid decision ref`);
  if (!Array.isArray(ev.supersedes) || !ev.supersedes.every((s) => isEntity(s, "decision"))) throw new DecisionLedgerError(`event ${seq} has an invalid supersedes list`);
  if (typeof ev.page !== "string" || !Array.isArray(ev.supersedes_unrecorded) || !ev.supersedes_unrecorded.every((x) => typeof x === "string")) throw new DecisionLedgerError(`event ${seq} is incomplete`);
  const fc = ev.from_candidate;
  if (fc != null && (typeof fc.path !== "string" || typeof fc.revision !== "string" || !SHA.test(fc.revision))) throw new DecisionLedgerError(`event ${seq} has an invalid candidate ref`);
  return ev;
}
function readDecisionLedger(guildDir, allowMissingCheckpoint = false) {
  const dir = path36.join(decisionsHome(guildDir), "events");
  const c = checkContained(guildDir, dir, { policy: "physical" });
  const ledger = { head: null, events: [], decisions: /* @__PURE__ */ new Map(), tombstones: /* @__PURE__ */ new Map() };
  if (isRefused(c) && !absent(c.code)) throw new DecisionLedgerError(`events dir: ${c.code}`);
  const eventsDir = isRefused(c) ? null : c.realPath;
  const seqs = (eventsDir && fs29.existsSync(eventsDir) ? fs29.readdirSync(eventsDir) : []).map((n) => EVENT_FILE.exec(n)).filter((m) => m !== null).map((m) => Number(m[1])).sort((a, b) => a - b);
  let prev = null;
  const chainShas = [];
  for (let i = 0; i < seqs.length; i++) {
    if (seqs[i] !== i + 1) throw new DecisionLedgerError(`event sequence has a gap at ${i + 1}`);
    const bytes = readInside(guildDir, path36.join(eventsDir, eventName(i + 1)));
    if (!bytes) throw new DecisionLedgerError(`event ${i + 1} vanished`);
    const ev = parseEvent(bytes, i + 1, prev);
    prev = sha2(bytes);
    chainShas.push(prev);
    ledger.events.push(ev);
    apply(ledger, ev);
  }
  if (prev) ledger.head = { seq: seqs.length, sha256: prev };
  const ckBytes = readInside(guildDir, path36.join(decisionsHome(guildDir), "head.json"));
  if (ckBytes) {
    let ck;
    try {
      ck = JSON.parse(ckBytes.toString("utf8"));
    } catch {
      throw new DecisionLedgerError("head checkpoint is not JSON");
    }
    if (typeof ck.seq !== "number" || typeof ck.sha256 !== "string") throw new DecisionLedgerError("head checkpoint is invalid");
    if (ck.seq > seqs.length) throw new DecisionLedgerError(`ledger truncated: checkpoint names seq ${ck.seq}, chain ends at ${seqs.length}`);
    if (ck.seq > 0 && chainShas[ck.seq - 1] !== ck.sha256) throw new DecisionLedgerError(`ledger forked: event ${ck.seq} does not match the checkpoint`);
  } else if (seqs.length > 0 && !allowMissingCheckpoint) {
    throw new DecisionLedgerError("events exist without a head checkpoint");
  }
  return ledger;
}
function apply(ledger, ev) {
  const decisions = ledger.decisions;
  const prior = decisions.get(ev.decision.id);
  if (prior?.status === "superseded" || ledger.tombstones.has(ev.decision.id)) throw new DecisionLedgerError(`event ${ev.seq} re-accepts superseded ${ev.decision.id}`);
  decisions.set(ev.decision.id, {
    ref: ev.decision,
    page: ev.page,
    status: "accepted",
    superseded_by: null,
    revisions: [...prior?.revisions ?? [], ev.decision.revision]
  });
  for (const s of ev.supersedes) {
    const st = decisions.get(s.id);
    if (!st || st.status !== "accepted" || st.ref.revision !== s.revision) {
      throw new DecisionLedgerError(`event ${ev.seq} supersedes ${s.id} at a revision that was not authority`);
    }
    st.status = "superseded";
    st.superseded_by = ev.decision;
  }
  for (const id2 of ev.supersedes_unrecorded) {
    if (!ENTITY_ID.test(id2) || decisions.has(id2)) throw new DecisionLedgerError(`event ${ev.seq} has an invalid unrecorded supersession ${id2}`);
    ledger.tombstones.set(id2, ev.decision);
  }
}
function eventName(seq) {
  return `${String(seq).padStart(12, "0")}.json`;
}
var KIND_HOME = {
  plan: { dir: "plan", entity: "knowledge" },
  summary: { dir: path36.join("memory", "summaries"), entity: "memory" },
  lesson: { dir: path36.join("memory", "lessons"), entity: "memory" }
};
function readPins(guildDir) {
  const dir = path36.join(decisionsHome(guildDir), "pins");
  const c = checkContained(guildDir, dir, { policy: "physical" });
  if (isRefused(c)) {
    if (absent(c.code)) return [];
    throw new DecisionLedgerError(`pins dir: ${c.code}`);
  }
  if (!fs29.existsSync(c.realPath)) return [];
  const out = [];
  for (const n of fs29.readdirSync(c.realPath).sort()) {
    if (!/^[a-f0-9]{32}\.json$/.test(n)) continue;
    const bytes = readInside(guildDir, path36.join(c.realPath, n));
    if (!bytes) continue;
    let pin;
    try {
      pin = JSON.parse(bytes.toString("utf8"));
    } catch {
      throw new DecisionLedgerError(`pin ${n} is not JSON`);
    }
    if (pin.schema_version !== DECISION_PIN_SCHEMA || !isEntity(pin.dependent) || !(pin.dependent_kind in KIND_HOME) || !Array.isArray(pin.decisions) || !pin.decisions.every((d) => isEntity(d, "decision"))) {
      throw new DecisionLedgerError(`pin ${n} is invalid`);
    }
    if (`${crypto10.createHash("sha256").update(pin.dependent.id).digest("hex").slice(0, 32)}.json` !== n) throw new DecisionLedgerError(`pin ${n} names another dependent`);
    out.push(pin);
  }
  return out;
}
function computeReport(guildDir, now) {
  const ledger = readDecisionLedger(guildDir);
  const pins2 = readPins(guildDir);
  const pageSha = /* @__PURE__ */ new Map();
  const pageOf = (st) => {
    if (!pageSha.has(st.page)) {
      let b = null;
      try {
        b = readInside(guildDir, path36.join(guildDir, st.page));
      } catch {
        b = null;
      }
      pageSha.set(st.page, b ? sha2(b) : null);
    }
    return pageSha.get(st.page) ?? null;
  };
  const referenced = /* @__PURE__ */ new Map();
  const dependents = [];
  for (const pin of pins2) {
    const stale = [];
    for (const d of pin.decisions) {
      const st = ledger.decisions.get(d.id);
      if (!st) {
        throw new DecisionLedgerError(`pin ${pin.dependent.id} names ${d.id}, which the ledger does not hold`);
      }
      if (st.status === "superseded") stale.push({ pinned: d, superseded_by: st.superseded_by, reason: "superseded" });
      else if (st.ref.revision !== d.revision) stale.push({ pinned: d, superseded_by: st.ref, reason: "revised" });
      else {
        const live = pageOf(st);
        if (live === null) stale.push({ pinned: d, superseded_by: null, reason: "page_missing" });
        else if (live !== st.ref.revision) stale.push({ pinned: d, superseded_by: null, reason: "page_changed" });
        else referenced.set(st.ref.id, st.ref);
      }
      const succId = st.status === "superseded" ? st.superseded_by?.id : st.ref.revision !== d.revision ? st.ref.id : void 0;
      const succ = succId ? ledger.decisions.get(succId) : void 0;
      if (succ?.status === "accepted" && pageOf(succ) === succ.ref.revision) referenced.set(succ.ref.id, succ.ref);
    }
    let observed = null;
    try {
      const b = readInside(guildDir, path36.join(guildDir, pin.path));
      observed = b ? sha2(b) : null;
    } catch {
      observed = null;
    }
    const reasons = stale.map((s) => `${s.pinned.id}: ${s.reason}${s.superseded_by ? ` by ${s.superseded_by.id}` : ""}`);
    const drift = observed !== pin.dependent.revision;
    if (drift) reasons.push(observed === null ? "dependent file is missing" : "dependent bytes changed since the pin; the pin was not updated");
    let state;
    if (pin.dependent_kind === "plan") state = stale.length || drift ? "replan_required" : "current";
    else state = stale.length ? "stale" : drift ? "unknown" : "current";
    dependents.push({ dependent: pin.dependent, dependent_kind: pin.dependent_kind, path: pin.path, pinned: pin.decisions, state, observed_revision: observed, stale_decisions: stale, reasons });
  }
  const memory = dependents.filter((d) => d.dependent_kind !== "plan");
  const memStale = memory.filter((d) => d.state === "stale").map((d) => d.dependent);
  const memUnknown = memory.filter((d) => d.state === "unknown").map((d) => d.dependent);
  const byId = (a, b) => a.id.localeCompare(b.id);
  return {
    schema_version: DECISION_PROPAGATION_SCHEMA,
    owner_source_id: ownerSourceId(guildDir),
    ledger_head: ledger.head,
    generated_at: now,
    decision_refs: [...referenced.values()].sort(byId),
    replan_required: dependents.filter((d) => d.state === "replan_required").map((d) => d.dependent).sort(byId),
    project_memory: { state: memUnknown.length ? "unknown" : memStale.length ? "stale" : "current_for_basis", stale: memStale.sort(byId), unknown: memUnknown.sort(byId) },
    dependents: dependents.sort((a, b) => byId(a.dependent, b.dependent))
  };
}
function decisionPublicationRefs(guildDir, now) {
  const home = decisionsHome(guildDir);
  if (!["events", "pins", "head.json"].some((n) => fs29.existsSync(path36.join(home, n)))) return null;
  const r = computeReport(path36.resolve(guildDir), now ?? (/* @__PURE__ */ new Date()).toISOString());
  if (r.decision_refs.length > C13_ENTITY_CAP || r.replan_required.length > C13_ENTITY_CAP) {
    throw new DecisionLedgerError(`decision refs exceed the C13 cap of ${C13_ENTITY_CAP}`);
  }
  const memStateReason = r.project_memory.state === "stale" ? `pinned decisions superseded or changed: ${r.project_memory.stale.map((e) => e.id).join(", ")}`.slice(0, 4096) : r.project_memory.state === "unknown" ? `memory changed since its pin: ${r.project_memory.unknown.map((e) => e.id).join(", ")}`.slice(0, 4096) : null;
  return {
    decision_refs: r.decision_refs,
    replan_required: r.replan_required,
    project_memory: {
      state: r.project_memory.state,
      reason: memStateReason,
      // Every dependent binding (its revision, pinned decisions and state) is in the digest.
      digest: sha2(canonicalJson2(r.dependents.map((d) => [d.dependent, d.state, d.pinned])))
    }
  };
}

// src/domains/knowledge/write/harvest.ts
var SCRUBBED_WRITER_BRAND = "__guild_scrubbed_writer__";
var scrubbedWikiWriter = Object.assign(
  (absPath, content, opts) => scrubbedWrite(absPath, content, { surface: "wiki", ...opts }),
  { [SCRUBBED_WRITER_BRAND]: true }
);
var FORBIDDEN_HARVEST_KEYS = Object.freeze(["labels", "label_taxonomy", "concern"]);

// src/domains/knowledge/context/working-set.ts
init_state();

// src/domains/knowledge/write/redirect-ledger.ts
init_state();

// src/domains/knowledge/publish/refresh-touched.ts
init_state();

// src/domains/knowledge/sources/graph/edge-document.ts
var path37 = __toESM(require("node:path"));
init_state();
function knowledgeLinksFile(storage) {
  return path37.join(knowledgeIndexesDir(storage.activeRoot), "knowledge-links.json");
}

// src/domains/knowledge/index/store-snapshot.ts
init_state();

// src/domains/knowledge/index/store-sqlite.ts
init_kernel();

// src/domains/knowledge/sources/store-sources.ts
var crypto11 = __toESM(require("node:crypto"));
var fs30 = __toESM(require("node:fs"));
var path38 = __toESM(require("node:path"));
init_state();
var CHUNKER_VERSION = "1";
function sha256Hex2(data) {
  return crypto11.createHash("sha256").update(data).digest("hex");
}
var posix2 = (p) => p.split(path38.sep).join("/");
function walkFiles(dir, accept, base = dir, out = []) {
  let entries;
  try {
    entries = fs30.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    const abs = path38.join(dir, e.name);
    if (e.isDirectory()) walkFiles(abs, accept, base, out);
    else if (e.isFile() && accept(posix2(path38.relative(base, abs)))) out.push(abs);
  }
  return out;
}
function readOnce2(ctx, files) {
  const out = [];
  for (const abs of files) {
    let bytes;
    try {
      bytes = fs30.readFileSync(abs);
    } catch {
      continue;
    }
    ctx.onFileRead?.(abs);
    out.push({ abs, rel: posix2(path38.relative(ctx.root, abs)), bytes, sha256: sha256Hex2(bytes) });
  }
  return out;
}
function digestOf(inputs) {
  if (inputs.length === 0) return null;
  const sorted = [...inputs].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return sha256Hex2(sorted.map((i) => `${i.path}\0${i.sha256}`).join("\n"));
}
function strings(v) {
  const list = Array.isArray(v) ? v : v === void 0 || v === null ? [] : [v];
  return list.filter((x) => typeof x === "string").map((x) => x.trim()).filter((x) => x !== "" && x !== "null");
}
function str2(v) {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : v instanceof Date ? v.toISOString() : null;
}
var CATEGORY_KIND = Object.freeze({
  standards: "rule",
  decisions: "decision",
  concepts: "concept",
  entities: "entity",
  context: "context",
  patterns: "pattern",
  research: "research",
  sources: "source",
  glossary: "glossary"
});
function chunkText(itemId, sourcePath, sourceSha, text, bodyOffset, body) {
  const lines = body.split("\n");
  const chunks = [];
  const headings = [];
  let start = 0;
  let cursor = 0;
  let buf = [];
  let path_ = "";
  const flush = (end) => {
    const t = buf.join("\n").trim();
    if (t !== "") {
      const normalized = t.replace(/\s+/g, " ");
      chunks.push({
        chunk_sha256: sha256Hex2(`${itemId}\0${path_}\0${normalized}`),
        item_id: itemId,
        source_path: sourcePath,
        source_sha256: sourceSha,
        span_start: bodyOffset + start,
        span_end: bodyOffset + end,
        heading_path: path_,
        text: t,
        chunker_version: CHUNKER_VERSION
      });
    }
    buf = [];
  };
  for (const line of lines) {
    const m = /^(#{1,6})\s+(.*)$/.exec(line);
    if (m) {
      flush(cursor);
      start = cursor;
      const level = m[1].length;
      headings.splice(level - 1);
      headings[level - 1] = m[2].trim();
      path_ = headings.filter(Boolean).join(" > ");
    }
    buf.push(line);
    cursor += line.length + 1;
  }
  flush(Math.min(cursor, body.length));
  void text;
  return chunks;
}
function titleFrom(fm, body, rel3) {
  const t = str2(fm["title"]);
  if (t) return t;
  const h = /^#\s+(.+)$/m.exec(body);
  return h ? h[1].trim() : path38.basename(rel3, path38.extname(rel3));
}
function importanceOf(content, category) {
  try {
    return resolveRecallImportance(content, category);
  } catch {
    return null;
  }
}
function markdownItem(ctx, f, opts) {
  const content = f.bytes.toString("utf8");
  let fm = {};
  let frontmatterText = "";
  let body = content;
  let bodyOffset = 0;
  try {
    const split = splitFrontmatter(content);
    if (split.frontmatter !== null) {
      frontmatterText = content.slice(0, content.length - split.body.length);
      body = split.body;
      bodyOffset = content.length - split.body.length;
      fm = parseFrontmatter(content) ?? {};
    }
  } catch {
    fm = {};
  }
  const declared = str2(fm["status"])?.toLowerCase();
  const status = opts.status ?? (declared === "superseded" ? "superseded" : declared === "candidate" ? "candidate" : "active");
  const item = {
    id: opts.id,
    kind: opts.kind,
    scope: ctx.scope,
    tier: opts.tier,
    status,
    supersedes: strings(fm["supersedes"]),
    channel: opts.channel,
    source_path: f.rel,
    source_sha256: f.sha256,
    title: titleFrom(fm, body, f.rel),
    frontmatter_text: frontmatterText,
    metadata: {
      applies_to: strings(fm["applies_to"]),
      sensitivity: (str2(fm["sensitivity"]) ?? "internal").toLowerCase(),
      confidence: str2(fm["confidence"]),
      importance: importanceOf(content, opts.category),
      author: str2(fm["author"]) ?? str2(fm["owner"]),
      updated_at: str2(fm["updated_at"]) ?? str2(fm["updated"]) ?? str2(fm["created_at"]) ?? str2(fm["date"]),
      source_refs: strings(fm["source_refs"])
    }
  };
  return { item, chunks: chunkText(opts.id, f.rel, f.sha256, content, bodyOffset, body) };
}
function wikiDirOf(storage) {
  const scope = storage.project ?? storage.workspace;
  return scope ? scope.knowledge() : null;
}
function wikiItemId(wikiRel) {
  return `wiki:${wikiRel.replace(/\.md$/, "")}`;
}
var WIKI_SOURCE = Object.freeze({
  id: "wiki",
  version: "1",
  read(ctx) {
    const wiki = wikiDirOf(ctx.storage);
    const files = wiki ? walkFiles(wiki, (rel3) => rel3.endsWith(".md")) : [];
    const read = readOnce2(ctx, files);
    const items = [];
    const chunks = [];
    const edges = [];
    for (const f of read) {
      const wikiRel = posix2(path38.relative(wiki, f.abs));
      const category = wikiRel.includes("/") ? wikiRel.split("/")[0] : wikiRel === "glossary.md" ? "glossary" : void 0;
      const kind = category && CATEGORY_KIND[category] || "page";
      const r = markdownItem(ctx, f, { id: wikiItemId(wikiRel), channel: "wiki", tier: "curated", kind, category });
      items.push(r.item);
      chunks.push(...r.chunks);
      for (const s of r.item.supersedes) edges.push({ from: r.item.id, to: s, type: "supersedes", channel: "wiki", tombstoned: false });
      for (const s of r.item.metadata.source_refs) edges.push({ from: r.item.id, to: s, type: "cites", channel: "wiki", tombstoned: false });
    }
    const inputs = read.map((f) => ({ path: f.rel, sha256: f.sha256 }));
    return { id: "wiki", version: "1", digest: digestOf(inputs), inputs, items, chunks, edges };
  }
});
var MEMORY_SOURCE = Object.freeze({
  id: "memory",
  version: "1",
  read(ctx) {
    const dir = path38.join(durableGuildDir(ctx.root), "memory");
    const files = walkFiles(dir, (rel3) => !rel3.startsWith("_archive/") && (rel3.startsWith("summaries/") || rel3.startsWith("lessons/")) && /\.(md|json)$/.test(rel3));
    const read = readOnce2(ctx, files);
    const items = [];
    const chunks = [];
    for (const f of read) {
      const memRel = posix2(path38.relative(dir, f.abs));
      const kind = memRel.startsWith("lessons/") ? "lesson" : "run_summary";
      const id2 = `memory:${memRel.replace(/\.(md|json)$/, "")}`;
      if (memRel.endsWith(".json")) {
        const md = { ...f, bytes: Buffer.from(`# ${path38.basename(memRel, ".json")}

${f.bytes.toString("utf8")}`) };
        const r = markdownItem(ctx, md, { id: id2, channel: "memory", tier: "memory", kind, status: "active" });
        r.item.source_sha256 = f.sha256;
        items.push(r.item);
        chunks.push(...r.chunks);
      } else {
        const r = markdownItem(ctx, f, { id: id2, channel: "memory", tier: "memory", kind, status: "active" });
        items.push(r.item);
        chunks.push(...r.chunks);
      }
    }
    const inputs = read.map((f) => ({ path: f.rel, sha256: f.sha256 }));
    return { id: "memory", version: "1", digest: digestOf(inputs), inputs, items, chunks, edges: [] };
  }
});
function candidatesDir(root) {
  return path38.join(durableGuildDir(root), "knowledge", "candidates");
}
var CANDIDATES_SOURCE = Object.freeze({
  id: "candidates",
  version: "1",
  read(ctx) {
    const dir = candidatesDir(ctx.root);
    const read = readOnce2(ctx, walkFiles(dir, (rel3) => rel3.endsWith(".md")));
    const items = [];
    const chunks = [];
    for (const f of read) {
      const rel3 = posix2(path38.relative(dir, f.abs));
      const r = markdownItem(ctx, f, { id: `candidate:${rel3.replace(/\.md$/, "")}`, channel: "candidate", tier: "curated", kind: "page", status: "candidate" });
      items.push(r.item);
      chunks.push(...r.chunks);
    }
    const inputs = read.map((f) => ({ path: f.rel, sha256: f.sha256 }));
    return { id: "candidates", version: "1", digest: digestOf(inputs), inputs, items, chunks, edges: [] };
  }
});
var GRAPH_SOURCE = Object.freeze({
  id: "graph",
  version: "1",
  read(ctx) {
    const empty = { id: "graph", version: "1", digest: null, inputs: [], items: [], chunks: [], edges: [], meta: { k03_generation: null, publication_sha256: null } };
    let pinned;
    try {
      pinned = readPublication(knowledgeIndexesDir(ctx.root));
    } catch {
      return empty;
    }
    if (!pinned) return empty;
    const artifactName = Object.entries(pinned.manifest.layers).find(([layer]) => layer === "structural_graph")?.[1]?.artifact ?? "knowledge-graph.json";
    const bytes = pinned.artifacts[artifactName];
    const items = [];
    const chunks = [];
    const edges = [];
    if (bytes) {
      let doc = {};
      try {
        doc = JSON.parse(bytes.toString("utf8"));
      } catch {
        doc = {};
      }
      const sha3 = sha256Hex2(bytes);
      for (const n of doc.nodes ?? []) {
        const nid = typeof n["id"] === "string" ? n["id"] : null;
        if (!nid) continue;
        const name = str2(n["name"]) ?? str2(n["label"]) ?? nid;
        const file = str2(n["path"]) ?? str2(n["file"]) ?? str2(n["source_path"]) ?? "";
        const summary = str2(n["summary"]) ?? str2(n["description"]) ?? "";
        const id2 = `graph:${nid}`;
        const text = [name, str2(n["type"]) ?? str2(n["kind"]) ?? "", file, summary].filter((s) => s !== "").join("\n");
        items.push({
          id: id2,
          kind: "code_symbol",
          scope: ctx.scope,
          tier: "derived",
          status: "active",
          supersedes: [],
          channel: "graph",
          source_path: file,
          source_sha256: sha3,
          title: name,
          frontmatter_text: "",
          metadata: { applies_to: [], sensitivity: "internal", confidence: str2(n["confidence"]), importance: null, author: null, updated_at: null, source_refs: file ? [file] : [] }
        });
        chunks.push({ chunk_sha256: sha256Hex2(`${id2}\0\0${text.replace(/\s+/g, " ")}`), item_id: id2, source_path: file, source_sha256: sha3, span_start: 0, span_end: text.length, heading_path: "", text, chunker_version: CHUNKER_VERSION });
      }
      for (const e of doc.edges ?? []) {
        const s = str2(e["source"]) ?? str2(e["from"]);
        const t = str2(e["target"]) ?? str2(e["to"]);
        if (!s || !t) continue;
        edges.push({ from: `graph:${s}`, to: `graph:${t}`, type: str2(e["type"]) ?? "relates", channel: "graph", tombstoned: e["tombstoned"] === true });
      }
    }
    const gen = pinned.pointer.generation;
    const pub = pinned.pointer.publication_sha256;
    return {
      id: "graph",
      version: "1",
      digest: sha256Hex2(`${gen}\0${pub}`),
      inputs: [{ path: `k03:${gen}`, sha256: pub }],
      items,
      chunks,
      edges,
      meta: { k03_generation: gen, publication_sha256: pub }
    };
  }
});
function edgeEndpointId(ref) {
  if (ref.startsWith("wiki:")) return wikiItemId(ref.slice("wiki:".length));
  return ref;
}
var EDGES_SOURCE = Object.freeze({
  id: "edges",
  version: "1",
  read(ctx) {
    const file = knowledgeLinksFile(ctx.storage);
    let bytes;
    try {
      bytes = fs30.readFileSync(file);
    } catch {
      return { id: "edges", version: "1", digest: null, inputs: [], items: [], chunks: [], edges: [] };
    }
    ctx.onFileRead?.(file);
    const sha3 = sha256Hex2(bytes);
    const edges = [];
    try {
      const doc = JSON.parse(bytes.toString("utf8"));
      for (const l of doc.links ?? []) {
        const from = str2(l["from"]);
        const to = str2(l["to"]);
        if (!from || !to) continue;
        edges.push({ from: edgeEndpointId(from), to: edgeEndpointId(to), type: str2(l["type"]) ?? str2(l["kind"]) ?? "relates", channel: "edges", tombstoned: l["tombstoned"] === true });
      }
    } catch {
    }
    return { id: "edges", version: "1", digest: sha3, inputs: [{ path: "cache:knowledge-links.json", sha256: sha3 }], items: [], chunks: [], edges };
  }
});
var BUILT_IN = Object.freeze([WIKI_SOURCE, MEMORY_SOURCE, CANDIDATES_SOURCE, GRAPH_SOURCE, EDGES_SOURCE]);

// src/domains/knowledge/index/store-snapshot.ts
var SNAPSHOT_RECLAIM_AGE_MS = 24 * 60 * 60 * 1e3;

// src/domains/knowledge/publish/freshness-boundary.ts
var BACKGROUND_STRUCTURAL_POLICY = Object.freeze({
  policy: "guild.learn.background_structural.v1",
  channel: "structural_graph",
  max_jobs: 4,
  max_paths_per_job: 64
});
var BACKGROUND_HARD_LIMITS = Object.freeze({ max_jobs: 16, max_paths_per_job: 256 });

// src/domains/knowledge/publish/publication-boundary.ts
init_state();
var AFTER_EDIT_BUDGET = Object.freeze({ max_files: 0, max_bytes: 0 });

// src/domains/knowledge/context/research-packet.ts
init_state();

// src/domains/knowledge/index/wiki-index.ts
init_state();

// src/domains/knowledge/sources/wiki/fs-scanner.ts
init_state();

// src/domains/knowledge/sources/wiki/wiki-supersede.ts
init_state();

// src/domains/knowledge/sources/wiki/fs-scanner.ts
var MAX_FILE_BYTES = 512 * 1024;

// src/domains/knowledge/retrieval/recall.ts
init_kernel();

// src/domains/knowledge/sources/graph/graph-query.ts
init_kernel();
init_state();
var ENTRY_POINT_NAMES = sealSet(["main", "__main__"], "ENTRY_POINT_NAMES");

// src/domains/knowledge/retrieval/recall.ts
init_state();

// src/domains/knowledge/index/store-local.ts
init_state();

// src/domains/knowledge/embed/embedder.ts
init_security();
init_state();

// src/domains/knowledge/embed/embedding-store.ts
init_state();
var SEGMENT_RECLAIM_AGE_MS = 24 * 60 * 60 * 1e3;
var MAGIC = Buffer.from("GVEC\0\0\0", "latin1");

// src/domains/knowledge/sources/wiki/wiki-render.ts
init_kernel();

// src/domains/knowledge/retrieval/query-key.ts
init_kernel();
init_state();
var POSIX = process.platform !== "win32";

// src/domains/knowledge/retrieval/retrieval-ledger.ts
var crypto12 = __toESM(require("node:crypto"));
var os4 = __toESM(require("node:os"));
init_kernel();
init_state();
var RETRIEVAL_LIMITS = Object.freeze({
  max_results: 200,
  max_ref_bytes: 512,
  max_preview_bytes: 256,
  /** Larger queries are not scrubbed (cost); they carry no hash and no preview. */
  max_scrub_query_bytes: 64 * 1024,
  max_record_bytes: 256 * 1024,
  max_files: 2e4
});
var PROCESS_CLOCK_REF = crypto12.createHash("sha256").update(`${os4.hostname()}|${process.pid}|${Date.now() - Math.round(process.uptime() * 1e3)}`).digest("hex").slice(0, 16);

// src/domains/knowledge/remote/memory-adapter.ts
init_state();

// src/domains/knowledge/sources/graph/knowledge-graph-contract.ts
init_kernel();
var NODE_CATEGORIES2 = sealSet([
  "function",
  "class",
  "module",
  "config",
  "endpoint",
  "pipeline",
  "schema",
  "concept",
  "fact",
  "claim",
  "principle",
  "definition",
  "example",
  "guide",
  "tutorial",
  "reference",
  "overview",
  "changelog",
  "architecture",
  "decision",
  "standard",
  "recipe",
  "checklist",
  "component",
  "domain",
  "diagram",
  "index",
  "note"
], "NODE_CATEGORIES");

// src/domains/knowledge/sources/graph/learn-route.ts
var LEARN_SUB_VERBS = Object.freeze(["map", "graph", "knowledge", "onboard", "diff", "explain", "harvest"]);
var LEARN_CHAPTERS = Object.freeze({
  map: "references/learn-map.md",
  graph: "references/learn-graph.md",
  knowledge: "references/learn-knowledge.md",
  onboard: "references/learn-onboard.md",
  diff: "references/learn-diff.md",
  explain: "references/learn-explain.md",
  harvest: "references/learn-harvest.md"
});
var LEARN_ROUTES = Object.freeze([
  "full_learn",
  "cheap_map_only",
  "workspace_full_learn",
  "workspace_plan_only",
  "confirm_target",
  "chapter",
  "usage"
]);
var LEARN_USAGE = `usage: /guild:learn [${LEARN_SUB_VERBS.join("|")}] [target] [--rigor=quick|standard|deep]`;
var KNOWLEDGE_TIER = Object.freeze({
  full_learn: "after_oq1_gate",
  cheap_map_only: "not_run",
  workspace_full_learn: "deferred",
  workspace_plan_only: "not_run"
});

// src/domains/knowledge/write/wiki-write.ts
init_security();
init_state();

// src/domains/knowledge/sources/memory/memory-lessons.ts
init_state();

// src/domains/knowledge/retrieval/retrieval-spool.ts
init_state();
var UNATTRIBUTED_MAX_AGE_MS = 24 * 60 * 60 * 1e3;

// src/domains/knowledge/index/store-workspace.ts
init_state();

// src/domains/knowledge/embed/embedding-job.ts
init_security();

// src/domains/knowledge/index/store-composite.ts
init_security();
init_config2();

// src/domains/knowledge/remote/remote-factory.ts
init_config2();

// src/domains/knowledge/remote/remote-pgvector.ts
init_security();
init_state();
var PG_SCHEMA = "guild_knowledge";
var PG_SERVICE_SCHEMA_SQL = `
CREATE EXTENSION IF NOT EXISTS vector;
CREATE SCHEMA IF NOT EXISTS ${PG_SCHEMA};
CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.generations (
  namespace text NOT NULL, repo_id text NOT NULL, generation bigint NOT NULL,
  commit_sha text NOT NULL, state text NOT NULL CHECK (state IN ('building', 'head', 'superseded')),
  index_schema text NOT NULL, chunker_version text NOT NULL, embed_model text, dim integer, origin_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz, superseded_at timestamptz,
  PRIMARY KEY (namespace, repo_id, generation));
CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.heads (
  namespace text NOT NULL, repo_id text NOT NULL, generation bigint NOT NULL,
  PRIMARY KEY (namespace, repo_id));
CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.items (
  namespace text NOT NULL, repo_id text NOT NULL, generation bigint NOT NULL, item_id text NOT NULL,
  kind text NOT NULL, title text NOT NULL, source_path text NOT NULL, content_sha256 text NOT NULL,
  sensitivity text NOT NULL, metadata jsonb NOT NULL,
  PRIMARY KEY (namespace, repo_id, generation, item_id));
CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.chunks (
  namespace text NOT NULL, repo_id text NOT NULL, generation bigint NOT NULL, item_id text NOT NULL,
  chunk_sha256 text NOT NULL, heading_path text NOT NULL, span_start integer NOT NULL, text text NOT NULL,
  embed_model text, embedding vector,
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', text)) STORED,
  PRIMARY KEY (namespace, repo_id, generation, item_id, chunk_sha256));
CREATE INDEX IF NOT EXISTS chunks_tsv ON ${PG_SCHEMA}.chunks USING gin (tsv);
CREATE TABLE IF NOT EXISTS ${PG_SCHEMA}.edges (
  namespace text NOT NULL, repo_id text NOT NULL, generation bigint NOT NULL,
  src text NOT NULL, dst text NOT NULL, type text NOT NULL,
  PRIMARY KEY (namespace, repo_id, generation, src, dst, type));
DO $$ BEGIN CREATE ROLE guild_reader NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE guild_publisher NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON SCHEMA ${PG_SCHEMA} TO guild_reader, guild_publisher;
GRANT SELECT ON ALL TABLES IN SCHEMA ${PG_SCHEMA} TO guild_reader;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${PG_SCHEMA} TO guild_publisher;
`;
var T = (name) => `${PG_SCHEMA}.${name}`;
var HEAD_SQL = `SELECT g.* FROM ${T("heads")} h JOIN ${T("generations")} g
  ON g.namespace = h.namespace AND g.repo_id = h.repo_id AND g.generation = h.generation WHERE h.namespace = $1`;

// src/domains/knowledge/remote/remote-qdrant.ts
init_security();
init_state();

// src/domains/knowledge/remote/remote-publisher.ts
init_config2();
init_security();
init_state();

// src/domains/knowledge/index/wiki-importance.ts
init_kernel();
init_state();
var STRUCTURAL_BASENAMES = sealSet([
  "index.md",
  "readme.md",
  "log.md",
  "query.md",
  "transfer-manifest.md"
], "STRUCTURAL_BASENAMES");

// src/domains/knowledge/sources/wiki/wiki-lint-checks.ts
init_kernel();
init_state();
var yaml3 = loadYamlApi();
var DEFAULT_CONCERN_ENUM = Object.freeze([
  "architecture",
  "security",
  "performance",
  "reliability",
  "data",
  "api",
  "ux",
  "build",
  "ops"
]);

// src/domains/knowledge/context/phase-start.ts
init_state();

// src/domains/knowledge/publish/dependency-graph-schema.ts
init_kernel();
var DEPENDENCY_GRAPH_SCHEMA_VERSION = "guild.dependency_graph.v1";
var DEPENDENCY_GRAPH_V1_EXAMPLE = deepFreeze({
  schema_version: DEPENDENCY_GRAPH_SCHEMA_VERSION,
  nodes: [
    { id: "guild-plugin", path: "plugin" },
    { id: "guild-website", path: "website" },
    { id: "guild-benchmark", path: "benchmark" }
  ],
  edges: [
    { from: "guild-website", to: "guild-plugin", reason: "docs the plugin surface" },
    { from: "guild-benchmark", to: "guild-plugin", reason: "evals the plugin behavior" }
  ]
});

// src/domains/knowledge/publish/dependency-graph-reader.ts
init_state();

// src/domains/knowledge/write/ingest-similarity.ts
init_security();
init_state();

// scripts/learn/lib/paths.ts
var fs32 = __toESM(require("fs"));
var path41 = __toESM(require("path"));
var import_child_process2 = require("child_process");
init_ensure_storage_layout();
init_state();
init_kernel();

// scripts/learn/lib/tsconfig-chain.ts
var fs31 = __toESM(require("fs"));
var path40 = __toESM(require("path"));
var TSCONFIG_MAX_DEPTH = 8;
var LINE_BREAK = /[\n\r\u2028\u2029]/;
function parseJsonc(text) {
  const src = text.charCodeAt(0) === 65279 ? text.slice(1) : text;
  let noComments = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"') j += src[j] === "\\" ? 2 : 1;
      if (j >= src.length) throw new SyntaxError("parseJsonc: unterminated string");
      noComments += src.slice(i, j + 1);
      i = j;
    } else if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && !LINE_BREAK.test(src[i])) i++;
      noComments += "\n";
    } else if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      if (end < 0) throw new SyntaxError("parseJsonc: unterminated block comment");
      noComments += " ";
      i = end + 1;
    } else {
      noComments += c;
    }
  }
  let out = "";
  for (let i = 0; i < noComments.length; i++) {
    const c = noComments[i];
    if (c === '"') {
      let j = i + 1;
      while (j < noComments.length && noComments[j] !== '"') j += noComments[j] === "\\" ? 2 : 1;
      out += noComments.slice(i, j + 1);
      i = j;
      continue;
    }
    if (c === ",") {
      let k = i + 1;
      while (k < noComments.length && /\s/.test(noComments[k])) k++;
      if (noComments[k] === "}" || noComments[k] === "]") continue;
    }
    out += c;
  }
  return JSON.parse(out);
}
function contained2(root, abs) {
  const rel3 = path40.relative(root, abs);
  if (rel3 === "" || rel3.startsWith("..") || path40.isAbsolute(rel3)) return null;
  return rel3.split(path40.sep).join("/");
}
function isAbsentError(err) {
  const code = err?.code;
  return code === "ENOENT" || code === "ENOTDIR";
}
function entryPresent(root, rel3) {
  try {
    fs31.lstatSync(path40.join(root, rel3));
    return true;
  } catch (err) {
    return !isAbsentError(err);
  }
}
function presentNonDirectory(root, rel3) {
  try {
    return !fs31.lstatSync(path40.join(root, rel3)).isDirectory();
  } catch (err) {
    return !isAbsentError(err);
  }
}
function readJson(root, rel3) {
  const bytes = readContainedFile(root, rel3);
  if (!bytes) return null;
  try {
    const v = parseJsonc(bytes.toString("utf8"));
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
function candidates(root, fromRel, spec, probed, refuse2) {
  const fromDir = path40.join(root, path40.posix.dirname(fromRel));
  const withJson = (p) => p.endsWith(".json") ? [p] : [p, `${p}.json`];
  if (spec.startsWith("./") || spec.startsWith("../") || path40.isAbsolute(spec)) {
    const rels = withJson(path40.resolve(fromDir, spec)).map((abs) => contained2(root, abs));
    return rels.every((r) => r === null) ? "escape" : rels.filter((r) => r !== null);
  }
  const out = [];
  const push = (abs) => {
    const rel3 = contained2(root, abs);
    if (rel3) out.push(rel3);
  };
  for (let dir = fromDir; ; dir = path40.dirname(dir)) {
    const base = path40.join(dir, "node_modules", spec);
    for (const abs of withJson(base)) push(abs);
    const pkgRel = contained2(root, path40.join(base, "package.json"));
    if (pkgRel) probed.add(pkgRel);
    const pkg = pkgRel ? readJson(root, pkgRel) : null;
    if (pkgRel && !pkg && entryPresent(root, pkgRel)) refuse2(`${pkgRel}: not a contained, parseable regular file`);
    if (pkg && pkg.tsconfig !== void 0) {
      if (typeof pkg.tsconfig !== "string") refuse2(`${pkgRel}: tsconfig field is not a string`);
      else if (contained2(root, path40.join(base, pkg.tsconfig)) === null) refuse2(`${pkgRel}: tsconfig ${pkg.tsconfig} outside worktree`);
      else push(path40.join(base, pkg.tsconfig));
    }
    push(path40.join(base, "tsconfig.json"));
    if (contained2(root, dir) === null) break;
  }
  return out;
}
function loadTsconfigChain(root, rootConfig = "tsconfig.json") {
  const hops = [];
  const unresolved = [];
  const probedSet = /* @__PURE__ */ new Set();
  const done = () => ({ hops, unresolved, probed: [...probedSet].sort() });
  const byPath = /* @__PURE__ */ new Map();
  probedSet.add(rootConfig);
  if (!entryPresent(root, rootConfig)) return done();
  if (!readContainedFile(root, rootConfig)) {
    unresolved.push(`${rootConfig}: not a contained regular file`);
    return done();
  }
  const first = readJson(root, rootConfig);
  if (!first) {
    unresolved.push(`${rootConfig}: unparseable`);
    return done();
  }
  const top = { path: rootConfig, json: first, parents: [] };
  hops.push(top);
  byPath.set(rootConfig, top);
  const visit = (from, stack) => {
    const ext = from.json.extends;
    const specs = typeof ext === "string" ? [ext] : Array.isArray(ext) ? ext.filter((s) => typeof s === "string") : [];
    for (const spec of specs) {
      const tag = `${from.path} -> ${spec}`;
      if (stack.size > TSCONFIG_MAX_DEPTH) {
        unresolved.push(`${tag}: depth>${TSCONFIG_MAX_DEPTH}`);
        continue;
      }
      const refused = [];
      const cands = candidates(root, from.path, spec, probedSet, (why) => refused.push(why));
      if (refused.length) {
        for (const why of refused) unresolved.push(`${tag}: ${why}`);
        continue;
      }
      if (cands === "escape") {
        unresolved.push(`${tag}: outside worktree`);
        continue;
      }
      let hit;
      let refusedHit;
      for (const rel3 of cands) {
        probedSet.add(rel3);
        if (readContainedFile(root, rel3) !== null) {
          hit = rel3;
          break;
        }
        if (presentNonDirectory(root, rel3)) {
          refusedHit = rel3;
          break;
        }
      }
      if (refusedHit) {
        unresolved.push(`${tag}: not a contained regular file`);
        continue;
      }
      if (!hit) {
        unresolved.push(`${tag}: not a contained regular file`);
        continue;
      }
      if (stack.has(hit)) {
        unresolved.push(`${tag}: cycle`);
        continue;
      }
      let hop = byPath.get(hit);
      if (!hop) {
        const json = readJson(root, hit);
        if (!json) {
          unresolved.push(`${tag}: unparseable`);
          continue;
        }
        hop = { path: hit, json, parents: [] };
        byPath.set(hit, hop);
        hops.push(hop);
        visit(hop, /* @__PURE__ */ new Set([...stack, hit]));
      }
      from.parents.push(hop);
    }
  };
  visit(top, /* @__PURE__ */ new Set([rootConfig]));
  return done();
}

// scripts/learn/lib/paths.ts
function parseCwd(argv) {
  return parseFlag(argv, "cwd") ?? process.env["GUILD_CWD"] ?? process.cwd();
}
function parseFlag(argv, name) {
  const eq = `--${name}=`;
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i] === `--${name}` ? argv[i + 1] : argv[i].startsWith(eq) ? argv[i].slice(eq.length) : void 0;
    if (v === void 0 && argv[i] !== `--${name}`) continue;
    if (!v || v.startsWith("--")) throw new Error(`--${name} needs a value (--${name} <v> or --${name}=<v>)`);
    return v;
  }
  return void 0;
}
function hasFlag(argv, name) {
  return argv.includes(`--${name}`);
}
function resolveMainRepoRoot(cwd) {
  try {
    const commonDir = (0, import_child_process2.execFileSync)("git", ["rev-parse", "--git-common-dir"], {
      cwd,
      encoding: "utf-8"
    }).trim();
    const abs = path41.isAbsolute(commonDir) ? commonDir : path41.resolve(cwd, commonDir);
    const root = path41.dirname(abs);
    if (fs32.existsSync(root)) return root;
  } catch {
  }
  return path41.resolve(cwd);
}
function isLink(p) {
  try {
    return fs32.lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}
function sameDir(a, b) {
  try {
    return fs32.realpathSync(a) === fs32.realpathSync(b);
  } catch {
    return path41.resolve(a) === path41.resolve(b);
  }
}
function guildPaths(cwd) {
  const repoRoot = resolveMainRepoRoot(cwd);
  const sourceRoot = resolveSourceWorktreeRoot(cwd);
  const guildDir = durableGuildDir(repoRoot);
  const indexesDir = knowledgeIndexesDir(repoRoot);
  const runsDir = path41.join(guildDir, "runs");
  return {
    repoRoot,
    sourceRoot: sameDir(sourceRoot, repoRoot) ? repoRoot : sourceRoot,
    guildDir,
    indexesDir,
    runsDir,
    codebaseMap: path41.join(indexesDir, "codebase-map.json"),
    knowledgeGraph: path41.join(indexesDir, "knowledge-graph.json"),
    knowledgeLinks: path41.join(indexesDir, "knowledge-links.json"),
    knowledgeRecall: path41.join(indexesDir, "knowledge-recall.json"),
    fingerprint: path41.join(indexesDir, "understand-fingerprint.json"),
    partialGraph: path41.join(indexesDir, "understand-partial-graph.json"),
    readPath: (p) => knowledgeIndexReadPath(repoRoot, path41.relative(indexesDir, p))
  };
}
var SCAN_MAX_FILES = 2e4;
function computeLearnSourceBasis(cwd, opts = {}) {
  const probe = probeWorktree(cwd);
  const sourceRoot = probe.root;
  const maxFiles = opts.maxFiles ?? SCAN_MAX_FILES;
  const { files, filter, truncated, unreadable, unsupported } = walkRepo(sourceRoot, maxFiles);
  const subGuilds = [...registeredSubGuildPaths(sourceRoot)].sort();
  const guildignore = readContainedFile(sourceRoot, ".guildignore");
  const ignorePath = path41.join(sourceRoot, ".guildignore");
  const guildignoreRefused = !guildignore && (isLink(ignorePath) || fs32.existsSync(ignorePath));
  const scanPolicy = {
    policy: "guild.learn.scan_policy.v1",
    walker: "walkRepo",
    default_ignore: [...DEFAULT_IGNORE_PATTERNS],
    guildignore: guildignore ? guildignore.toString("utf8") : null,
    sub_guilds_skipped: subGuilds,
    symlinks: "not_followed",
    max_files: maxFiles,
    bytes: "raw"
  };
  const tsconfig = loadTsconfigChain(sourceRoot);
  return computeSourceBasis({
    sourceRoot,
    probe,
    deadline: opts.deadline,
    files,
    inScope: (rel3) => !filter.isIgnored(rel3) && !subGuilds.some((g) => rel3 === g || rel3.startsWith(`${g}/`)),
    scanPolicy,
    resolverPolicy: {
      policy: "guild.learn.resolver_policy.v1",
      resolver: "structural",
      version: 1,
      tsconfig: `extends chain; contained regular files only; depth<=${TSCONFIG_MAX_DEPTH}`
    },
    resolverInputs: ["package.json", ...tsconfig.hops.map((h) => h.path), ...tsconfig.probed],
    resolverUnresolved: [
      ...tsconfig.unresolved,
      ...guildignoreRefused ? [".guildignore: not a contained regular file"] : [],
      // K02: files past the cap are neither inventoried nor compared.
      ...truncated ? [`scan: max_files (${maxFiles}) exceeded; inventory incomplete`] : [],
      ...unreadable.map((d) => `scan: directory ${d || "."} unreadable; inventory incomplete`),
      ...unsupported.map((p) => `scan: ${JSON.stringify(p)} has a backslash or non-UTF-8 bytes in its name; inventory incomplete`)
    ]
  });
}
var LEARN_VERIFY_BUDGET = Object.freeze({ max_files: SCAN_MAX_FILES, max_bytes: 256 * 1024 * 1024, max_ms: 1e4 });
function readJson2(filePath) {
  try {
    return JSON.parse(fs32.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

// scripts/learn/kg-query.ts
var MAX_LIMIT = 50;
function main() {
  const argv = process.argv.slice(2);
  const cwd = parseCwd(argv);
  const gp = guildPaths(cwd);
  const graph = readJson2(gp.readPath(gp.knowledgeRecall));
  if (!graph) {
    const neighborOf2 = parseFlag(argv, "neighbors");
    const json2 = hasFlag(argv, "json");
    if (json2) {
      process.stdout.write(
        JSON.stringify({ count: 0, capped: false, results: [] }, null, 2) + "\n"
      );
    } else if (neighborOf2) {
      process.stdout.write("");
    } else {
      process.stdout.write("(no matches)\n");
    }
    return;
  }
  const neighborOf = parseFlag(argv, "neighbors");
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(parseFlag(argv, "limit") ?? "20", 10) || 20));
  const json = hasFlag(argv, "json");
  if (neighborOf) {
    const out = graph.edges.filter((e) => e.source === neighborOf || e.target === neighborOf).slice(0, limit).map((e) => ({ ...e }));
    process.stdout.write(
      json ? JSON.stringify(out, null, 2) + "\n" : out.map((e) => `${e.source} -[${e.type}/${e.direction}]-> ${e.target}`).join("\n") + "\n"
    );
    return;
  }
  const q = (parseFlag(argv, "q") ?? "").toLowerCase().trim();
  const terms = q.split(/\s+/).filter(Boolean);
  const typeFilter = (parseFlag(argv, "type") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const typeSet = new Set(typeFilter);
  let candidates2 = graph.nodes;
  if (typeSet.size) candidates2 = candidates2.filter((n) => typeSet.has(n.type));
  const ranked = rankKgNodes(
    candidates2,
    graph.edges ?? [],
    terms,
    limit,
    graph.nodes ?? []
  );
  if (json) {
    const results = ranked.map((x) => {
      const base = {
        id: x.n.id,
        type: x.n.type,
        name: x.n.name,
        confidence: x.n.confidence,
        source_refs: (x.n.source_refs ?? []).slice(0, 2)
      };
      const ext = x.n;
      if (ext.importance !== void 0) base.importance = ext.importance;
      if (typeof ext.importance_score === "number") base.importance_score = ext.importance_score;
      return base;
    });
    process.stdout.write(
      JSON.stringify(
        { count: ranked.length, capped: candidates2.length > limit, results },
        null,
        2
      ) + "\n"
    );
  } else {
    process.stdout.write(
      ranked.map((x) => `${x.n.type}	${x.n.id}	${x.n.confidence}	${(x.n.source_refs ?? [])[0] ?? ""}`).join("\n") + (ranked.length ? "\n" : "(no matches)\n")
    );
  }
}
if (require.main === module && /^kg-query\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  main();
}

// scripts/learn/lib/publish.ts
var fs33 = __toESM(require("fs"));
var path42 = __toESM(require("path"));
init_sealed_collections();
init_state();
init_ensure_storage_layout();

// scripts/learn/lib/structural.ts
init_kernel();

// scripts/learn/lib/bundle-validate.ts
init_schema();

// scripts/learn/lib/structural.ts
var STRUCTURAL_EXTRACTOR = "structural-v1";
var STRUCTURAL_NODE_TYPES = sealSet(["file", "function", "class"], "STRUCTURAL_NODE_TYPES");
var STRUCTURAL_EDGE_TYPES = sealSet([
  "contains",
  "imports",
  "calls",
  "inherits",
  "implements"
], "STRUCTURAL_EDGE_TYPES");
var STRUCTURAL_PROFILE_KEYS = Object.freeze([
  // size (3)
  "loc",
  "sloc",
  "comment_lines",
  // control flow (12)
  "if_count",
  "else_count",
  "for_count",
  "while_count",
  "switch_count",
  "case_count",
  "try_count",
  "catch_count",
  "return_count",
  "throw_count",
  "break_continue_count",
  "ternary_count",
  // boolean / async data flow (2)
  "logical_op_count",
  "await_count",
  // nesting (1)
  "max_nesting_depth",
  // data flow (4)
  "param_count",
  "call_count",
  "assignment_count",
  "decl_count",
  // aggregate + Halstead-lite (3)
  "branch_count",
  "distinct_identifiers",
  "token_count"
]);
var STRUCTURAL_CACHE_VERSION = `${STRUCTURAL_EXTRACTOR}|sp:${STRUCTURAL_PROFILE_KEYS.length}|cfg:3`;
function canonicalize(g) {
  const nodes = [...g.nodes].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const edges = [...g.edges].sort((a, b) => {
    const ak = `${a.type}|${a.source}|${a.target}`;
    const bk = `${b.type}|${b.source}|${b.target}`;
    if (ak !== bk) return ak < bk ? -1 : 1;
    const at = JSON.stringify([a.type, a.source, a.target]);
    const bt = JSON.stringify([b.type, b.source, b.target]);
    return at < bt ? -1 : at > bt ? 1 : 0;
  });
  return { nodes, edges };
}
function structuralSubset(g) {
  const isStructural = (x) => x.extractor === STRUCTURAL_EXTRACTOR || x.structural === true;
  return canonicalize({
    nodes: g.nodes.filter((n) => isStructural(n)),
    edges: g.edges.filter((e) => isStructural(e))
  });
}

// scripts/learn/lib/publish.ts
var GRAPH_ARTIFACT = "knowledge-graph.json";
var RECALL_ARTIFACT = "knowledge-recall.json";
function parse2(b) {
  if (!b) return null;
  try {
    return JSON.parse(b.toString("utf8"));
  } catch {
    return null;
  }
}
var ANNOTATIONS = ["component", "domain"];
var isStructuralNode = (n) => {
  const r = n;
  return r.extractor === STRUCTURAL_EXTRACTOR || r.structural === true;
};
function structuralView(g) {
  const sub = structuralSubset({ nodes: g?.nodes ?? [], edges: g?.edges ?? [] });
  return {
    nodes: sub.nodes.map((n) => {
      const c = { ...n };
      for (const k of ANNOTATIONS) delete c[k];
      return c;
    }),
    edges: sub.edges
  };
}
function semanticView(g) {
  const nodes = (g?.nodes ?? []).filter((n) => n.extractor !== STRUCTURAL_EXTRACTOR).map((n) => {
    const c = { ...n };
    if (c.structural === true) {
      delete c.structural;
      delete c.sp;
      delete c.language;
    }
    return c;
  }).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const edges = (g?.edges ?? []).filter((e) => e.extractor !== STRUCTURAL_EXTRACTOR && e.structural !== true).map((e) => JSON.stringify([e.type, e.source, e.target, e])).sort();
  const labels = (g?.nodes ?? []).filter(isStructuralNode).map((n) => {
    const r = n;
    return [r.id, ...ANNOTATIONS.map((k) => r[k] ?? null)];
  }).filter((row) => row.slice(1).some((v) => v !== null)).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return { nodes, edges, labels, layers: g?.layers ?? [], tour: g?.tour ?? [] };
}
function nodeMap(g) {
  return new Map((g?.nodes ?? []).map((n) => [String(n.id), n]));
}
var stripStamps = (n) => {
  const c = { ...n };
  delete c.structural;
  delete c.sp;
  delete c.language;
  return c;
};
function semanticLoss(destination, next) {
  if (!destination) return null;
  const after = nodeMap(next);
  for (const n of destination.nodes ?? []) {
    const r = n;
    const a = after.get(String(r.id));
    if (r.extractor !== STRUCTURAL_EXTRACTOR) {
      if (!a) return `semantic node ${String(r.id)} removed`;
      if (JSON.stringify(basisDigest(stripStamps(r))) !== JSON.stringify(basisDigest(stripStamps(a)))) return `semantic node ${String(r.id)} changed`;
    }
    if (a) {
      for (const k of ANNOTATIONS) if (r[k] !== void 0 && a[k] !== r[k]) return `label ${k} on ${String(r.id)} changed`;
    }
  }
  const key = (e) => JSON.stringify([e.source, e.target]);
  const edges = new Set((next?.edges ?? []).map(key));
  for (const e of destination.edges ?? []) {
    const r = e;
    if (r.extractor === STRUCTURAL_EXTRACTOR || r.structural === true) continue;
    if (after.has(e.source) && after.has(e.target) && !edges.has(key(e))) return `semantic edge ${key(e)} removed`;
  }
  return null;
}
function structuralLoss(destination, next) {
  if (!destination) return null;
  const before = structuralView(destination);
  const after = structuralView(next);
  const nodes = new Map(after.nodes.map((n) => [String(n.id), basisDigest(n)]));
  for (const n of before.nodes) {
    const h = nodes.get(String(n.id));
    if (!h) return `structural node ${String(n.id)} removed`;
    if (h !== basisDigest(n)) return `structural node ${String(n.id)} changed`;
  }
  const edges = new Set(after.edges.map((e) => JSON.stringify([e.source, e.target, e.type])));
  for (const e of before.edges) if (!edges.has(JSON.stringify([e.source, e.target, e.type]))) return `structural edge ${e.source}->${e.target} removed`;
  return null;
}
var LEARN_LAYERS = Object.freeze({
  structural_graph: { artifact: GRAPH_ARTIFACT, digest: (a) => basisDigest(structuralView(parse2(a[GRAPH_ARTIFACT]))) },
  semantic_graph: { artifact: GRAPH_ARTIFACT, digest: (a) => basisDigest(semanticView(parse2(a[GRAPH_ARTIFACT]))) },
  recall: {
    artifact: RECALL_ARTIFACT,
    digest: (a) => basisDigest(a[RECALL_ARTIFACT] ? a[RECALL_ARTIFACT].toString("base64") : null)
  }
});
function baseFrom(pinned, t) {
  if (pinned) {
    const bypassed = exportProvenance(t.indexesDir, GRAPH_ARTIFACT).provenance === "bypassed";
    return { pinned, graph: parse2(pinned.artifacts[GRAPH_ARTIFACT]), recall: pinned.artifacts[RECALL_ARTIFACT] ?? null, bypassed_export: bypassed };
  }
  let graph = null;
  try {
    graph = JSON.parse(fs33.readFileSync(path42.join(t.indexesDir, GRAPH_ARTIFACT), "utf8"));
  } catch {
    graph = null;
  }
  return { pinned: null, graph, recall: null, bypassed_export: false };
}
function readLearnBase(t) {
  return baseFrom(readPublication(t.indexesDir), t);
}
function jsonBytes(data) {
  return JSON.stringify(data, null, 2) + "\n";
}
function encode(artifacts) {
  const out = {};
  for (const [k, v] of Object.entries(artifacts)) out[k] = Buffer.isBuffer(v) ? v : typeof v === "string" ? v : jsonBytes(v);
  return out;
}
function publishBuilt(t, opts) {
  const basis = opts.basis;
  const ownerId = sourceWorktreeId(t.repoRoot);
  const rebase = opts.rebase;
  const structuralOnly = opts.channels.every((c) => c === "structural_graph");
  const touchesGraph = opts.channels.some((c) => c === "structural_graph" || c === "semantic_graph");
  return publishGeneration({
    indexesDir: t.indexesDir,
    identity: { source_id: ownerId, durable_owner_source_id: ownerId, publication_scope_source_id: ownerId },
    layers: LEARN_LAYERS,
    channels: opts.channels,
    base: opts.base.pinned?.pointer ?? null,
    basis,
    observe: () => computeLearnSourceBasis(t.sourceRoot),
    artifacts: encode(opts.artifacts),
    rebase: rebase ? (cur) => encode(rebase(baseFrom(cur, t))) : void 0,
    provenance: opts.provenance,
    provenanceReason: opts.provenanceReason,
    preserve: structuralOnly ? (dest, next) => semanticLoss(parse2(dest?.[GRAPH_ARTIFACT]), parse2(next[GRAPH_ARTIFACT])) : touchesGraph ? (dest, next) => structuralLoss(parse2(dest?.[GRAPH_ARTIFACT]), parse2(next[GRAPH_ARTIFACT])) : void 0,
    exports: [GRAPH_ARTIFACT, RECALL_ARTIFACT],
    // K04: the owner's decision refs and replan signals ride on every generation.
    decisions: () => decisionPublicationRefs(durableGuildDir(t.repoRoot)),
    lockTimeoutMs: opts.lockTimeoutMs
  });
}
function publishLearnArtifacts(t, opts) {
  if (opts.base && !opts.basis) throw new Error("publishLearnArtifacts: a supplied base needs the basis taken before it was read");
  const basis = opts.basis ?? computeLearnSourceBasis(t.sourceRoot);
  const base = opts.base ?? readLearnBase(t);
  return publishBuilt(t, { ...opts, basis, base, artifacts: opts.build(base), rebase: opts.rebase === false ? void 0 : opts.build });
}
var PUBLICATION_WRITERS = deepFreeze([
  { file: "scripts/learn/extract-structural.ts", channels: ["structural_graph"], rebase: true },
  { file: "scripts/learn/resolve-calls.ts", channels: ["structural_graph"], rebase: true },
  { file: "scripts/learn/assign-layers.ts", channels: ["semantic_graph"], rebase: true },
  { file: "scripts/learn/build-tour.ts", channels: ["semantic_graph"], rebase: true },
  { file: "scripts/learn/derive-domain.ts", channels: ["semantic_graph"], rebase: true },
  // Whole-graph replacements: a moved destination is refused, never rebased over.
  { file: "scripts/learn/validate-graph.ts", channels: ["semantic_graph"], rebase: false },
  { file: "scripts/learn/knowledge-orchestrator.ts", channels: ["semantic_graph", "recall"], rebase: false },
  { file: "scripts/learn/write-knowledge-links.ts", channels: ["recall"], rebase: false }
]);
var NON_LAYER_WRITERS = deepFreeze([
  { file: "scripts/learn/lib/publish.ts", writes: "explicit --in/--out stage targets (not published)" },
  { file: "scripts/learn/lib/paths.ts", writes: "writeJson helper; no artifact path of its own" },
  { file: "src/domains/knowledge/publish/publication.ts", writes: "the generation store and legacy exports" },
  { file: "scripts/learn/analyze-structural.ts", writes: "understand-partial-graph.json (validate-graph input)" },
  { file: "scripts/learn/diff-learn.ts", writes: "runs/<id>/diff-learn.json" },
  { file: "scripts/learn/k-stage-staleness.ts", writes: "the K-stage fingerprint store" },
  { file: "src/domains/knowledge/context/working-set.ts", writes: "the working-set card" },
  { file: "src/domains/config/capability/profile-emit.ts", writes: "capability profile receipts (reads the graph)" },
  { file: "scripts/dashboard-launch.ts", writes: "dashboard launch state" },
  { file: "scripts/lint/layout-laws.ts", writes: "lint reports (names the artifacts in a scope rule)" }
]);

// scripts/learn/write-knowledge-links.ts
function canonicalizeNode(node) {
  const n = node;
  const result2 = {
    id: n.id,
    type: n.type,
    name: n.name,
    confidence: n.confidence,
    source_refs: [...n.source_refs ?? []].sort()
  };
  if (n.category !== void 0) result2["category"] = n.category;
  if (n.importance_score !== void 0) result2["importance_score"] = n.importance_score;
  if (n.importance !== void 0) result2["importance"] = n.importance;
  if (n.topic_path !== void 0) result2["topic_path"] = n.topic_path;
  if (n.labels !== void 0) result2["labels"] = n.labels;
  return result2;
}
function canonicalizeEdge(edge) {
  const e = edge;
  const result2 = {
    direction: e.direction,
    source: e.source,
    target: e.target,
    type: e.type,
    weight: e.weight
  };
  if (e.description !== void 0) result2["description"] = e.description;
  return result2;
}
function sortNodesByRecall(nodes) {
  return [...nodes].sort((a, b) => {
    const impA = importanceMultiplier(a);
    const impB = importanceMultiplier(b);
    if (impB !== impA) return impB - impA;
    const confA = confidenceBonus(a);
    const confB = confidenceBonus(b);
    if (confB !== confA) return confB - confA;
    return a.id.localeCompare(b.id);
  });
}
function buildKnowledgeRecall(graph) {
  const seenEdgeKeys = /* @__PURE__ */ new Set();
  const dedupedEdges = [];
  for (const edge of graph.edges) {
    const key = `${edge.source}\u2192${edge.target}:${edge.type}`;
    if (!seenEdgeKeys.has(key)) {
      seenEdgeKeys.add(key);
      dedupedEdges.push(edge);
    }
  }
  const sortedNodes = sortNodesByRecall(graph.nodes);
  const sortedEdges = [...dedupedEdges].sort(
    (a, b) => a.source.localeCompare(b.source) || a.target.localeCompare(b.target) || a.type.localeCompare(b.type)
  );
  const canonNodes = sortedNodes.map(canonicalizeNode);
  const canonEdges = sortedEdges.map(canonicalizeEdge);
  const linksDoc = {
    schema_version: KNOWLEDGE_RECALL_SCHEMA_VERSION,
    nodes: canonNodes,
    edges: canonEdges
  };
  return { bytes: JSON.stringify(linksDoc, null, 2) + "\n", edgeCount: dedupedEdges.length };
}
function writeRecallProvenance(repoRoot, info) {
  const indexesDir = knowledgeIndexesDir(repoRoot);
  fs34.mkdirSync(indexesDir, { recursive: true });
  const provenanceDoc = {
    schema_version: KNOWLEDGE_LINKS_PROVENANCE_SCHEMA_VERSION,
    run_id: info.runId ?? null,
    generated_at: info.generatedAt ?? null,
    node_count: info.nodeCount,
    edge_count: info.edgeCount
  };
  const provenancePath = path43.join(indexesDir, "knowledge-recall-provenance.json");
  fs34.writeFileSync(provenancePath, JSON.stringify(provenanceDoc, null, 2) + "\n", "utf8");
  return provenancePath;
}

// scripts/learn/knowledge-orchestrator.ts
init_state();
init_state();
var KnowledgePublicationRefused = class extends Error {
  constructor(reason, detail) {
    super(`[knowledge] publication refused (${reason}): ${detail}`);
    this.reason = reason;
  }
  reason;
};
var FALLBACK_ROOT_TOPIC_SEED = "project-knowledge";
var LEGACY_PLACEHOLDER_PROJECT = { name: "guild", description: "Guild plugin self-build" };
var KNOWLEDGE_TIER_NODE_TYPES = /* @__PURE__ */ new Set(["topic", "concept", "claim", "entity", "wiki_page", "diagram"]);
var KNOWLEDGE_TIER_EDGE_TYPES = /* @__PURE__ */ new Set([
  "subtopic_of",
  "relates_to",
  "evidenced_by",
  "belongs_to_domain",
  "mentions",
  "defines"
]);
function carriedForwardSubset(g) {
  const marked = (x) => {
    const r = x;
    return r.extractor === STRUCTURAL_EXTRACTOR || r.structural === true;
  };
  const record = readKnowledgeTier(g.knowledge_tier);
  const flowDomains = new Set(g.edges.filter((e) => e.type === "contains_flow").map((e) => e.source));
  const emitted = (n) => record ? record.nodeIds.has(n.id) : KNOWLEDGE_TIER_NODE_TYPES.has(n.type) || n.type === "domain" && !flowDomains.has(n.id);
  const dropped = /* @__PURE__ */ new Set();
  const nodes = g.nodes.filter((n) => {
    if (emitted(n) && !marked(n)) {
      dropped.add(n.id);
      return false;
    }
    return true;
  });
  const edges = g.edges.filter((e) => {
    if (marked(e)) return true;
    if (dropped.has(e.source) || dropped.has(e.target)) return false;
    return record ? !record.edgeKeys.has(edgeKey(e)) : !KNOWLEDGE_TIER_EDGE_TYPES.has(e.type);
  });
  return { nodes, edges };
}
var edgeKey = (e) => JSON.stringify([e.source, e.target, normalizeEdgeTypeV2(e.type)]);
function readKnowledgeTier(x) {
  if (!isKnowledgeTierRecord(x)) return null;
  return {
    nodeIds: new Set(x.node_ids),
    edgeKeys: new Set(x.edges.map(([source, target, type]) => edgeKey({ source, target, type })))
  };
}
var KNOWLEDGE_TIER2 = /* @__PURE__ */ Symbol("knowledge-tier");
function fromKnowledgeTier(x) {
  return { ...x, [KNOWLEDGE_TIER2]: true };
}
var isFromKnowledgeTier = (x) => x[KNOWLEDGE_TIER2] === true;
function knowledgeTierRecord(validated, input) {
  const inEdges = new Set((input?.edges ?? []).map(edgeKey));
  const node_ids = [...new Set(validated.nodes.filter(isFromKnowledgeTier).map((n) => n.id))].sort();
  const keys = [
    ...new Set(validated.edges.filter(isFromKnowledgeTier).map(edgeKey).filter((k) => !inEdges.has(k)))
  ].sort();
  return { node_ids, edges: keys.map((k) => JSON.parse(k)) };
}
var UNKNOWN_GRAPH_PROJECT = { name: "unknown", description: "" };
function resolveGraphProject(prior) {
  const p = prior;
  if (p && typeof p.name === "string" && p.name.trim().length > 0 && typeof p.description === "string" && !(p.name === LEGACY_PLACEHOLDER_PROJECT.name && p.description === LEGACY_PLACEHOLDER_PROJECT.description)) {
    return { name: p.name, description: p.description };
  }
  return { ...UNKNOWN_GRAPH_PROJECT };
}
var FALLBACK_ROOT_TOPIC_NAME = "Project Knowledge";
function deriveFallbackRootTopicName(repoRoot) {
  const base = path44.basename((repoRoot ?? "").replace(/[/\\]+$/, "")).trim();
  if (!base || base === "." || base === "..") return FALLBACK_ROOT_TOPIC_NAME;
  const titled = base.split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  return titled ? `${titled} Knowledge` : FALLBACK_ROOT_TOPIC_NAME;
}
function maybeSynthesizeFallbackRootTopic(nodes, repoRoot) {
  const wikiPages = nodes.filter((n) => n.type === "wiki_page");
  if (wikiPages.length === 0) return null;
  if (nodes.some((n) => n.type === "topic")) return null;
  const sortedWikis = [...wikiPages].sort((a, b) => a.id.localeCompare(b.id));
  const firstRelpath = sortedWikis[0].id.slice("wiki_page:".length);
  const topicId = makeTopicId([FALLBACK_ROOT_TOPIC_SEED]);
  const topicNode = {
    id: topicId,
    type: "topic",
    name: deriveFallbackRootTopicName(repoRoot),
    category: "concept",
    source_refs: [firstRelpath],
    confidence: "high",
    importance: "high",
    importance_score: 1,
    topic_path: [FALLBACK_ROOT_TOPIC_SEED]
  };
  const edges = sortedWikis.map((w) => ({
    direction: "out",
    source: topicId,
    target: w.id,
    type: "evidenced_by",
    weight: 1
  }));
  return { topicNode, edges };
}
function findOrphanWikiPages(graph) {
  const wikiIds = graph.nodes.filter((n) => n.type === "wiki_page").map((n) => n.id);
  if (wikiIds.length === 0) return [];
  const topicIds = new Set(
    graph.nodes.filter((n) => n.type === "topic").map((n) => n.id)
  );
  const covered = /* @__PURE__ */ new Set();
  for (const e of graph.edges) {
    if (e.type === "evidenced_by" && topicIds.has(e.source) && typeof e.target === "string" && e.target.startsWith("wiki_page:")) {
      covered.add(e.target);
    }
  }
  return wikiIds.filter((id2) => !covered.has(id2)).sort();
}
function safeReadJson(filePath) {
  try {
    if (!fs35.existsSync(filePath)) return null;
    return JSON.parse(fs35.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}
function buildFileBackedSeams(judgmentDir) {
  const proposeConcepts = async (candidates2) => {
    const judgments = safeReadJson(
      path44.join(judgmentDir, "k1-judgments.json")
    );
    if (!judgments?.concepts) return [];
    const results = [];
    for (const c of candidates2) {
      const anchor = c.anchor ?? "";
      const judgment = judgments.concepts[anchor];
      if (!judgment) continue;
      results.push({
        anchor,
        name: judgment.name,
        confidence: judgment.confidence
      });
    }
    return results;
  };
  const proposeClaimsAndEntities = async (sections, headings) => {
    const judgments = safeReadJson(
      path44.join(judgmentDir, "k1-judgments.json")
    );
    const claims = [];
    const entities = [];
    if (!judgments) return { claims, entities };
    if (judgments.claims) {
      for (const s of sections) {
        const j = judgments.claims[s.anchor];
        if (j?.accepted) {
          claims.push({
            anchor: s.anchor,
            text: s.text,
            confidence: "medium"
          });
        }
      }
    }
    if (judgments.entities) {
      for (const h of headings) {
        const j = judgments.entities[h.anchor] ?? judgments.entities[h.text];
        if (j?.accepted) {
          entities.push({
            name: h.text,
            anchor: h.anchor,
            confidence: "medium"
          });
        }
      }
    }
    return { claims, entities };
  };
  const classifyPage = async (pages) => {
    const judgments = safeReadJson(
      path44.join(judgmentDir, "k2-judgments.json")
    );
    const result2 = /* @__PURE__ */ new Map();
    for (const page of pages) {
      const judgment = judgments?.pages?.[page.id];
      if (!judgment) continue;
      result2.set(page.id, {
        category: judgment.category,
        importance: judgment.importance,
        labels: judgment.labels ?? []
      });
    }
    return result2;
  };
  const proposeTaxonomy = async (topicInputs, _context) => {
    const judgments = safeReadJson(
      path44.join(judgmentDir, "k4-judgments.json")
    );
    if (!judgments?.topics) {
      return { topicProposals: [], domainProposals: [] };
    }
    const topicProposals = [];
    for (const input of topicInputs) {
      const judgment = judgments.topics[input.topicId];
      if (!judgment) continue;
      topicProposals.push({
        topicId: input.topicId,
        name: judgment.name,
        parentTopicId: judgment.parent ?? null,
        importanceScore: judgment.importance_score,
        sourceRef: judgment.sourceRef ?? ""
      });
    }
    const k4Candidates = safeReadJson(
      path44.join(judgmentDir, "k4-candidates.json")
    );
    const validDomainKeys = new Set(
      (k4Candidates?.domain_candidates ?? []).map((c) => c.candidate_key)
    );
    const domainProposals = [];
    for (const [key, d] of Object.entries(judgments.domains ?? {})) {
      if (!validDomainKeys.has(key)) continue;
      domainProposals.push({
        name: d.name,
        topicIds: d.topicIds,
        sourceRef: d.sourceRef
      });
    }
    return { topicProposals, domainProposals };
  };
  const confirmCrossLinks = async (_nodes, candidates2, context) => {
    const judgments = safeReadJson(
      path44.join(judgmentDir, "k5-judgments.json")
    );
    if (!judgments?.edges) return [];
    const relMinConf = context?.relMinConf ?? 0.5;
    const edges = [];
    for (const c of candidates2) {
      const key = `${c.source}\u2192${c.target}:${c.type}`;
      const judgment = judgments.edges[key];
      if (!judgment) continue;
      if (judgment.weight < relMinConf) continue;
      edges.push({
        direction: "out",
        source: c.source,
        target: c.target,
        type: c.type,
        weight: judgment.weight
      });
    }
    return edges;
  };
  return {
    proposeConcepts,
    proposeClaimsAndEntities,
    classifyPage,
    proposeTaxonomy,
    confirmCrossLinks
  };
}
function collectWikiPageCandidates(wikiAbsDir, repoRoot) {
  const results = [];
  const rawRelBase = path44.relative(repoRoot, wikiAbsDir).split(path44.sep).join("/");
  const toRepoRel = (fileRel) => rawRelBase ? `${rawRelBase}/${fileRel}` : fileRel;
  for (const fileRel of collectWikiPageRelpaths(wikiAbsDir)) {
    const abs = path44.join(wikiAbsDir, fileRel);
    let content;
    try {
      content = fs35.readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    const h1Match = content.match(/^#\s+(.+)$/m);
    const name = h1Match ? h1Match[1].trim() : path44.basename(fileRel, ".md");
    const headings = [];
    const headingRe = /^#{1,6}\s+(.+)$/gm;
    let m;
    while ((m = headingRe.exec(content)) !== null) headings.push(m[1].trim());
    const wikilinks = [];
    const wlRe = /\[\[([^\]]+)\]\]/g;
    while ((m = wlRe.exec(content)) !== null) {
      wikilinks.push(m[1].split("|")[0].trim());
    }
    const repoRel = toRepoRel(fileRel);
    const id2 = makeWikiPageId(repoRel);
    results.push({ candidate_key: id2, id: id2, relpath: repoRel, name, headings, wikilinks });
  }
  return results;
}
function emitRound1Candidates(repoRoot, filePaths, candidateDir) {
  fs35.mkdirSync(candidateDir, { recursive: true });
  const { codeRelPaths, docRelPaths, svgRelPaths = [] } = filePaths;
  const rawDocComments = extractDocCommentCandidates(repoRoot, codeRelPaths);
  const docCommentCandidates = rawDocComments.map((c) => ({
    candidate_key: c.anchor,
    // anchor IS the stable key for K1 concepts
    anchor: c.anchor,
    rawText: c.rawText,
    relPath: c.relPath
  }));
  const rawHeadings = extractHeadingCandidates(repoRoot, docRelPaths);
  const headingCandidates = rawHeadings.map((c) => ({
    candidate_key: c.anchor,
    anchor: c.anchor,
    text: c.text,
    level: c.level,
    relPath: c.relPath
  }));
  const rawClaims = extractClaimSections(repoRoot, docRelPaths);
  const claimSections = rawClaims.map((c) => ({
    candidate_key: c.anchor,
    anchor: c.anchor,
    text: c.text,
    relPath: c.relPath
  }));
  const k1Doc = {
    schema_version: "guild.knowledge.candidates.v1",
    stage: "k1",
    doc_comment_candidates: docCommentCandidates,
    heading_candidates: headingCandidates,
    claim_sections: claimSections
  };
  fs35.writeFileSync(
    path44.join(candidateDir, "k1-candidates.json"),
    JSON.stringify(k1Doc, null, 2) + "\n",
    "utf8"
  );
  const wikiAbsDirs = [
    filePaths.wikiDir ?? path44.join(durableGuildDir(repoRoot), "wiki"),
    path44.join(repoRoot, "docs", "knowledge")
  ];
  const k2Pages = [];
  for (const dir of wikiAbsDirs) {
    if (fs35.existsSync(dir)) {
      k2Pages.push(...collectWikiPageCandidates(dir, repoRoot));
    }
  }
  const k2Doc = {
    schema_version: "guild.knowledge.candidates.v1",
    stage: "k2",
    pages: k2Pages
  };
  fs35.writeFileSync(
    path44.join(candidateDir, "k2-candidates.json"),
    JSON.stringify(k2Doc, null, 2) + "\n",
    "utf8"
  );
  const k3AllPaths = [...docRelPaths, ...svgRelPaths];
  const k3Result = analyzeDiagrams(repoRoot, k3AllPaths);
  const k3Doc = {
    schema_version: "guild.knowledge.candidates.v1",
    stage: "k3",
    nodes: k3Result.nodes
  };
  fs35.writeFileSync(
    path44.join(candidateDir, "k3-nodes.json"),
    JSON.stringify(k3Doc, null, 2) + "\n",
    "utf8"
  );
  const functionIds = extractFunctionIds(repoRoot, codeRelPaths);
  const docSections = extractClaimSections(repoRoot, docRelPaths);
  const mermaidEntries = extractMermaidEntries(repoRoot, docRelPaths);
  const clusters = buildContentClusters(codeRelPaths, functionIds, docSections, mermaidEntries);
  const topicInputs = collectTopicInputs(clusters);
  const k4Doc = {
    schema_version: "guild.knowledge.candidates.v1",
    stage: "k4",
    topic_inputs: topicInputs.map((t) => ({
      candidate_key: t.topicId,
      // topicId IS the makeTopicId-derived stable key
      topicId: t.topicId,
      memberIds: t.memberIds
    })),
    // SC-9: domain_candidates gives the model a bounded vocabulary of domain keys.
    // In finalize, only k4-judgments.domains entries whose key appears here are
    // accepted — the model cannot inject a domain that was never proposed here.
    domain_candidates: topicInputs.map((t) => ({
      candidate_key: `domain:${t.topicId}`,
      primary_topicId: t.topicId
    }))
  };
  fs35.writeFileSync(
    path44.join(candidateDir, "k4-candidates.json"),
    JSON.stringify(k4Doc, null, 2) + "\n",
    "utf8"
  );
}
async function emitRound2Candidates(repoRoot, filePaths, candidateDir, judgmentDir) {
  fs35.mkdirSync(candidateDir, { recursive: true });
  const seams = buildFileBackedSeams(judgmentDir);
  const { nodes } = await runKnowledgeStagesK1ToK4(repoRoot, filePaths, seams);
  const { proposeCandidates: proposeCandidates2 } = await Promise.resolve().then(() => (init_cross_link(), cross_link_exports));
  const candidates2 = proposeCandidates2(
    repoRoot,
    nodes,
    []
    // no existing edges to dedup against
  );
  const k5Doc = {
    schema_version: "guild.knowledge.candidates.v1",
    stage: "k5",
    cross_link_candidates: candidates2.map((c) => ({
      candidate_key: `${c.source}\u2192${c.target}:${c.type}`,
      source: c.source,
      target: c.target,
      type: c.type,
      reason: c.reason
    }))
  };
  fs35.writeFileSync(
    path44.join(candidateDir, "k5-candidates.json"),
    JSON.stringify(k5Doc, null, 2) + "\n",
    "utf8"
  );
}
function computeClustersDeterministic(repoRoot, codeRelPaths, docRelPaths) {
  const functionIds = extractFunctionIds(repoRoot, codeRelPaths);
  const docSections = extractClaimSections(repoRoot, docRelPaths);
  const mermaidEntries = extractMermaidEntries(repoRoot, docRelPaths);
  return buildContentClusters(codeRelPaths, functionIds, docSections, mermaidEntries);
}
async function runKnowledgeStagesK1ToK4(repoRoot, filePaths, seams) {
  const { codeRelPaths, docRelPaths, svgRelPaths = [], wikiDir } = filePaths;
  const allNodes = [];
  const allEdges = [];
  const clusters = computeClustersDeterministic(repoRoot, codeRelPaths, docRelPaths);
  const k1Opts = {};
  if (seams.proposeConcepts) k1Opts.proposeConcepts = seams.proposeConcepts;
  if (seams.proposeClaimsAndEntities)
    k1Opts.proposeClaimsAndEntities = seams.proposeClaimsAndEntities;
  if (!k1Opts.proposeConcepts && !k1Opts.proposeClaimsAndEntities) {
    k1Opts.proposeConcepts = async () => [];
  }
  const k1Result = await analyzeContent(repoRoot, codeRelPaths, docRelPaths, k1Opts);
  allNodes.push(...k1Result.nodes);
  allEdges.push(...k1Result.edges);
  const k3Paths = [...docRelPaths, ...svgRelPaths];
  const k3Result = analyzeDiagrams(repoRoot, k3Paths);
  allNodes.push(...k3Result.nodes);
  const k2Roots = [
    wikiDir ?? path44.join(durableGuildDir(repoRoot), "wiki"),
    path44.join(repoRoot, "docs", "knowledge")
  ];
  const k2Opts = { repoRoot };
  if (seams.classifyPage) k2Opts.classifier = seams.classifyPage;
  const k2Suppressed = [];
  for (const k2Dir of k2Roots) {
    if (fs35.existsSync(k2Dir)) {
      const k2Result = await indexWiki(k2Dir, k2Opts);
      allNodes.push(...k2Result.nodes);
      allEdges.push(...k2Result.edges);
      k2Suppressed.push(...k2Result.suppressed);
    }
  }
  const k4Result = await buildTaxonomy(repoRoot, clusters, {
    proposeTaxonomy: seams.proposeTaxonomy
  });
  allNodes.push(...k4Result.nodes);
  allEdges.push(...k4Result.edges);
  return { nodes: allNodes, edges: allEdges, clusters, k2Suppressed };
}
async function runKnowledgeStages(repoRoot, filePaths, seams, opts = {}) {
  if (opts.base && !opts.basis) throw new Error("runKnowledgeStages: opts.base needs opts.basis taken before it was read");
  const basis = opts.basis ?? computeLearnSourceBasis(repoRoot);
  const startBase = opts.base ?? readLearnBase({ indexesDir: knowledgeIndexesDir(repoRoot), repoRoot, sourceRoot: repoRoot });
  const partial = await runKnowledgeStagesK1ToK4(repoRoot, filePaths, seams);
  const allNodes = [...opts.structuralGraph?.nodes ?? [], ...partial.nodes.map(fromKnowledgeTier)];
  const allEdges = [...opts.structuralGraph?.edges ?? [], ...partial.edges.map(fromKnowledgeTier)];
  const suppressedEntries = [...partial.k2Suppressed];
  const k5Result = await buildCrossLinks(
    repoRoot,
    { nodes: allNodes, edges: allEdges },
    { confirmCrossLinks: seams.confirmCrossLinks }
  );
  allEdges.push(...k5Result.edges.map(fromKnowledgeTier));
  const fallback = maybeSynthesizeFallbackRootTopic(allNodes, repoRoot);
  if (fallback) {
    allNodes.push(fromKnowledgeTier(fallback.topicNode));
    allEdges.push(...fallback.edges.map(fromKnowledgeTier));
  }
  const graphRaw = {
    version: "guild.knowledge_graph.v2",
    kind: "knowledge",
    generated_from_commit: opts.generatedFromCommit ?? "unknown",
    project: opts.project ?? UNKNOWN_GRAPH_PROJECT,
    nodes: allNodes,
    edges: allEdges,
    layers: opts.structuralGraph?.layers ?? [],
    tour: opts.structuralGraph?.tour ?? []
  };
  const validation = validateGraphV2(graphRaw, {
    repoRoot,
    config: opts.config
  });
  if (!validation.data) {
    throw new Error(
      `validateGraphV2 returned a fatal result \u2014 refusing to write unvalidated graph. Fatal: ${validation.fatal ?? "unknown"}. Issues: ${JSON.stringify(validation.issues ?? [])}`
    );
  }
  const validated = validation.data;
  const validatorDropIssues = (validation.issues ?? []).filter(
    (issue) => issue.level === "dropped"
  );
  for (const issue of validatorDropIssues) {
    const idMatch = /^node "([^"]+)"/.exec(issue.message ?? "");
    const id2 = idMatch ? idMatch[1] : "(unknown)";
    const sourceRef = id2.startsWith("wiki_page:") ? id2.slice("wiki_page:".length) : id2;
    suppressedEntries.push({
      id: id2,
      source_ref: sourceRef,
      reason: issue.message ?? `validator dropped: category=${issue.category ?? "unknown"}`,
      stage: "validator-dropped"
    });
  }
  const isStructuralItem = (x) => {
    const r = x;
    return r.extractor === STRUCTURAL_EXTRACTOR || r.structural === true;
  };
  const canonNodes = validated.nodes.map(
    (n) => isStructuralItem(n) ? n : canonicalizeNode(n)
  );
  const canonEdges = validated.edges.map(
    (e) => isStructuralItem(e) ? e : canonicalizeEdge(e)
  );
  const graph = {
    ...validated,
    nodes: canonNodes,
    edges: canonEdges,
    knowledge_tier: knowledgeTierRecord(validated, opts.structuralGraph)
  };
  const sc3OrphanWikiPageIds = findOrphanWikiPages(graph);
  if (sc3OrphanWikiPageIds.length > 0) {
    throw new Error(
      `[knowledge] SC-3 VIOLATION: ${sc3OrphanWikiPageIds.length} wiki_page node(s) have no topic-membership edge after finalize \u2014 the fallback root topic and cross-link Rule 6 both failed to cover: ${sc3OrphanWikiPageIds.join(", ")}. Refusing to write an SC-3-violating graph.`
    );
  }
  const indexesDir = knowledgeIndexesDir(repoRoot);
  fs35.mkdirSync(indexesDir, { recursive: true });
  const suppressedDoc = {
    schema: "guild.knowledge_suppressed.v1",
    generated_at: opts.generatedAt ?? (/* @__PURE__ */ new Date()).toISOString(),
    suppressed: suppressedEntries
  };
  const suppressedPath = path44.join(indexesDir, "knowledge-suppressed.json");
  fs35.writeFileSync(suppressedPath, JSON.stringify(suppressedDoc, null, 2) + "\n", "utf8");
  const recall2 = buildKnowledgeRecall({ nodes: graph.nodes, edges: graph.edges });
  const target = { indexesDir, repoRoot, sourceRoot: repoRoot };
  const published = publishLearnArtifacts(target, {
    channels: ["semantic_graph", "recall"],
    // The semantic inputs (.guild/wiki pages, diagrams) are outside the learn
    // source basis, so these layers cannot be proven current for it.
    provenance: { semantic_graph: "ingested", recall: "ingested" },
    provenanceReason: {
      semantic_graph: "semantic inputs (.guild/wiki, diagrams) are not bound into the source basis",
      recall: "derived from a semantic layer whose inputs are not bound into the source basis"
    },
    base: startBase,
    basis,
    build: () => ({ [GRAPH_ARTIFACT]: graph, [RECALL_ARTIFACT]: recall2.bytes }),
    rebase: false
  });
  if (published.status !== "published") throw new KnowledgePublicationRefused(published.reason, published.detail);
  const graphPath = path44.join(indexesDir, GRAPH_ARTIFACT);
  const provenancePath = writeRecallProvenance(repoRoot, {
    runId: opts.runId,
    generatedAt: opts.generatedAt,
    nodeCount: graph.nodes.length,
    edgeCount: recall2.edgeCount
  });
  const linksResult = { linksPath: path44.join(indexesDir, RECALL_ARTIFACT), provenancePath };
  return {
    graph,
    graphPath,
    linksPath: linksResult.linksPath,
    provenancePath: linksResult.provenancePath,
    suppressedPath,
    nodeCount: graph.nodes.length,
    edgeCount: graph.edges.length,
    sc3OrphanWikiPageIds
  };
}
if (require.main === module) {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  void (async () => {
    const args = process.argv.slice(2);
    const arg = (flag) => {
      const idx = args.findIndex(
        (a2) => a2 === flag || a2.startsWith(flag + "=")
      );
      if (idx === -1) return void 0;
      const a = args[idx];
      return a.includes("=") ? a.split("=").slice(1).join("=") : args[idx + 1];
    };
    const phase = arg("--phase");
    const cwd = arg("--cwd");
    const runId = arg("--run-id");
    const generatedAt = arg("--generated-at");
    if (!cwd) {
      process.stderr.write("Error: --cwd <repoRoot> is required\n");
      process.exit(1);
    }
    if (!phase || !["round1", "round2", "finalize"].includes(phase)) {
      process.stderr.write(
        "Error: --phase=round1|round2|finalize is required\n"
      );
      process.exit(1);
    }
    const repoRoot = path44.resolve(cwd);
    const runDir2 = runId ? path44.join(durableGuildDir(repoRoot), "runs", runId, "knowledge") : path44.join(durableGuildDir(repoRoot), "runs", "_current", "knowledge");
    const candidateDir = runDir2;
    const judgmentDir = runDir2;
    const filePaths = discoverFilePaths(repoRoot);
    if (phase === "round1") {
      emitRound1Candidates(repoRoot, filePaths, candidateDir);
      process.stdout.write(
        JSON.stringify({ phase: "round1", candidateDir, done: true }, null, 2) + "\n"
      );
    } else if (phase === "round2") {
      await emitRound2Candidates(repoRoot, filePaths, candidateDir, judgmentDir);
      process.stdout.write(
        JSON.stringify({ phase: "round2", candidateDir, done: true }, null, 2) + "\n"
      );
    } else if (phase === "finalize") {
      const seams = buildFileBackedSeams(judgmentDir);
      const target = { indexesDir: knowledgeIndexesDir(repoRoot), repoRoot, sourceRoot: repoRoot };
      let result2 = null;
      for (let attempt = 0; attempt < 3 && !result2; attempt++) {
        const basis = computeLearnSourceBasis(repoRoot);
        const base = readLearnBase(target);
        let structuralGraph;
        const prior = base.graph;
        if (prior && Array.isArray(prior.nodes) && Array.isArray(prior.edges) && Array.isArray(prior.layers) && Array.isArray(prior.tour)) {
          if (prior.version === "guild.knowledge_graph.v1") {
            structuralGraph = { nodes: prior.nodes, edges: prior.edges, layers: prior.layers, tour: prior.tour };
          } else if (prior.version === "guild.knowledge_graph.v2") {
            const sub = carriedForwardSubset({ nodes: prior.nodes, edges: prior.edges, knowledge_tier: prior.knowledge_tier });
            structuralGraph = { nodes: sub.nodes, edges: sub.edges, layers: prior.layers, tour: prior.tour };
          }
        }
        try {
          result2 = await runKnowledgeStages(repoRoot, filePaths, seams, {
            runId,
            generatedAt,
            generatedFromCommit: headSha(repoRoot),
            // #317: keep the project identity the structural stages (or a prior
            // finalize) recorded; never stamp Guild's own name on a consumer repo.
            project: resolveGraphProject(prior?.project),
            structuralGraph,
            base,
            basis
          });
        } catch (err) {
          if (!(err instanceof KnowledgePublicationRefused) || err.reason !== "destination_moved" || attempt === 2) throw err;
        }
      }
      if (!result2) throw new Error("[knowledge] finalize did not publish");
      process.stdout.write(
        JSON.stringify(
          {
            phase: "finalize",
            graphPath: result2.graphPath,
            linksPath: result2.linksPath,
            provenancePath: result2.provenancePath,
            nodeCount: result2.nodeCount,
            edgeCount: result2.edgeCount,
            done: true
          },
          null,
          2
        ) + "\n"
      );
    }
  })();
}
function discoverFilePaths(repoRoot) {
  const codeRelPaths = [];
  const docRelPaths = [];
  const svgRelPaths = [];
  const filter = createIgnoreFilter(repoRoot);
  const subGuilds = registeredSubGuildPaths(repoRoot);
  const walk = (dir, relBase) => {
    let entries;
    try {
      entries = fs35.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const rel3 = relBase ? `${relBase}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (subGuilds.has(rel3)) continue;
        if (filter.isIgnored(rel3) || filter.isIgnored(rel3 + "/")) continue;
        walk(path44.join(dir, e.name), rel3);
        continue;
      }
      if (!e.isFile()) continue;
      const lower = e.name.toLowerCase();
      if (lower.endsWith(".svg")) {
        svgRelPaths.push(rel3);
        continue;
      }
      if (filter.isIgnored(rel3)) continue;
      if (lower.endsWith(".md")) {
        docRelPaths.push(rel3);
      } else if (isCodeLanguage(detectLanguage(e.name)) && !/\.test\.|\.spec\./.test(e.name)) {
        codeRelPaths.push(rel3);
      }
    }
  };
  walk(repoRoot, "");
  codeRelPaths.sort();
  docRelPaths.sort();
  svgRelPaths.sort();
  return {
    codeRelPaths,
    docRelPaths,
    svgRelPaths,
    wikiDir: path44.join(durableGuildDir(repoRoot), "wiki")
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  FALLBACK_ROOT_TOPIC_NAME,
  FALLBACK_ROOT_TOPIC_SEED,
  KnowledgePublicationRefused,
  UNKNOWN_GRAPH_PROJECT,
  buildFileBackedSeams,
  carriedForwardSubset,
  deriveFallbackRootTopicName,
  discoverFilePaths,
  emitRound1Candidates,
  emitRound2Candidates,
  findOrphanWikiPages,
  fromKnowledgeTier,
  knowledgeTierRecord,
  maybeSynthesizeFallbackRootTopic,
  resolveGraphProject,
  runKnowledgeStages
});
