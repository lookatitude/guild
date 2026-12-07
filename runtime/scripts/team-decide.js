#!/usr/bin/env node
if (require.main === module) { const a = process.argv.slice(2), e = a.indexOf("--"); if ((e < 0 ? a : a.slice(0, e)).some((x) => x === "--help" || x === "-h")) { require("fs").writeSync(1, "usage: node runtime/scripts/team-decide.js <review|restructure|gate|persist|record> [flags]\n"); process.exit(0); } }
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
function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string" && item.length > 0);
}
function validateManifest(value, relPath3) {
  const errors = [];
  if (!isPlainObject(value)) {
    return { ok: false, errors: [`${relPath3}: manifest must be an object`] };
  }
  if (value.schema_version !== MODULE_MANIFEST_SCHEMA_VERSION) {
    errors.push(`${relPath3}: schema_version must be ${MODULE_MANIFEST_SCHEMA_VERSION}`);
  }
  if (typeof value.id !== "string" || value.id.trim() === "") {
    errors.push(`${relPath3}: id must be a non-empty string`);
  }
  if (typeof value.title !== "string" || value.title.trim() === "") {
    errors.push(`${relPath3}: title must be a non-empty string`);
  }
  if (!["capability", "substrate", "operator", "build"].includes(String(value.kind))) {
    errors.push(`${relPath3}: kind must be capability|substrate|operator|build`);
  }
  if (!["workflow-backed", "resource-only"].includes(String(value.implementation_mode))) {
    errors.push(`${relPath3}: implementation_mode must be workflow-backed|resource-only`);
  }
  if (typeof value.description !== "string" || value.description.trim() === "") {
    errors.push(`${relPath3}: description must be a non-empty string`);
  }
  if (value.depends_on !== void 0 && !isStringArray(value.depends_on)) {
    errors.push(`${relPath3}: depends_on must be a string array when present`);
  }
  if (value.lifecycle_slots !== void 0 && !isStringArray(value.lifecycle_slots)) {
    errors.push(`${relPath3}: lifecycle_slots must be a string array when present`);
  }
  if (!isPlainObject(value.owns)) {
    errors.push(`${relPath3}: owns must be an object`);
  } else {
    const allowed = new Set(Object.values(CATEGORY_KEYS).flatMap((keys) => [keys.ids, keys.prefixes]));
    for (const key of Object.keys(value.owns)) {
      if (!allowed.has(key)) {
        errors.push(`${relPath3}: owns.${key} is not a supported ownership selector`);
      } else if (!isStringArray(value.owns[key])) {
        errors.push(`${relPath3}: owns.${key} must be a string array`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
function moduleManifestFiles(root) {
  const trees = [path3.join(root, "src", "adapters")];
  const domainsDir = path3.join(root, "src", "domains");
  if (fs3.existsSync(domainsDir)) {
    for (const entry of fs3.readdirSync(domainsDir, { withFileTypes: true })) {
      if (entry.isDirectory()) trees.push(path3.join(domainsDir, entry.name));
    }
  }
  const files = [];
  for (const tree of trees) {
    const dir = path3.join(tree, "modules");
    if (!fs3.existsSync(dir)) continue;
    for (const name of fs3.readdirSync(dir)) {
      if (!name.endsWith(MODULE_MANIFEST_SUFFIX)) continue;
      files.push({ id: name.slice(0, -MODULE_MANIFEST_SUFFIX.length), path: path3.join(dir, name) });
    }
  }
  return files.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
function loadModuleManifests(root) {
  const manifests = [];
  for (const { id: id3, path: manifestPath } of moduleManifestFiles(root)) {
    const relPath3 = path3.relative(root, manifestPath).split(path3.sep).join("/");
    let parsed;
    try {
      parsed = JSON.parse(fs3.readFileSync(manifestPath, "utf8"));
    } catch (err) {
      throw new Error(`${relPath3}: cannot parse JSON: ${String(err)}`);
    }
    const validation = validateManifest(parsed, relPath3);
    if (!validation.ok) {
      throw new Error(validation.errors.join("\n"));
    }
    if (parsed.id !== id3) {
      throw new Error(`${relPath3}: id "${parsed.id}" does not match the file name "${id3}"`);
    }
    manifests.push(parsed);
  }
  return manifests;
}
function ownsId(manifest, category, id3) {
  const keys = CATEGORY_KEYS[category];
  const exact = manifest.owns[keys.ids] ?? [];
  const prefixes = manifest.owns[keys.prefixes] ?? [];
  return exact.includes(id3) || prefixes.some((prefix) => id3.startsWith(prefix));
}
function ownersFor(manifests, category, id3) {
  return manifests.filter((manifest) => ownsId(manifest, category, id3)).map((manifest) => manifest.id);
}
function entriesFor(inventory, category) {
  return inventory[category];
}
function validateModuleOwnership(inventory, manifests) {
  const errors = [];
  const missing = [];
  const duplicate = [];
  const ids = /* @__PURE__ */ new Set();
  for (const manifest of manifests) {
    if (ids.has(manifest.id)) errors.push(`duplicate module id ${JSON.stringify(manifest.id)}`);
    ids.add(manifest.id);
    for (const dep of manifest.depends_on ?? []) {
      if (!ids.has(dep) && !manifests.some((candidate) => candidate.id === dep)) {
        errors.push(`module ${manifest.id} depends on unknown module ${dep}`);
      }
    }
  }
  for (const category of OWNED_INVENTORY_CATEGORIES) {
    for (const entry of entriesFor(inventory, category)) {
      const owners = ownersFor(manifests, category, entry.id);
      const finding2 = {
        category,
        id: entry.id,
        source_path: entry.source_path,
        owners
      };
      if (owners.length === 0) missing.push(finding2);
      if (owners.length > 1) duplicate.push(finding2);
    }
  }
  return {
    ok: errors.length === 0 && missing.length === 0 && duplicate.length === 0,
    missing,
    duplicate,
    errors
  };
}
function walkTsFiles(dir) {
  if (!fs3.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs3.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path3.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walkTsFiles(fullPath));
    else if (entry.isFile() && entry.name.endsWith(".ts")) files.push(fullPath);
  }
  return files.sort();
}
function countWorkflowFiles(moduleDir) {
  return walkTsFiles(path3.join(moduleDir, "workflows")).length;
}
function validateModuleHealth(root, manifests, publicIndexFor = (moduleId) => `src/modules/${moduleId}/index.ts`) {
  const findings = [];
  const modules = [];
  const modulesDir = path3.join(root, "src", "modules");
  for (const manifest of manifests) {
    const moduleDir = path3.join(modulesDir, manifest.id);
    const relModuleDir = `src/modules/${manifest.id}`;
    const indexPath = path3.join(root, publicIndexFor(manifest.id));
    const workflows = countWorkflowFiles(moduleDir);
    const hasPublicIndex = fs3.existsSync(indexPath) && fs3.statSync(indexPath).isFile();
    if (manifest.implementation_mode === "workflow-backed" && !hasPublicIndex) {
      findings.push({
        module_id: manifest.id,
        reason: "workflow_module_missing_public_index",
        path: publicIndexFor(manifest.id)
      });
    }
    if (manifest.implementation_mode === "resource-only" && workflows > 0) {
      findings.push({
        module_id: manifest.id,
        reason: "resource_only_module_has_workflows",
        path: `${relModuleDir}/workflows`
      });
    }
    modules.push({
      module_id: manifest.id,
      kind: manifest.kind,
      implementation_mode: manifest.implementation_mode,
      resources: 0,
      workflows,
      has_public_index: hasPublicIndex
    });
  }
  return { ok: findings.length === 0, modules, findings };
}
function resolveTsImport(importer, specifier) {
  if (!specifier.startsWith(".")) return null;
  const base = path3.resolve(path3.dirname(importer), specifier);
  const candidates = [
    base,
    `${base}.ts`,
    path3.join(base, "index.ts")
  ];
  return candidates.find((candidate) => fs3.existsSync(candidate) && fs3.statSync(candidate).isFile()) ?? base;
}
function moduleIdForPath(modulesDir, filePath, moduleIds) {
  const rel3 = path3.relative(modulesDir, filePath);
  if (rel3.startsWith("..") || path3.isAbsolute(rel3)) return null;
  const [moduleId] = rel3.split(path3.sep);
  return moduleIds.has(moduleId) ? moduleId : null;
}
function dependencyTokens(source) {
  const tokens2 = [];
  let index = 0;
  let lineBreakBefore = false;
  const push = (kind, value) => {
    tokens2.push({ kind, value, lineBreakBefore });
    lineBreakBefore = false;
  };
  const regexMayStart = () => {
    const previous = tokens2[tokens2.length - 1];
    if (!previous) return true;
    if (previous.kind === "number" || previous.kind === "string") return false;
    if (previous.kind === "word") {
      return ["case", "delete", "else", "in", "instanceof", "new", "return", "throw", "typeof", "void", "yield"].includes(
        previous.value
      );
    }
    return ![")", "]", "}"].includes(previous.value);
  };
  const scanCode = (stopAtInterpolationEnd) => {
    let braceDepth = 0;
    while (index < source.length) {
      const char = source[index];
      const next = source[index + 1];
      if (/\s/.test(char)) {
        if (char === "\n" || char === "\r") lineBreakBefore = true;
        index += 1;
        continue;
      }
      if (char === "/" && next === "/") {
        index += 2;
        while (index < source.length && source[index] !== "\n") index += 1;
        continue;
      }
      if (char === "/" && next === "*") {
        index += 2;
        while (index < source.length && !(source[index] === "*" && source[index + 1] === "/")) {
          index += 1;
        }
        index = Math.min(source.length, index + 2);
        continue;
      }
      if (char === "/" && regexMayStart()) {
        index += 1;
        let inCharacterClass = false;
        while (index < source.length) {
          if (source[index] === "\\") {
            index += 2;
          } else if (source[index] === "[") {
            inCharacterClass = true;
            index += 1;
          } else if (source[index] === "]") {
            inCharacterClass = false;
            index += 1;
          } else if (source[index] === "/" && !inCharacterClass) {
            index += 1;
            while (index < source.length && /[A-Za-z]/.test(source[index])) index += 1;
            break;
          } else {
            index += 1;
          }
        }
        continue;
      }
      if (char === "`") {
        index += 1;
        while (index < source.length) {
          if (source[index] === "\\") {
            index += 2;
          } else if (source[index] === "$" && source[index + 1] === "{") {
            index += 2;
            scanCode(true);
          } else if (source[index] === "`") {
            index += 1;
            break;
          } else {
            index += 1;
          }
        }
        continue;
      }
      if (stopAtInterpolationEnd && char === "}" && braceDepth === 0) {
        index += 1;
        return;
      }
      if (char === '"' || char === "'") {
        const quote = char;
        let value = "";
        index += 1;
        while (index < source.length) {
          if (source[index] === "\\") {
            value += source[index];
            if (index + 1 < source.length) value += source[index + 1];
            index += 2;
          } else if (source[index] === quote) {
            index += 1;
            break;
          } else {
            value += source[index];
            index += 1;
          }
        }
        push("string", value);
        continue;
      }
      if (/[A-Za-z_$]/.test(char)) {
        const start = index;
        index += 1;
        while (index < source.length && /[A-Za-z0-9_$]/.test(source[index])) index += 1;
        push("word", source.slice(start, index));
        continue;
      }
      if (/[0-9]/.test(char)) {
        const numeric = source.slice(index).match(
          /^(?:0[xX][0-9A-Fa-f_]+|0[bB][01_]+|0[oO][0-7_]+|(?:[0-9][0-9_]*(?:\.[0-9_]*)?)(?:[eE][+-]?[0-9_]+)?)[n]?/
        );
        if (numeric) {
          push("number", numeric[0]);
          index += numeric[0].length;
          continue;
        }
      }
      if (stopAtInterpolationEnd && char === "{") braceDepth += 1;
      if (stopAtInterpolationEnd && char === "}" && braceDepth > 0) braceDepth -= 1;
      push("punctuation", char);
      index += 1;
    }
  };
  scanCode(false);
  return tokens2;
}
function literalRelativeDependencySpecifiers(source) {
  const tokens2 = dependencyTokens(source);
  const specifiers = [];
  const addString = (token) => {
    if (token?.kind === "string" && token.value.startsWith(".")) specifiers.push(token.value);
  };
  for (let index = 0; index < tokens2.length; index += 1) {
    const token = tokens2[index];
    if (token.kind !== "word") continue;
    const previous = tokens2[index - 1];
    const isMember = previous?.value === "." || previous?.value === "?.";
    if (token.value === "require" && !isMember && tokens2[index + 1]?.value === "(") {
      addString(tokens2[index + 2]);
      continue;
    }
    if (token.value !== "import" && token.value !== "export") continue;
    if (token.value === "import" && !isMember && tokens2[index + 1]?.value === "(") {
      addString(tokens2[index + 2]);
      continue;
    }
    if (token.value === "import" && tokens2[index + 1]?.kind === "string") {
      addString(tokens2[index + 1]);
      continue;
    }
    for (let cursor = index + 1; cursor < tokens2.length; cursor += 1) {
      const candidate = tokens2[cursor];
      if (candidate.value === ";") break;
      if (candidate.lineBreakBefore && candidate.kind === "word" && ["const", "let", "var", "function", "class", "return", "throw"].includes(candidate.value)) {
        break;
      }
      if (candidate.kind === "word" && (candidate.value === "import" || candidate.value === "export")) {
        break;
      }
      if (candidate.kind === "word" && candidate.value === "from") {
        addString(tokens2[cursor + 1]);
        break;
      }
    }
  }
  return specifiers;
}
function hostFacingRootFor(root, filePath) {
  const rel3 = path3.relative(root, filePath);
  if (rel3.startsWith("..") || path3.isAbsolute(rel3)) return null;
  const [top] = rel3.split(path3.sep);
  return HOST_FACING_ROOTS.includes(top) ? top : null;
}
function validateModuleBoundaries(root, manifests) {
  const errors = [];
  const violations = [];
  const modulesDir = path3.join(root, "src", "modules");
  const moduleIds = new Set(manifests.map((manifest) => manifest.id));
  const manifestById = new Map(manifests.map((manifest) => [manifest.id, manifest]));
  const seenImporterSpecifiers = /* @__PURE__ */ new Set();
  for (const importer of walkTsFiles(modulesDir)) {
    const fromModule = moduleIdForPath(modulesDir, importer, moduleIds);
    if (!fromModule) continue;
    const text = fs3.readFileSync(importer, "utf8");
    for (const specifier of literalRelativeDependencySpecifiers(text)) {
      const importerSpecifier = `${importer}\0${specifier}`;
      if (seenImporterSpecifiers.has(importerSpecifier)) continue;
      seenImporterSpecifiers.add(importerSpecifier);
      const importedPath = resolveTsImport(importer, specifier);
      if (!importedPath) continue;
      const toModule = moduleIdForPath(modulesDir, importedPath, moduleIds);
      if (!toModule) {
        const hostRoot = hostFacingRootFor(root, importedPath);
        if (hostRoot) {
          violations.push({
            importer: path3.relative(root, importer).split(path3.sep).join("/"),
            imported: path3.relative(root, importedPath).split(path3.sep).join("/"),
            from_module: fromModule,
            to_module: hostRoot,
            specifier,
            reason: "host_facing_import"
          });
        }
        continue;
      }
      if (toModule === fromModule) continue;
      const dependsOn = manifestById.get(fromModule)?.depends_on ?? [];
      if (!dependsOn.includes(toModule)) {
        violations.push({
          importer: path3.relative(root, importer).split(path3.sep).join("/"),
          imported: path3.relative(root, importedPath).split(path3.sep).join("/"),
          from_module: fromModule,
          to_module: toModule,
          specifier,
          reason: "undeclared_dependency"
        });
        continue;
      }
      const publicEntrypoint = path3.join(modulesDir, toModule, "index.ts");
      if (path3.resolve(importedPath) !== path3.resolve(publicEntrypoint)) {
        violations.push({
          importer: path3.relative(root, importer).split(path3.sep).join("/"),
          imported: path3.relative(root, importedPath).split(path3.sep).join("/"),
          from_module: fromModule,
          to_module: toModule,
          specifier,
          reason: "private_import"
        });
      }
    }
  }
  for (const tree of ["domains", "adapters"]) {
    const treeRoot = path3.join(root, "src", tree);
    if (!fs3.existsSync(treeRoot)) continue;
    for (const importer of walkTsFiles(treeRoot)) {
      const rel3 = path3.relative(treeRoot, importer);
      const owner = tree === "adapters" ? "adapters" : rel3.split(path3.sep)[0];
      const text = fs3.readFileSync(importer, "utf8");
      for (const specifier of literalRelativeDependencySpecifiers(text)) {
        const importerSpecifier = `${importer}\0${specifier}`;
        if (seenImporterSpecifiers.has(importerSpecifier)) continue;
        seenImporterSpecifiers.add(importerSpecifier);
        const importedPath = resolveTsImport(importer, specifier);
        if (!importedPath) continue;
        const hostRoot = hostFacingRootFor(root, importedPath);
        if (!hostRoot) continue;
        violations.push({
          importer: path3.relative(root, importer).split(path3.sep).join("/"),
          imported: path3.relative(root, importedPath).split(path3.sep).join("/"),
          from_module: owner,
          to_module: hostRoot,
          specifier,
          reason: "host_facing_import"
        });
      }
    }
  }
  return {
    ok: errors.length === 0 && violations.length === 0,
    violations,
    errors
  };
}
var fs3, path3, MODULE_MANIFEST_SCHEMA_VERSION, OWNED_INVENTORY_CATEGORIES, CATEGORY_KEYS, MODULE_MANIFEST_SUFFIX, HOST_FACING_ROOTS;
var init_module_manifest = __esm({
  "src/domains/kernel/module-registry/module-manifest.ts"() {
    fs3 = __toESM(require("node:fs"));
    path3 = __toESM(require("node:path"));
    MODULE_MANIFEST_SCHEMA_VERSION = "guild.module_manifest.v1";
    OWNED_INVENTORY_CATEGORIES = Object.freeze([
      "commands",
      "skills",
      "agents",
      "hooks",
      "mcp_servers",
      "scripts"
    ]);
    CATEGORY_KEYS = {
      commands: { ids: "commands", prefixes: "command_id_prefixes" },
      skills: { ids: "skills", prefixes: "skill_id_prefixes" },
      agents: { ids: "agents", prefixes: "agent_id_prefixes" },
      hooks: { ids: "hooks", prefixes: "hook_id_prefixes" },
      mcp_servers: { ids: "mcp_servers", prefixes: "mcp_server_id_prefixes" },
      scripts: { ids: "scripts", prefixes: "script_id_prefixes" }
    };
    MODULE_MANIFEST_SUFFIX = ".manifest.json";
    HOST_FACING_ROOTS = ["hooks", "scripts"];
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
  let dir = path4.resolve(fromDir);
  for (; ; ) {
    if (fs4.existsSync(path4.join(dir, PLUGIN_ROOT_MARKER))) return dir;
    const parent = path4.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
var fs4, path4, PLUGIN_ROOT_MARKER;
var init_plugin_root = __esm({
  "src/domains/kernel/bootstrap/plugin-root.ts"() {
    fs4 = __toESM(require("node:fs"));
    path4 = __toESM(require("node:path"));
    PLUGIN_ROOT_MARKER = path4.join("runtime", "guild-mcp.js");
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
      const lineStarts = [0];
      const lineEnds = [];
      let match;
      let foundLineNo = -1;
      while (match = re.exec(mark.buffer)) {
        lineEnds.push(match.index);
        lineStarts.push(match.index + match[0].length);
        if (mark.position <= match.index && foundLineNo < 0) {
          foundLineNo = lineStarts.length - 2;
        }
      }
      if (foundLineNo < 0) foundLineNo = lineStarts.length - 1;
      let result2 = "";
      const lineNoLength = Math.min(mark.line + options.linesAfter, lineEnds.length).toString().length;
      const maxLineLength = options.maxLength - (options.indent + lineNoLength + 3);
      for (let i = 1; i <= options.linesBefore; i++) {
        if (foundLineNo - i < 0) break;
        const line2 = getLine(
          mark.buffer,
          lineStarts[foundLineNo - i],
          lineEnds[foundLineNo - i],
          mark.position - (lineStarts[foundLineNo] - lineStarts[foundLineNo - i]),
          maxLineLength
        );
        result2 = common.repeat(" ", options.indent) + padStart((mark.line - i + 1).toString(), lineNoLength) + " | " + line2.str + "\n" + result2;
      }
      const line = getLine(mark.buffer, lineStarts[foundLineNo], lineEnds[foundLineNo], mark.position, maxLineLength);
      result2 += common.repeat(" ", options.indent) + padStart((mark.line + 1).toString(), lineNoLength) + " | " + line.str + "\n";
      result2 += common.repeat("-", options.indent + lineNoLength + 3 + line.pos) + "^\n";
      for (let i = 1; i <= options.linesAfter; i++) {
        if (foundLineNo + i >= lineEnds.length) break;
        const line2 = getLine(
          mark.buffer,
          lineStarts[foundLineNo + i],
          lineEnds[foundLineNo + i],
          mark.position - (lineStarts[foundLineNo] - lineStarts[foundLineNo + i]),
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
    function isNull(object3) {
      return object3 === null;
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
    function isBoolean(object3) {
      return Object.prototype.toString.call(object3) === "[object Boolean]";
    }
    module2.exports = new Type("tag:yaml.org,2002:bool", {
      kind: "scalar",
      resolve: resolveYamlBoolean,
      construct: constructYamlBoolean,
      predicate: isBoolean,
      represent: {
        lowercase: function(object3) {
          return object3 ? "true" : "false";
        },
        uppercase: function(object3) {
          return object3 ? "TRUE" : "FALSE";
        },
        camelcase: function(object3) {
          return object3 ? "True" : "False";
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
    function isInteger(object3) {
      return Object.prototype.toString.call(object3) === "[object Number]" && (object3 % 1 === 0 && !common.isNegativeZero(object3));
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
    function representYamlFloat(object3, style) {
      if (isNaN(object3)) {
        switch (style) {
          case "lowercase":
            return ".nan";
          case "uppercase":
            return ".NAN";
          case "camelcase":
            return ".NaN";
        }
      } else if (Number.POSITIVE_INFINITY === object3) {
        switch (style) {
          case "lowercase":
            return ".inf";
          case "uppercase":
            return ".INF";
          case "camelcase":
            return ".Inf";
        }
      } else if (Number.NEGATIVE_INFINITY === object3) {
        switch (style) {
          case "lowercase":
            return "-.inf";
          case "uppercase":
            return "-.INF";
          case "camelcase":
            return "-.Inf";
        }
      } else if (common.isNegativeZero(object3)) {
        return "-0.0";
      }
      const res = object3.toString(10);
      return SCIENTIFIC_WITHOUT_DOT.test(res) ? res.replace("e", ".e") : res;
    }
    function isFloat(object3) {
      return Object.prototype.toString.call(object3) === "[object Number]" && (object3 % 1 !== 0 || common.isNegativeZero(object3));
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
    function representYamlTimestamp(object3) {
      return object3.toISOString();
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
    function representYamlBinary(object3) {
      let result2 = "";
      let bits = 0;
      const max = object3.length;
      const map = BASE64_MAP;
      for (let idx = 0; idx < max; idx++) {
        if (idx % 3 === 0 && idx) {
          result2 += map[bits >> 18 & 63];
          result2 += map[bits >> 12 & 63];
          result2 += map[bits >> 6 & 63];
          result2 += map[bits & 63];
        }
        bits = (bits << 8) + object3[idx];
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
      const object3 = data;
      for (let index = 0, length = object3.length; index < length; index += 1) {
        const pair = object3[index];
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
      const object3 = data;
      const result2 = new Array(object3.length);
      for (let index = 0, length = object3.length; index < length; index += 1) {
        const pair = object3[index];
        if (_toString.call(pair) !== "[object Object]") return false;
        const keys = Object.keys(pair);
        if (keys.length !== 1) return false;
        result2[index] = [keys[0], pair[keys[0]]];
      }
      return true;
    }
    function constructYamlPairs(data) {
      if (data === null) return [];
      const object3 = data;
      const result2 = new Array(object3.length);
      for (let index = 0, length = object3.length; index < length; index += 1) {
        const pair = object3[index];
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
      const object3 = data;
      for (const key in object3) {
        if (_hasOwnProperty.call(object3, key)) {
          if (object3[key] !== null) return false;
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
    function setProperty(object3, key, value) {
      if (key === "__proto__") {
        Object.defineProperty(object3, key, {
          configurable: true,
          enumerable: true,
          writable: true,
          value
        });
      } else {
        object3[key] = value;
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
    function restoreState(state, snapshot2) {
      state.position = snapshot2.position;
      state.line = snapshot2.line;
      state.lineStart = snapshot2.lineStart;
      state.lineIndent = snapshot2.lineIndent;
      state.firstTabInLine = snapshot2.firstTabInLine;
      state.tag = snapshot2.tag;
      state.anchor = snapshot2.anchor;
      state.kind = snapshot2.kind;
      state.result = snapshot2.result;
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
    function writeFlowSequence(state, level, object3) {
      let _result = "";
      const _tag = state.tag;
      for (let index = 0, length = object3.length; index < length; index += 1) {
        let value = object3[index];
        if (state.replacer) {
          value = state.replacer.call(object3, String(index), value);
        }
        if (writeNode(state, level, value, false, false) || typeof value === "undefined" && writeNode(state, level, null, false, false)) {
          if (_result !== "") _result += "," + (!state.condenseFlow ? " " : "");
          _result += state.dump;
        }
      }
      state.tag = _tag;
      state.dump = "[" + _result + "]";
    }
    function writeBlockSequence(state, level, object3, compact) {
      let _result = "";
      const _tag = state.tag;
      for (let index = 0, length = object3.length; index < length; index += 1) {
        let value = object3[index];
        if (state.replacer) {
          value = state.replacer.call(object3, String(index), value);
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
    function writeFlowMapping(state, level, object3) {
      let _result = "";
      const _tag = state.tag;
      const objectKeyList = Object.keys(object3);
      for (let index = 0, length = objectKeyList.length; index < length; index += 1) {
        let pairBuffer = "";
        if (_result !== "") pairBuffer += ", ";
        if (state.condenseFlow) pairBuffer += '"';
        const objectKey = objectKeyList[index];
        let objectValue = object3[objectKey];
        if (state.replacer) {
          objectValue = state.replacer.call(object3, objectKey, objectValue);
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
    function writeBlockMapping(state, level, object3, compact) {
      let _result = "";
      const _tag = state.tag;
      const objectKeyList = Object.keys(object3);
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
        let objectValue = object3[objectKey];
        if (state.replacer) {
          objectValue = state.replacer.call(object3, objectKey, objectValue);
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
    function detectType(state, object3, explicit) {
      const typeList = explicit ? state.explicitTypes : state.implicitTypes;
      for (let index = 0, length = typeList.length; index < length; index += 1) {
        const type = typeList[index];
        if ((type.instanceOf || type.predicate) && (!type.instanceOf || typeof object3 === "object" && object3 instanceof type.instanceOf) && (!type.predicate || type.predicate(object3))) {
          if (explicit) {
            if (type.multi && type.representName) {
              state.tag = type.representName(object3);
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
              _result = type.represent(object3, style);
            } else if (_hasOwnProperty.call(type.represent, style)) {
              _result = type.represent[style](object3, style);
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
    function writeNode(state, level, object3, block, compact, iskey, isblockseq) {
      state.tag = null;
      state.dump = object3;
      if (!detectType(state, object3, false)) {
        detectType(state, object3, true);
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
        duplicateIndex = state.duplicates.indexOf(object3);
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
    function getDuplicateReferences(object3, state) {
      const objects = [];
      const duplicatesIndexes = [];
      inspectNode(object3, objects, duplicatesIndexes);
      const length = duplicatesIndexes.length;
      for (let index = 0; index < length; index += 1) {
        state.duplicates.push(objects[duplicatesIndexes[index]]);
      }
      state.usedDuplicates = new Array(length);
    }
    function inspectNode(object3, objects, duplicatesIndexes) {
      if (object3 !== null && typeof object3 === "object") {
        const index = objects.indexOf(object3);
        if (index !== -1) {
          if (duplicatesIndexes.indexOf(index) === -1) {
            duplicatesIndexes.push(index);
          }
        } else {
          objects.push(object3);
          if (Array.isArray(object3)) {
            for (let i = 0, length = object3.length; i < length; i += 1) {
              inspectNode(object3[i], objects, duplicatesIndexes);
            }
          } else {
            const objectKeyList = Object.keys(object3);
            for (let i = 0, length = objectKeyList.length; i < length; i += 1) {
              inspectNode(object3[objectKeyList[i]], objects, duplicatesIndexes);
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
  const own3 = findPluginRoot(__dirname);
  return [
    // The package this code shipped in, whatever the bundle depth (runtime/scripts).
    ...own3 === null ? [] : [path5.join(own3, "scripts")],
    // The bundled agent-team hook layout (hooks/agent-team/dist) sits three
    // levels under plugin/.
    path5.resolve(__dirname, "..", "..", "..", "scripts"),
    // Bundled hook layout (hooks/dist) and src/adapters both sit two levels under.
    path5.resolve(__dirname, "..", "..", "scripts"),
    // Source TS layout (src/domains/kernel/yaml) and src/adapters/model-discovery.
    path5.resolve(__dirname, "..", "..", "..", "..", "scripts")
  ];
}
function tryScriptsRoot(scriptsRoot) {
  try {
    const requireFrom = (0, import_node_module.createRequire)(path5.join(scriptsRoot, "package.json"));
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
  const cwdRoot = path5.resolve(process.cwd(), "scripts");
  tried.push(cwdRoot);
  const api = tryScriptsRoot(cwdRoot);
  if (api) return api;
  throw new Error(
    `Guild needs the js-yaml package and could not resolve it. Fix: npm install --prefix <plugin-root>/scripts (roots tried: ${tried.join(", ")})`
  );
}
var import_node_module, path5;
var init_yaml_loader = __esm({
  "src/domains/kernel/yaml/yaml-loader.ts"() {
    import_node_module = require("node:module");
    path5 = __toESM(require("node:path"));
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
  return rel3 === ".." || rel3.startsWith(`..${path6.sep}`) || path6.isAbsolute(rel3);
}
function refuse(code, detail) {
  return Object.freeze({ contained: false, code, detail });
}
function hasParentSegment(p) {
  return p.split(/[\\/]/).includes("..");
}
function lstatOrNull(p) {
  try {
    return fs5.lstatSync(p);
  } catch {
    return null;
  }
}
function isWithin(child, parent) {
  const rel3 = path6.relative(parent, child);
  return rel3 === "" || !escapes(rel3);
}
function checkContained(root, target, options = {}) {
  const policy = options.policy ?? "resolve";
  let realRoot2;
  try {
    realRoot2 = fs5.realpathSync(path6.resolve(root));
  } catch {
    return refuse("root-unresolvable", `project root ${root} does not resolve`);
  }
  if (hasParentSegment(target)) {
    return refuse(
      "parent-traversal",
      `refusing a path spelled with a ".." segment (${target}) \u2014 parent traversal cannot be resolved before symlinks`
    );
  }
  const abs = path6.isAbsolute(target) ? path6.resolve(target) : path6.resolve(realRoot2, target);
  let probe = abs;
  let probeStat = null;
  for (; ; ) {
    probeStat = lstatOrNull(probe);
    if (probeStat !== null) break;
    const parent = path6.dirname(probe);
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
    realProbe = fs5.realpathSync(probe);
  } catch {
    return refuse(
      "dangling-symlink",
      `${probe} is a symlink that does not resolve; refusing to write through it`
    );
  }
  const rel3 = path6.relative(realRoot2, realProbe);
  if (rel3 !== "" && escapes(rel3)) {
    return refuse("outside-root", `${abs} resolves outside the project root (${realProbe})`);
  }
  if (policy === "physical") {
    const parsed = path6.parse(abs);
    let walk = parsed.root;
    for (const seg of abs.slice(parsed.root.length).split(path6.sep)) {
      if (seg === "" || seg === ".") continue;
      walk = path6.join(walk, seg);
      const st = lstatOrNull(walk);
      if (st === null || !st.isSymbolicLink()) continue;
      let segReal;
      try {
        segReal = fs5.realpathSync(walk);
      } catch {
        return refuse("dangling-symlink", `${walk} is a symlink that does not resolve`);
      }
      const segRel = path6.relative(realRoot2, segReal);
      const strictlyInside = segRel !== "" && !escapes(segRel);
      if (strictlyInside) {
        return refuse("physical-symlink", `refusing \u2014 symlinked path segment: ${walk}`);
      }
    }
  }
  const tail = path6.relative(probe, abs);
  const realPath = tail === "" ? realProbe : path6.join(realProbe, tail);
  return Object.freeze({ contained: true, realRoot: realRoot2, realPath });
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
    canonRoot = fs5.realpathSync(path6.resolve(root));
  } catch {
    return refuse("root-unresolvable", `project root ${root} does not resolve`);
  }
  const abs = path6.isAbsolute(target) ? path6.resolve(target) : path6.resolve(canonRoot, target);
  const dir = path6.dirname(abs);
  const pre = checkContained(root, dir, { policy: options.policy });
  if (isRefused(pre)) return pre;
  try {
    fs5.mkdirSync(dir, { recursive: true });
  } catch (err) {
    return refuse("mkdir-failed", `could not create ${dir}: ${err?.message ?? "unknown"}`);
  }
  const post = checkContained(root, abs, options);
  if (isRefused(post)) return post;
  let realDir;
  try {
    realDir = fs5.realpathSync(dir);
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
function writeContainedFile(root, target, bytes, options = {}) {
  const prepared = prepareContainedWrite(root, target, {
    ...options,
    requireRegularFileLeaf: options.requireRegularFileLeaf ?? true
  });
  if (isRefused(prepared)) {
    return { written: false, code: prepared.code, detail: prepared.detail };
  }
  const dest = prepared.realPath;
  const tmp = `${dest}.tmp-${process.pid}`;
  let provenDir;
  try {
    provenDir = fs5.statSync(prepared.realDir);
  } catch (err) {
    return { written: false, code: "write-failed", detail: err?.message ?? "unknown" };
  }
  let fd = null;
  let created = false;
  try {
    fd = fs5.openSync(
      tmp,
      fs5.constants.O_WRONLY | fs5.constants.O_CREAT | fs5.constants.O_EXCL | fs5.constants.O_NOFOLLOW,
      384
    );
    created = true;
    const nowDir = fs5.statSync(prepared.realDir);
    if (nowDir.dev !== provenDir.dev || nowDir.ino !== provenDir.ino) {
      return {
        written: false,
        code: "destination-moved",
        detail: "the destination directory was replaced between the containment proof and the write"
      };
    }
    let off = 0;
    while (off < bytes.length) {
      const n = fs5.writeSync(fd, bytes, off, bytes.length - off);
      if (n <= 0) return { written: false, code: "write-failed", detail: "no progress on write" };
      off += n;
    }
    const writtenId = fs5.fstatSync(fd);
    fs5.fsyncSync(fd);
    fs5.closeSync(fd);
    fd = null;
    fs5.renameSync(tmp, dest);
    created = false;
    let landedId = null;
    try {
      landedId = fs5.lstatSync(dest);
    } catch {
      landedId = null;
    }
    const after = checkContained(root, dest, { policy: options.policy });
    if (isRefused(after) || landedId === null || landedId.dev !== writtenId.dev || landedId.ino !== writtenId.ino) {
      try {
        fs5.rmSync(dest, { force: true });
      } catch {
      }
      return {
        written: false,
        code: "destination-moved",
        detail: isRefused(after) ? `the written file resolved outside the root after the rename [${after.code}]` : "the file at the destination is not the file this call wrote"
      };
    }
    return { written: true, realPath: dest };
  } catch (err) {
    return { written: false, code: "write-failed", detail: err?.message ?? "unknown" };
  } finally {
    if (fd !== null) {
      try {
        fs5.closeSync(fd);
      } catch {
      }
    }
    if (created) {
      try {
        fs5.rmSync(tmp, { force: true });
      } catch {
      }
    }
  }
}
var fs5, path6, CONTAINMENT_REFUSAL_CODES;
var init_path_containment = __esm({
  "src/domains/kernel/containment/path-containment.ts"() {
    fs5 = __toESM(require("node:fs"));
    path6 = __toESM(require("node:path"));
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
function provideRunBindingPort(port) {
  provided = port;
}
var provided;
var init_run_binding = __esm({
  "src/domains/kernel/ports/run-binding.ts"() {
    provided = null;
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
function provideTeamApprovalPort(port) {
  provided2 = port;
}
function teamApprovalPort() {
  if (provided2 === null) {
    throw new Error("guild: the team-approval port is not provided (teams is not loaded) \u2014 refusing to admit the phase");
  }
  return provided2;
}
var provided2;
var init_team_approval = __esm({
  "src/domains/kernel/ports/team-approval.ts"() {
    provided2 = null;
  }
});

// src/domains/kernel/ids/safe-ids.ts
var init_safe_ids = __esm({
  "src/domains/kernel/ids/safe-ids.ts"() {
  }
});

// src/domains/kernel/hash/canonical-hash.ts
function codePointCompare(a, b) {
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const ca = a.codePointAt(i);
    const cb = b.codePointAt(j);
    if (ca !== cb) return ca < cb ? -1 : 1;
    i += ca > 65535 ? 2 : 1;
    j += cb > 65535 ? 2 : 1;
  }
  if (i < a.length) return 1;
  if (j < b.length) return -1;
  return 0;
}
function isPrintableCodePoint(c) {
  return c >= 32 && c <= 126 || c >= 160 && c <= 55295 || c >= 57344 && c <= 65533 || c >= 65536 && c <= 1114111;
}
function isPlainSafe(s) {
  if (s.length === 0) return false;
  for (const ch of s) {
    if (!isPrintableCodePoint(ch.codePointAt(0))) return false;
  }
  if (s.startsWith(" ") || s.endsWith(" ")) return false;
  if (LEADING_INDICATORS.includes(s[0])) return false;
  if (s.includes(": ") || s.endsWith(":")) return false;
  if (s.includes(" #")) return false;
  for (const re of AMBIGUOUS_SCALAR_PATTERNS) {
    if (re.test(s)) return false;
  }
  return true;
}
function hex(n, width) {
  return n.toString(16).toUpperCase().padStart(width, "0");
}
function doubleQuoted(s) {
  let out = '"';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    const named = DQ_ESCAPES[c];
    if (named !== void 0) out += named;
    else if (isPrintableCodePoint(c)) out += ch;
    else if (c <= 255) out += `\\x${hex(c, 2)}`;
    else if (c <= 65535) out += `\\u${hex(c, 4)}`;
    else out += `\\U${hex(c, 8)}`;
  }
  return out + '"';
}
function isPlainObject2(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function scalarToken(v) {
  if (v === null) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) {
      throw new Error(`canonical-hash: refusing to serialize non-finite number ${String(v)} (\xA71 artifacts are plain data)`);
    }
    return String(v);
  }
  if (typeof v === "string") return isPlainSafe(v) ? v : doubleQuoted(v);
  throw new Error(
    `canonical-hash: refusing to serialize a ${typeof v} value \u2014 \xA71 artifacts carry only null/boolean/number/string/array/object`
  );
}
function isScalar(v) {
  return v === null || ["boolean", "number", "string"].includes(typeof v);
}
function renderMap(obj, indent) {
  const keys = Object.keys(obj).sort(codePointCompare);
  let out = "";
  for (const k of keys) {
    const v = obj[k];
    if (v === void 0) {
      throw new Error(`canonical-hash: refusing to serialize undefined at key ${JSON.stringify(k)} \u2014 omit the key instead`);
    }
    const keyTok = scalarToken(k);
    if (isScalar(v)) {
      out += `${indent}${keyTok}: ${scalarToken(v)}
`;
    } else if (Array.isArray(v)) {
      out += v.length === 0 ? `${indent}${keyTok}: []
` : `${indent}${keyTok}:
${renderSeq(v, indent + "  ")}`;
    } else if (isPlainObject2(v)) {
      out += Object.keys(v).length === 0 ? `${indent}${keyTok}: {}
` : `${indent}${keyTok}:
${renderMap(v, indent + "  ")}`;
    } else {
      throw new Error(`canonical-hash: unrepresentable value at key ${JSON.stringify(k)}`);
    }
  }
  return out;
}
function seqItemOf(childBlock, indent) {
  return `${indent}- ${childBlock.slice(indent.length + 2)}`;
}
function renderSeq(arr, indent) {
  let out = "";
  for (const item of arr) {
    if (item === void 0) {
      throw new Error("canonical-hash: refusing to serialize undefined inside an array");
    }
    if (isScalar(item)) {
      out += `${indent}- ${scalarToken(item)}
`;
    } else if (Array.isArray(item)) {
      out += item.length === 0 ? `${indent}- []
` : seqItemOf(renderSeq(item, indent + "  "), indent);
    } else if (isPlainObject2(item)) {
      out += Object.keys(item).length === 0 ? `${indent}- {}
` : seqItemOf(renderMap(item, indent + "  "), indent);
    } else {
      throw new Error("canonical-hash: unrepresentable value inside an array");
    }
  }
  return out;
}
function canonicalYaml(value) {
  if (value === void 0) {
    throw new Error("canonical-hash: refusing to serialize undefined as a document");
  }
  if (isScalar(value)) return `${scalarToken(value)}
`;
  if (Array.isArray(value)) return value.length === 0 ? "[]\n" : renderSeq(value, "");
  if (isPlainObject2(value)) return Object.keys(value).length === 0 ? "{}\n" : renderMap(value, "");
  throw new Error("canonical-hash: unrepresentable document value");
}
function sha256Hex(text) {
  return crypto2.createHash("sha256").update(text, "utf8").digest("hex");
}
function selfReferentialHash(artifact, hashField) {
  const clone = { ...artifact };
  delete clone[hashField];
  return sha256Hex(canonicalYaml(clone));
}
function isSha256Hex(v) {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}
function cloneArtifact(artifact) {
  return JSON.parse(JSON.stringify(artifact));
}
var crypto2, AMBIGUOUS_SCALAR_PATTERNS, LEADING_INDICATORS, DQ_ESCAPES;
var init_canonical_hash = __esm({
  "src/domains/kernel/hash/canonical-hash.ts"() {
    crypto2 = __toESM(require("crypto"));
    AMBIGUOUS_SCALAR_PATTERNS = [
      /^(?:null|Null|NULL|~)$/,
      /^(?:true|True|TRUE|false|False|FALSE|yes|Yes|YES|no|No|NO|on|On|ON|off|Off|OFF)$/,
      /^[-+]?(?:\d[\d_]*)$/,
      // decimal int (incl. leading zeros / underscores)
      /^[-+]?0[xX][0-9a-fA-F_]+$/,
      // hex
      /^[-+]?0[oO]?[0-7_]+$/,
      // octal (both 0o17 and legacy 017)
      /^[-+]?0[bB][01_]+$/,
      // binary
      /^[-+]?(?:\d[\d_]*\.[\d_]*|\.\d[\d_]*)(?:[eE][-+]?\d+)?$/,
      // float
      /^[-+]?\d[\d_]*(?:[eE][-+]?\d+)$/,
      // int-mantissa exponent float
      /^[-+]?\.(?:inf|Inf|INF)$/,
      /^\.(?:nan|NaN|NAN)$/,
      /^[-+]?\d[\d_]*(?::[0-5]?\d)+(?:\.[\d_]*)?$/,
      // sexagesimal
      /^\d{4}-\d{1,2}-\d{1,2}(?:[Tt\s].*)?$/
      // date / timestamp
    ];
    LEADING_INDICATORS = "-?:,[]{}#&*!|>'\"%@` ";
    DQ_ESCAPES = {
      0: "\\0",
      7: "\\a",
      8: "\\b",
      9: "\\t",
      10: "\\n",
      11: "\\v",
      12: "\\f",
      13: "\\r",
      27: "\\e",
      34: '\\"',
      92: "\\\\"
    };
  }
});

// src/domains/kernel/ids/reserved-identity-fields.ts
function reservedIdentityFieldsIn(record, legacyFields) {
  if (record === null || typeof record !== "object" || Array.isArray(record)) return [];
  return RESERVED_IDENTITY_FIELDS.filter((f) => !legacyFields.includes(f) && Object.prototype.hasOwnProperty.call(record, f));
}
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
var TASK_CELL_STATES, TERMINAL_STATES, TERMINAL_SET, LEGAL_TRANSITIONS, GOAL_SCHEMA, ACCEPTANCE_AUTHORITIES;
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
    GOAL_SCHEMA = "guild.goal.v1";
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
    const yaml3 = yamlApi();
    const value = yaml3.load(text, { schema: opts.schema ?? yaml3.JSON_SCHEMA });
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
function readFrontmatterField(content, key, opts = {}) {
  const fm = parseFrontmatter(content, opts);
  if (fm === null) return void 0;
  return fm[key];
}
function readFrontmatterString(content, key, opts = {}) {
  const v = readFrontmatterField(content, key, opts);
  if (v === void 0 || v === null) return void 0;
  return typeof v === "string" ? v : String(v);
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
  const resolvedStart = path7.resolve(startDir);
  let current = resolvedStart;
  let nearestGuildDir = null;
  for (; ; ) {
    if (fs6.existsSync(path7.join(current, ".git"))) return current;
    if (nearestGuildDir === null) {
      const guildDir = path7.join(current, ".guild");
      try {
        if (fs6.existsSync(guildDir) && fs6.statSync(guildDir).isDirectory()) nearestGuildDir = current;
      } catch {
      }
    }
    const parent = path7.dirname(current);
    if (parent === current) return nearestGuildDir ?? resolvedStart;
    current = parent;
  }
}
var fs6, path7;
var init_guild_root = __esm({
  "src/domains/state/storage/guild-root.ts"() {
    fs6 = __toESM(require("node:fs"));
    path7 = __toESM(require("node:path"));
  }
});

// src/domains/state/storage/storage-policy.ts
function isUnderDurable(abs, guildDir) {
  const rel3 = path8.relative(path8.resolve(guildDir), path8.resolve(abs));
  return rel3 === "" || !rel3.startsWith("..") && !path8.isAbsolute(rel3);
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
function assertSafeSegments(segments) {
  for (const raw of segments) {
    if (typeof raw !== "string" || raw.trim() === "") {
      throw new Error("guild storage: empty path segment");
    }
    if (path8.isAbsolute(raw) || /^[A-Za-z]:/.test(raw) || raw.startsWith("\\\\")) {
      throw new Error(`guild storage: absolute path segment is refused: ${raw}`);
    }
    if (raw.includes("\0")) {
      throw new Error("guild storage: NUL byte in a path segment");
    }
    for (const part of raw.split(/[\\/]/)) {
      if (part === "..") throw new Error(`guild storage: traversal segment is refused: ${raw}`);
      if (part === ".") throw new Error(`guild storage: dot segment is refused: ${raw}`);
    }
  }
}
var path8, NON_DURABLE_CLASSES, DURABLE_CLASSES, RESOURCE_CLASSES, KTD16_FROZEN_PREFIXES, StoragePlacementError, DURABLE_SUBTREES;
var init_storage_policy = __esm({
  "src/domains/state/storage/storage-policy.ts"() {
    path8 = __toESM(require("node:path"));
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
      sources: path8.join("knowledge", "sources"),
      initiatives: "initiatives",
      /** KTD16 freeze. */
      runs: "runs",
      artifacts: "artifacts"
    });
  }
});

// src/domains/state/storage/storage-root-cache.ts
function guildRootCacheBase(roots, rootId) {
  return path9.join(roots.cache, "roots", rootId);
}
var path9;
var init_storage_root_cache = __esm({
  "src/domains/state/storage/storage-root-cache.ts"() {
    path9 = __toESM(require("node:path"));
  }
});

// src/domains/state/storage/storage-roots.ts
function platformStateRoot(platform, env, home) {
  if (platform === "win32") {
    const local = env.LOCALAPPDATA;
    return local ? path10.join(local, "Guild", "state") : path10.join(home, "AppData", "Local", "Guild", "state");
  }
  if (platform === "darwin") {
    return path10.join(home, "Library", "Application Support", "Guild", "state");
  }
  const xdg = env.XDG_STATE_HOME;
  return xdg ? path10.join(xdg, GUILD_NAMESPACE) : path10.join(home, ".local", "state", GUILD_NAMESPACE);
}
function platformCacheRoot(platform, env, home) {
  if (platform === "win32") {
    const local = env.LOCALAPPDATA;
    return local ? path10.join(local, "Guild", "cache") : path10.join(home, "AppData", "Local", "Guild", "cache");
  }
  if (platform === "darwin") {
    return path10.join(home, "Library", "Caches", "Guild");
  }
  const xdg = env.XDG_CACHE_HOME;
  return xdg ? path10.join(xdg, GUILD_NAMESPACE) : path10.join(home, ".cache", GUILD_NAMESPACE);
}
function guildRootId(activeRoot) {
  const abs = path10.resolve(activeRoot);
  const digest = crypto3.createHash("sha256").update(abs).digest("hex").slice(0, 12);
  const base = path10.basename(abs).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "root";
  return `${base}-${digest}`;
}
function durableGuildDir(activeRoot) {
  return path10.join(activeRoot, ".guild");
}
function resolveStorageRoots(opts) {
  const env = opts.env ?? processEnv();
  const platform = opts.platform ?? process.platform;
  const home = opts.homedir ?? os.homedir();
  const tmp = opts.tmpdir ?? os.tmpdir();
  const activeRoot = path10.resolve(opts.activeRoot);
  const override = (key) => {
    const raw = env[OVERRIDE_KEYS[key]];
    return raw && raw.trim() ? path10.resolve(raw.trim()) : null;
  };
  const state = override("state") ?? platformStateRoot(platform, env, home);
  const cache = override("cache") ?? platformCacheRoot(platform, env, home);
  return {
    durable: durableGuildDir(activeRoot),
    state,
    cache,
    worktrees: override("worktrees") ?? path10.join(cache, "worktrees"),
    temp: override("temp") ?? path10.join(tmp, GUILD_NAMESPACE)
  };
}
var crypto3, os, path10, OVERRIDE_KEYS, GUILD_NAMESPACE, GUILD_DIR_NAME;
var init_storage_roots = __esm({
  "src/domains/state/storage/storage-roots.ts"() {
    crypto3 = __toESM(require("node:crypto"));
    os = __toESM(require("node:os"));
    path10 = __toESM(require("node:path"));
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
    return fs7.realpathSync(cwd);
  } catch {
    return cwd;
  }
}
function readStorageLayoutVersion(root) {
  try {
    const doc = JSON.parse(fs7.readFileSync(path11.join(root, ".guild", "storage-layout.json"), "utf8"));
    return typeof doc.storage_layout_version === "number" ? doc.storage_layout_version : null;
  } catch {
    return null;
  }
}
function legacyIndexesDir(root) {
  return path11.join(root, ".guild", "indexes");
}
function knowledgeIndexesDir(root) {
  const v = readStorageLayoutVersion(root);
  if (v === null || v < 2) return legacyIndexesDir(root);
  const real = realRoot(root);
  const roots = resolveStorageRoots({ activeRoot: real });
  const abs = path11.join(guildRootCacheBase(roots, guildRootId(real)), "indexes");
  assertClassPlacement("cache", abs, roots.durable);
  return abs;
}
function knowledgeIndexesReadDir(root, probe = TREE_PROBES) {
  const primary = knowledgeIndexesDir(root);
  const legacy = legacyIndexesDir(root);
  const probes = typeof probe === "string" ? [probe] : probe;
  const has = (dir) => probes.some((n) => fs7.existsSync(path11.join(dir, n)));
  if (primary === legacy || has(primary)) return primary;
  return has(legacy) ? legacy : primary;
}
var fs7, path11, TREE_PROBES;
var init_storage_indexes = __esm({
  "src/domains/state/storage/storage-indexes.ts"() {
    fs7 = __toESM(require("node:fs"));
    path11 = __toESM(require("node:path"));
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
function readJson(file) {
  try {
    return JSON.parse(fs8.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}
function resolveRepoRootPreferGit(startCwd) {
  let current = path12.resolve(startCwd);
  let firstGuildRoot = null;
  for (; ; ) {
    if (fs8.existsSync(path12.join(current, ".git"))) return current;
    const guildDir = path12.join(current, ".guild");
    if (firstGuildRoot === null && fs8.existsSync(guildDir)) {
      try {
        if (fs8.statSync(guildDir).isDirectory()) firstGuildRoot = current;
      } catch {
      }
    }
    const parent = path12.dirname(current);
    if (parent === current) return firstGuildRoot ?? resolveGuildRoot(startCwd);
    current = parent;
  }
}
function readWorkspaceMode(root) {
  const raw = readJson(path12.join(root, ".guild", "settings.json"));
  if (!raw || typeof raw !== "object") return "auto";
  const workspace = raw["workspace"];
  if (!workspace || typeof workspace !== "object") return "auto";
  const mode = workspace["mode"];
  return mode === "on" || mode === "off" || mode === "auto" ? mode : "auto";
}
function readWorkspaceManifest(root) {
  const raw = readJson(path12.join(root, ".guild", "workspace.json"));
  if (!raw || typeof raw !== "object") return null;
  const obj = raw;
  if (obj["schema_version"] !== "guild.workspace.v1") return null;
  return raw;
}
function immediateMarkedChildren(root) {
  let entries = [];
  try {
    entries = fs8.readdirSync(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const children = [];
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const childRoot = path12.join(root, ent.name);
    const hasGit = fs8.existsSync(path12.join(childRoot, ".git"));
    const hasGuild = fs8.existsSync(path12.join(childRoot, ".guild"));
    if (!hasGit && !hasGuild) continue;
    children.push({
      name: ent.name,
      path: ent.name,
      kind: hasGuild ? "sub-guild" : "sub-project",
      has_wiki: fs8.existsSync(path12.join(childRoot, ".guild", "wiki")),
      has_indexes: fs8.existsSync(knowledgeIndexesReadDir(childRoot, ""))
    });
  }
  return children;
}
function isRegisteredChildOfParentWorkspace(root) {
  return findParentWorkspace(root) !== null;
}
function isWorkspaceRoot(root) {
  const mode = readWorkspaceMode(root);
  if (mode === "on") return true;
  if (mode === "off") return false;
  const manifest = readWorkspaceManifest(root);
  if (manifest?.is_workspace === true) return true;
  if (isRegisteredChildOfParentWorkspace(root)) return false;
  return immediateMarkedChildren(root).length > 0;
}
function findParentWorkspace(activeRoot) {
  const parent = path12.dirname(activeRoot);
  if (parent === activeRoot) return null;
  const activeResolved = path12.resolve(activeRoot);
  const manifest = readWorkspaceManifest(parent);
  if (manifest?.is_workspace && Array.isArray(manifest.sub_guilds)) {
    for (const entry of manifest.sub_guilds) {
      if (typeof entry.name !== "string" || typeof entry.path !== "string") continue;
      const childRoot = path12.resolve(parent, entry.path);
      if (childRoot === activeResolved) return { root: parent, entry };
    }
    return null;
  }
  try {
    if (!fs8.lstatSync(activeResolved).isDirectory()) return null;
  } catch {
    return null;
  }
  const hasGit = fs8.existsSync(path12.join(activeRoot, ".git"));
  const hasGuild = fs8.existsSync(path12.join(activeRoot, ".guild"));
  if (!hasGit && !hasGuild) return null;
  const name = path12.basename(activeResolved);
  return {
    root: parent,
    entry: {
      name,
      path: name,
      kind: hasGuild ? "sub-guild" : "sub-project",
      has_wiki: fs8.existsSync(path12.join(activeRoot, ".guild", "wiki")),
      has_indexes: fs8.existsSync(knowledgeIndexesReadDir(activeRoot, ""))
    }
  };
}
function canonicalMemory(activeRoot) {
  return {
    wiki: path12.join(activeRoot, ".guild", "wiki"),
    raw: path12.join(activeRoot, ".guild", "raw"),
    indexes: knowledgeIndexesDir(activeRoot),
    indexSqlite: path12.join(activeRoot, ".guild", "index.sqlite")
  };
}
function discoverGuild(startCwd) {
  const activeRoot = resolveRepoRootPreferGit(startCwd);
  const parentWorkspace = findParentWorkspace(activeRoot);
  const level = isWorkspaceRoot(activeRoot) ? "workspace" : "project";
  return {
    startCwd: path12.resolve(startCwd),
    activeRoot,
    guildDir: path12.join(activeRoot, ".guild"),
    level,
    workspaceRoot: level === "workspace" ? activeRoot : parentWorkspace?.root ?? null,
    registeredName: parentWorkspace?.entry.name ?? null,
    federationDepth: level === "workspace" ? 0 : parentWorkspace ? 1 : 0,
    canonicalMemory: canonicalMemory(activeRoot)
  };
}
var fs8, path12;
var init_guild_discovery = __esm({
  "src/domains/state/storage/guild-discovery.ts"() {
    fs8 = __toESM(require("node:fs"));
    path12 = __toESM(require("node:path"));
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
    return fs9.lstatSync(p);
  } catch {
    return null;
  }
}
function readdirSafe(dir) {
  try {
    return fs9.readdirSync(dir);
  } catch {
    return [];
  }
}
function resolveContainedRealDir(abs, root) {
  const st = lstatSafe(abs);
  if (!st || !st.isDirectory() || st.isSymbolicLink()) return null;
  let real;
  let realRoot2;
  try {
    real = fs9.realpathSync(abs);
    realRoot2 = fs9.realpathSync(root);
  } catch {
    return null;
  }
  const rel3 = path13.relative(realRoot2, real);
  if (rel3 === "" || rel3.startsWith("..") || path13.isAbsolute(rel3)) return null;
  return real;
}
function isContainedRealDir(abs, root) {
  return resolveContainedRealDir(abs, root) !== null;
}
function removeContainedTree(abs, root) {
  const real = resolveContainedRealDir(abs, root);
  if (!real) return null;
  fs9.rmSync(real, { recursive: true, force: true });
  return real;
}
function removeContainedEmptyDir(abs, root) {
  const real = resolveContainedRealDir(abs, root);
  if (!real) return false;
  try {
    fs9.rmdirSync(real);
    return true;
  } catch {
    return false;
  }
}
var fs9, path13;
var init_storage_fs = __esm({
  "src/domains/state/storage/storage-fs.ts"() {
    fs9 = __toESM(require("node:fs"));
    path13 = __toESM(require("node:path"));
  }
});

// src/domains/state/storage/storage-layout.ts
function scopedPaths(guildDir, _scope, configFile) {
  const durable = (cls, ...segments) => {
    const parts = segments.filter((s) => s !== "");
    assertSafeSegments(parts);
    const abs = path14.join(guildDir, ...parts);
    assertClassPlacement(cls, abs, guildDir);
    return abs;
  };
  return {
    config: () => durable("canonical", configFile),
    knowledge: (...segments) => durable("canonical", DURABLE_SUBTREES.knowledge, ...segments),
    definitions: (...segments) => {
      assertSafeSegments(segments);
      const parts = segments.flatMap((seg) => seg.split(/[\\/]+/)).filter((p) => p !== "");
      const [head, ...rest] = parts;
      if (head === "sources") return durable("durable-record", DURABLE_SUBTREES.sources, ...rest);
      return durable("canonical", DURABLE_SUBTREES.definitionsRoot, ...parts);
    },
    initiative: (status, id3) => durable("durable-record", DURABLE_SUBTREES.initiatives, status, id3),
    runRecord: (runId, ...segments) => durable("durable-record", DURABLE_SUBTREES.runs, runId, ...segments),
    artifact: (...segments) => durable("durable-record", DURABLE_SUBTREES.artifacts, ...segments)
  };
}
function detectProfile(cwd, activeRoot) {
  const d = discoverGuild(cwd);
  if (d.level === "workspace") {
    const own3 = path14.join(activeRoot, ".guild", DURABLE_SUBTREES.knowledge);
    return fs10.existsSync(own3) ? "hybrid" : "workspace-only";
  }
  return d.workspaceRoot ? "child" : "standalone";
}
function createGuildStorage(cwd = process.cwd(), opts = {}) {
  const activeRoot = path14.resolve(opts.activeRoot ?? discoverGuild(cwd).activeRoot);
  const roots = resolveStorageRoots({
    activeRoot,
    platform: opts.platform,
    env: opts.env,
    homedir: opts.homedir,
    tmpdir: opts.tmpdir
  });
  const guildDir = roots.durable;
  const rootId = guildRootId(activeRoot);
  const profile = opts.profile ?? detectProfile(cwd, activeRoot);
  const external = (cls, base, ...segments) => {
    assertSafeSegments(segments);
    const abs = path14.join(base, ...segments);
    assertClassPlacement(cls, abs, guildDir);
    return abs;
  };
  const project = profile === "workspace-only" ? void 0 : scopedPaths(guildDir, "project", POLICY_CONFIG_FILES.project);
  const workspace = profile === "workspace-only" || profile === "hybrid" ? scopedPaths(guildDir, "workspace", POLICY_CONFIG_FILES.workspace) : void 0;
  const activeScope = project ?? workspace;
  const runtimeBase = path14.join(roots.state, "roots", rootId);
  const cacheBase = guildRootCacheBase(roots, rootId);
  const tempBase = path14.join(roots.temp, rootId);
  const storage = {
    activeRoot,
    rootId,
    profile,
    root: roots,
    project,
    workspace,
    definition: (...segments) => activeScope.definitions(...segments),
    runtime: (...segments) => external("runtime", runtimeBase, ...segments),
    cache: (...segments) => external("cache", cacheBase, ...segments),
    worktree: (runId, laneId2) => {
      assertSafeSegments([runId, laneId2]);
      return external("managed-resource", roots.worktrees, rootId, runId, laneId2);
    },
    temporary: (runId, ...segments) => {
      if (runId === void 0) return external("temporary", tempBase, "session", ...segments);
      assertSafeSegments([runId]);
      return external("temporary", tempBase, "runs", runId, ...segments);
    },
    ensureDir(absPath) {
      fs10.mkdirSync(absPath, { recursive: true });
      return absPath;
    },
    closeRun(runId) {
      assertSafeSegments([runId]);
      const removed = [];
      const preserved = [];
      for (const [dir, owningRoot] of [
        [storage.temporary(runId), tempBase],
        [external("runtime", runtimeBase, "runs", runId), runtimeBase]
      ]) {
        const gone = removeContainedTree(dir, owningRoot);
        if (gone) removed.push(dir);
      }
      const worktreeRoot = path14.join(roots.worktrees, rootId);
      const runWorktrees = path14.join(worktreeRoot, runId);
      if (isContainedRealDir(runWorktrees, worktreeRoot)) {
        for (const lane of readdirSafe(runWorktrees)) {
          const laneDir = path14.join(runWorktrees, lane);
          if (!isContainedRealDir(laneDir, runWorktrees)) {
            preserved.push({ path: laneDir, reason: "not a real directory Guild owns (symlink or special file)" });
            continue;
          }
          if (readdirSafe(laneDir).length > 0) {
            preserved.push({
              path: laneDir,
              reason: "non-empty managed worktree \u2014 reclaimed by the resource reaper, never by close"
            });
            continue;
          }
          if (removeContainedEmptyDir(laneDir, runWorktrees)) removed.push(laneDir);
          else preserved.push({ path: laneDir, reason: "became non-empty during close" });
        }
        removeContainedEmptyDir(runWorktrees, worktreeRoot);
      }
      return { runId, removed, preserved };
    }
  };
  return storage;
}
function inheritanceRoot(projectRoot) {
  const d = discoverGuild(projectRoot);
  if (d.level === "workspace" || d.workspaceRoot === null) return null;
  const ws = path14.resolve(d.workspaceRoot);
  if (ws === path14.resolve(projectRoot)) return null;
  return fs10.existsSync(createGuildStorage(ws, { activeRoot: ws, profile: "standalone" }).root.durable) ? ws : null;
}
var fs10, path14, POLICY_CONFIG_FILES;
var init_storage_layout = __esm({
  "src/domains/state/storage/storage-layout.ts"() {
    fs10 = __toESM(require("node:fs"));
    path14 = __toESM(require("node:path"));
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
    names = fs11.readdirSync(guildDir);
  } catch {
    return [];
  }
  return names.filter((n) => !n.startsWith(".") && !known.includes(n) && classifyV3Entry(n) === null).sort();
}
function wikiTypeMapPath(guildDir) {
  return path15.join(guildDir, "config", "wiki-types.json");
}
function readWikiTypeMap(guildDir) {
  try {
    const doc = JSON.parse(fs11.readFileSync(wikiTypeMapPath(guildDir), "utf8"));
    return Array.isArray(doc.folders) ? doc.folders.filter((f) => typeof f === "string") : [];
  } catch {
    return [];
  }
}
function unmappedWikiDirs(guildDir) {
  const wiki = path15.join(guildDir, "wiki");
  let entries = [];
  try {
    entries = fs11.readdirSync(wiki, { withFileTypes: true });
  } catch {
    return [];
  }
  const recorded = new Set(readWikiTypeMap(guildDir));
  return entries.filter((e) => e.isDirectory() && !e.name.startsWith(".") && !STANDARD_WIKI_DIRS.includes(e.name) && !recorded.has(e.name)).map((e) => e.name).sort();
}
var fs11, path15, LAYOUT_V3_TABLE, STANDARD_WIKI_DIRS, WIKI_TYPE_MAP_SCHEMA;
var init_layout_v3 = __esm({
  "src/domains/state/migrations/layout-v3.ts"() {
    fs11 = __toESM(require("node:fs"));
    path15 = __toESM(require("node:path"));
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
  return path16.relative(ctx.root, abs).split(path16.sep).join("/");
}
function readIfFile(abs) {
  const st = lstatSafe(abs);
  if (!st || !st.isFile()) return null;
  try {
    return fs12.readFileSync(abs, "utf8");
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
    const from = path16.join(src, name);
    const to = path16.join(dest, name);
    const st = lstatSafe(from);
    if (!st) continue;
    if (st.isDirectory()) copyMissing(from, to);
    else if (st.isFile() && !lstatSafe(to)) {
      fs12.mkdirSync(path16.dirname(to), { recursive: true });
      fs12.copyFileSync(from, to);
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
    if (lstatSafe(path16.join(guildDir, name))) errors.push(`${GUILD_DIR_NAME}/${name} is derived and still present`);
  }
  for (const name of ["loops", "workflows", LEGACY_VERSION_TREE]) {
    if (lstatSafe(path16.join(guildDir, name))) errors.push(`${GUILD_DIR_NAME}/${name}/ is retired and still present`);
  }
  if (!lstatSafe(path16.join(guildDir, "tools"))?.isDirectory()) errors.push(`${GUILD_DIR_NAME}/tools/ is missing`);
  for (const d of unmappedWikiDirs(guildDir)) errors.push(`wiki/${d}/ is neither a standard type folder nor in the type map`);
  if (policyBlockNames.length > 0) {
    let doc = {};
    try {
      doc = JSON.parse(fs12.readFileSync(path16.join(guildDir, "settings.json"), "utf8"));
    } catch {
      doc = {};
    }
    for (const k of policyBlockNames) if (!(k in doc)) errors.push(`settings.json has no ${k} block`);
  }
  return errors;
}
var fs12, path16, unknownReport, LEGACY_LEFTOVERS_STEP, legacyIndexLeftovers, scaffoldPrune, RUN_SENTINELS, runIndex, toolsDir, wikiTypes, policyBlocks, validate, V3_STEPS;
var init_upgrade_steps_v3 = __esm({
  "src/domains/state/migrations/upgrade-steps-v3.ts"() {
    fs12 = __toESM(require("node:fs"));
    path16 = __toESM(require("node:path"));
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
          const abs = path16.join(ctx.guildDir, name);
          if (!lstatSafe(abs)) continue;
          const home = liveHome(ctx, name);
          found.push({ name, abs, home, live: home === null || hasEntries(home) });
        }
        if (found.length === 0) return { status: "skipped", detail: `no index, sqlite or hosts copy left under ${GUILD_DIR_NAME}`, paths: [] };
        const describe = found.map((f) => `${GUILD_DIR_NAME}/${f.name} (${f.home === null ? "retired" : f.live ? "cache root holds the live data" : "moved to the cache root first"})`).join(", ");
        const paths2 = found.map((f) => rel(ctx, f.abs));
        if (ctx.dryRun) return { status: "completed", detail: `would remove after confirmation: ${describe}`, paths: paths2 };
        if (!(ctx.confirmed ?? []).includes(LEGACY_LEFTOVERS_STEP)) {
          return {
            status: "blocked_confirm",
            detail: `derived copies still under .guild: ${describe}`,
            paths: paths2,
            question: `${LEGACY_LEFTOVERS_STEP} will remove ${describe}. These are rebuildable caches. Confirm with: guild config migrate --mode=migrate --confirm=${LEGACY_LEFTOVERS_STEP}`
          };
        }
        for (const f of found) {
          const st = lstatSafe(f.abs);
          if (st?.isDirectory()) {
            if (f.home !== null && !f.live) copyMissing(f.abs, f.home);
            removeContainedTree(f.abs, ctx.guildDir);
          } else {
            fs12.rmSync(f.abs, { force: true });
          }
        }
        return { status: "completed", detail: `removed ${describe}`, paths: paths2 };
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
          const abs = path16.join(ctx.guildDir, ...sub);
          if (!isContainedRealDir(abs, ctx.guildDir)) continue;
          if (readdirSafe(abs).length > 0) {
            kept.push(`${rel(ctx, abs)} (not empty)`);
            continue;
          }
          if (!ctx.dryRun) removeContainedEmptyDir(abs, ctx.guildDir);
          removed.push(rel(ctx, abs));
        }
        const recall = path16.join(ctx.guildDir, "memory", "recall-index.json");
        const text = readIfFile(recall);
        if (text !== null) {
          if (isRecallStub(text)) {
            if (!ctx.dryRun) fs12.rmSync(recall, { force: true });
            removed.push(rel(ctx, recall));
          } else kept.push(`${rel(ctx, recall)} (edited)`);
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
        const sentinels = RUN_SENTINELS.map((r) => path16.join(ctx.guildDir, r)).filter((abs) => lstatSafe(abs)?.isFile());
        const provider = ctx.runIndex;
        const pending = provider ? provider.pending(ctx.root) : [];
        if (sentinels.length === 0 && pending.length === 0) {
          return { status: "skipped", detail: provider ? "run index matches the run files; no sentinel" : "no run index provider; no sentinel", paths: [] };
        }
        const paths2 = sentinels.map((abs) => rel(ctx, abs));
        if (ctx.dryRun) {
          return { status: "completed", detail: `would index ${pending.length} run(s) and remove ${sentinels.length} sentinel(s)`, paths: paths2 };
        }
        const result2 = provider ? provider.rebuild(ctx.root) : { written: [], legacy: [] };
        for (const abs of sentinels) fs12.rmSync(abs, { force: true });
        return {
          status: "completed",
          detail: `indexed ${result2.written.length} run(s), ${result2.legacy.length} record-less run(s) classed legacy, removed ${sentinels.length} sentinel(s); run files not rewritten`,
          paths: paths2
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
        const abs = path16.join(ctx.guildDir, "tools");
        if (lstatSafe(abs)?.isDirectory()) return { status: "skipped", detail: "tools/ exists", paths: [] };
        if (!ctx.dryRun) fs12.mkdirSync(abs, { recursive: true });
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
          fs12.mkdirSync(path16.dirname(file), { recursive: true });
          fs12.writeFileSync(file, `${JSON.stringify({ schema_version: WIKI_TYPE_MAP_SCHEMA, folders }, null, 2)}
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
        const file = path16.join(ctx.guildDir, "settings.json");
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
          fs12.writeFileSync(file, `${JSON.stringify(next, null, 2)}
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
  const rel3 = relToGuild.split(path17.sep).join("/");
  return DERIVED_PATTERNS.some((re) => re.test(rel3)) ? "derived" : "durable";
}
function rel2(ctx, abs) {
  return path17.relative(ctx.root, abs).split(path17.sep).join("/");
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
    return fs13.readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}
function writeFile(ctx, abs, text) {
  if (ctx.dryRun) return;
  fs13.mkdirSync(path17.dirname(abs), { recursive: true });
  fs13.writeFileSync(abs, text, "utf8");
}
function sha256(text) {
  return crypto4.createHash("sha256").update(text).digest("hex");
}
function filesUnder(dir, out = []) {
  for (const name of readdirSafe(dir)) {
    const abs = path17.join(dir, name);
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
      const wasNonEmptyMapping = isPlainObject3(item) && Object.keys(item).length > 0;
      const next = expectedAfterStrip(item, cfg);
      if (wasNonEmptyMapping && isPlainObject3(next) && Object.keys(next).length === 0) continue;
      out2.push(next);
    }
    return out2;
  }
  if (!isPlainObject3(node)) return node;
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (isIdentityEntry(key, void 0, value, cfg)) continue;
    out[key] = expectedAfterStrip(value, cfg);
  }
  return out;
}
function isPlainObject3(v) {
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
  if (isPlainObject3(a) || isPlainObject3(b)) {
    if (!isPlainObject3(a) || !isPlainObject3(b)) return false;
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
  const hash3 = rawValue.search(/[ \t]#/);
  if (hash3 >= 0) return { value: rawValue.slice(0, hash3).trim(), comment: rawValue.slice(hash3 + 1).trim() };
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
  const yaml3 = loadYamlApi();
  let doc;
  try {
    doc = yaml3.load(text);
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
    after = yaml3.load(next);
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
var crypto4, fs13, path17, KNOWLEDGE_PREFIX, DERIVED_PATTERNS, v1Content, settingsPolicySplit, PINNED_KEYS, TIMESTAMP_RE, BLOCK_SCALAR, MAP_ENTRY, ktd22Strip, CACHE_TARGETS, cachesOut, TERMINAL_STATUSES, closedRunReceipts, currentRunIdRetire, LEGACY_VERSION_TREE, skillVersionsDelete, AUTHORED_REGISTRIES, DERIVED_REGISTRIES, registryYamlRetire, RETIRED_TREES_STEP, RETIRED_TREES, v3RetiredTrees, glossaryCreate, UPGRADE_STEPS, UPGRADE_STEP_IDS;
var init_upgrade_steps = __esm({
  "src/domains/state/migrations/upgrade-steps.ts"() {
    crypto4 = __toESM(require("node:crypto"));
    fs13 = __toESM(require("node:fs"));
    path17 = __toESM(require("node:path"));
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
        const legacy = readIfFile2(path17.join(ctx.guildDir, "settings.json"));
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
          const canonical2 = cfg.canonicalPolicyKey(key);
          if (!cfg.isPolicyKey(canonical2)) {
            dropped += 1;
            continue;
          }
          if (cfg.findHostIdentity(canonical2, value) !== null) {
            dropped += 1;
            continue;
          }
          setByPath(policy, canonical2, value);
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
        const roots = ["initiatives", "team", "teams"].map((d) => path17.join(ctx.guildDir, d));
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
          const abs = path17.join(ctx.guildDir, name);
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
            fs13.rmSync(abs, { force: true });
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
        const runsDir = path17.join(ctx.guildDir, "runs");
        if (!isContainedRealDir(runsDir, ctx.guildDir)) {
          return { status: "skipped", detail: `no ${GUILD_DIR_NAME}/runs tree`, paths: [] };
        }
        const written = [];
        let open = 0;
        for (const name of readdirSafe(runsDir)) {
          if (name.startsWith("_")) continue;
          const runDir4 = path17.join(runsDir, name);
          if (!isContainedRealDir(runDir4, ctx.guildDir)) continue;
          const receipt = path17.join(runDir4, "receipt.json");
          if (lstatSafe(receipt)) continue;
          const runYaml = readIfFile2(path17.join(runDir4, "run.yaml"));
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
        const abs = path17.join(ctx.guildDir, "current-run-id");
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
        if (!ctx.dryRun) fs13.rmSync(abs, { force: true });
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
        const dir = path17.join(ctx.guildDir, LEGACY_VERSION_TREE);
        if (!isContainedRealDir(dir, ctx.guildDir)) {
          return { status: "skipped", detail: `no leftover ${LEGACY_VERSION_TREE} tree`, paths: [] };
        }
        const snapshots = filesUnder(dir);
        if (snapshots.length === 0) {
          if (!ctx.dryRun) removeContainedTree(dir, ctx.guildDir);
          return { status: "completed", detail: `removed the empty ${LEGACY_VERSION_TREE} tree`, paths: [rel2(ctx, dir)] };
        }
        const live = /* @__PURE__ */ new Set();
        const skillsDir = path17.join(ctx.guildDir, "skills");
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
        for (const relPath3 of DERIVED_REGISTRIES) {
          const abs = path17.join(ctx.guildDir, relPath3);
          if (!lstatSafe(abs)) continue;
          if (classifyPath(relPath3) !== "derived") continue;
          if (!ctx.dryRun) fs13.rmSync(abs, { force: true });
          changed.push(rel2(ctx, abs));
        }
        for (const relPath3 of AUTHORED_REGISTRIES) {
          const abs = path17.join(ctx.guildDir, relPath3);
          const text = readIfFile2(abs);
          if (text === null) continue;
          const target = path17.join(ctx.guildDir, "artifacts", "legacy", relPath3.replace("/", "-"));
          if (lstatSafe(target)) {
            if (readIfFile2(target) !== text) {
              return {
                status: "blocked_confirm",
                detail: `${GUILD_DIR_NAME}/${relPath3} differs from its preserved copy ${rel2(ctx, target)}`,
                paths: [rel2(ctx, abs), rel2(ctx, target)],
                question: `registry-yaml-retire found ${GUILD_DIR_NAME}/${relPath3} and a different preserved copy at ${rel2(ctx, target)}. Keep which one?`
              };
            }
            if (!ctx.dryRun) fs13.rmSync(abs, { force: true });
            changed.push(`${rel2(ctx, abs)} (already preserved at ${rel2(ctx, target)})`);
            continue;
          }
          writeFile(ctx, target, text);
          if (!ctx.dryRun) fs13.rmSync(abs, { force: true });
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
        const trees = RETIRED_TREES.map((t) => ({ name: t, abs: path17.join(ctx.guildDir, t) })).filter((t) => lstatSafe(t.abs));
        if (trees.length === 0) return { status: "skipped", detail: "no retired tree left", paths: [] };
        const live = /* @__PURE__ */ new Set();
        const skillsDir = path17.join(ctx.guildDir, "skills");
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
            const relPath3 = path17.relative(t.abs, abs).split(path17.sep).join("-");
            const to = path17.join(ctx.guildDir, "artifacts", "legacy", `${t.name}-${relPath3}`);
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
    const m = /^btime\s+(\d+)\s*$/m.exec(fs14.readFileSync("/proc/stat", "utf8"));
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
var import_node_child_process, fs14, os2, START_TIME_TOLERANCE_MS, PROCESS_STARTED_AT, linuxBootTimeMs, linuxStartProvider, psStartProvider, windowsStartProvider, unknownStartProvider;
var init_process_liveness = __esm({
  "src/domains/state/io/process-liveness.ts"() {
    import_node_child_process = require("node:child_process");
    fs14 = __toESM(require("node:fs"));
    os2 = __toESM(require("node:os"));
    START_TIME_TOLERANCE_MS = 2e3;
    PROCESS_STARTED_AT = Math.round(Date.now() - process.uptime() * 1e3);
    linuxStartProvider = {
      platform: "linux",
      probe(pid) {
        let stat;
        try {
          stat = fs14.readFileSync(`/proc/${pid}/stat`, "utf8");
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
function stableLockPath(runDir4) {
  return (0, import_node_path.join)(runDir4, "logs", ".lock");
}
function exclusionSentinelPath(runDir4) {
  return (0, import_node_path.join)(runDir4, "logs", ".lock.exclusion");
}
function breakFilePath(exclusionPath) {
  return `${exclusionPath}.break`;
}
function clearLockCommand(exclusionPath) {
  return `guild run-lock clear ${JSON.stringify(exclusionPath)}`;
}
function initStableLockfile(runDir4) {
  const path50 = stableLockPath(runDir4);
  (0, import_node_fs.mkdirSync)((0, import_node_path.dirname)(path50), { recursive: true });
  if ((0, import_node_fs.existsSync)(path50)) return;
  try {
    (0, import_node_fs.closeSync)((0, import_node_fs.openSync)(path50, "wx"));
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
    token: crypto5.randomBytes(12).toString("hex")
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
function readLockHolder(path50) {
  let text;
  try {
    text = (0, import_node_fs.readFileSync)(path50, "utf8");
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
function createWithIdentity(path50, holder, faults) {
  (0, import_node_fs.mkdirSync)((0, import_node_path.dirname)(path50), { recursive: true });
  const body = JSON.stringify(holder) + "\n";
  const tmp = `${path50}.${holder.pid}.${holder.token}.tmp`;
  const fd = (0, import_node_fs.openSync)(tmp, "wx", 384);
  try {
    (0, import_node_fs.writeSync)(fd, body);
  } finally {
    (0, import_node_fs.closeSync)(fd);
  }
  try {
    (faults?.link ?? import_node_fs.linkSync)(tmp, path50);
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
    fd2 = (0, import_node_fs.openSync)(path50, "wx", 384);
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
function removeIfToken(path50, token) {
  const read = readLockHolder(path50);
  if (read.state !== "held" || read.holder.token !== token) return false;
  try {
    (0, import_node_fs.unlinkSync)(path50);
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
function breakDeadHolder(path50, dead, state) {
  const breakPath = breakFilePath(path50);
  const me = newHolder();
  if (!createWithIdentity(breakPath, me, state.faults)) {
    const b = readLockHolder(breakPath);
    if (b.state === "absent") return { kind: "retry" };
    if (b.state === "no-identity") return { kind: "wait", reason: "stuck-breaker", holder: null };
    return judge(state, b.holder) === "alive" ? { kind: "wait", reason: "live-breaker", holder: b.holder } : { kind: "wait", reason: "stuck-breaker", holder: b.holder };
  }
  try {
    state.faults?.whileBreakHeld?.();
    const again = readLockHolder(path50);
    if (again.state === "held" && again.holder.token === dead.token) {
      try {
        (0, import_node_fs.unlinkSync)(path50);
      } catch (err) {
        if (err.code !== "ENOENT") throw err;
      }
    }
  } finally {
    removeIfToken(breakPath, me.token);
  }
  return { kind: "retry" };
}
function attemptOnce(path50, state) {
  const me = newHolder();
  if (createWithIdentity(path50, me, state.faults)) return { kind: "held", handle: { path: path50, holder: me } };
  const read = readLockHolder(path50);
  if (read.state === "absent") return { kind: "retry" };
  if (read.state === "no-identity") return { kind: "wait", reason: "no-identity", holder: null };
  const verdict = judge(state, read.holder);
  if (verdict === "alive") return { kind: "wait", reason: "live-holder", holder: read.holder };
  if (verdict === "unknown") return { kind: "wait", reason: unknownReason(read.holder), holder: read.holder };
  state.faults?.afterDeadHolderSeen?.(read.holder);
  return breakDeadHolder(path50, read.holder, state);
}
function plan(opts) {
  return {
    state: { liveness: opts.liveness ?? ((h) => holderLiveness(h)), faults: opts.faults, aliveSeen: /* @__PURE__ */ new Map() },
    timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    backoff: opts.backoffMs ?? DEFAULT_BACKOFF_MS
  };
}
function timeoutError(path50, timeoutMs, last) {
  const reported = REPORTED_LOCK_REASONS.includes(last.reason);
  return new StableLockTimeoutError(path50, timeoutMs, last.reason, last.holder, reported ? clearLockCommand(path50) : null);
}
function sleepSyncMs(ms) {
  Atomics.wait(SLEEP_CELL, 0, 0, ms);
}
function acquireExclusion(path50, opts = {}) {
  const { state, timeoutMs, backoff } = plan(opts);
  const start = Date.now();
  let attempt = 0;
  let retries = 0;
  for (; ; ) {
    const r = attemptOnce(path50, state);
    if (r.kind === "held") return r.handle;
    if (r.kind === "retry" && ++retries <= MAX_IMMEDIATE_RETRIES) continue;
    const last = r.kind === "wait" ? r : { kind: "wait", reason: "live-holder", holder: null };
    if (Date.now() - start >= timeoutMs) throw timeoutError(path50, timeoutMs, last);
    sleepSyncMs(backoff[Math.min(attempt, backoff.length - 1)]);
    attempt += 1;
    retries = 0;
  }
}
function holdsExclusionSync(path50) {
  return (HELD_SYNC.get(path50) ?? 0) > 0;
}
function withExclusion(path50, fn, opts = {}) {
  const depth = HELD_SYNC.get(path50) ?? 0;
  if (depth > 0) {
    HELD_SYNC.set(path50, depth + 1);
    try {
      return fn();
    } finally {
      HELD_SYNC.set(path50, depth);
    }
  }
  const handle = acquireExclusion(path50, opts);
  HELD_SYNC.set(path50, 1);
  try {
    return fn();
  } finally {
    HELD_SYNC.delete(path50);
    releaseExclusion(handle);
  }
}
function withStableLock(runDir4, fn, opts = {}) {
  initStableLockfile(runDir4);
  return withExclusion(exclusionSentinelPath(runDir4), fn, opts);
}
var crypto5, import_node_fs, import_node_path, LOCK_HOLDER_SCHEMA, REPORTED_LOCK_REASONS, StableLockTimeoutError, DEFAULT_BACKOFF_MS, DEFAULT_TIMEOUT_MS, ALIVE_CACHE_MS, LINK_UNSUPPORTED, MAX_IMMEDIATE_RETRIES, SLEEP_CELL, HELD_SYNC;
var init_stable_lock = __esm({
  "src/domains/state/storage/stable-lock.ts"() {
    crypto5 = __toESM(require("node:crypto"));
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
      constructor(path50, timeoutMs, reason, holder, clearCommand) {
        super(
          `v1.4-lock: timed out waiting for ${path50} (${timeoutMs}ms): ${describeReason(reason, holder)}` + (clearCommand ? ` Reported, not cleared automatically. Once no process holds it, run: ${clearCommand}` : "")
        );
        this.path = path50;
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
function closeMayWrite(runDir4, rel3) {
  return (CLOSE_WRITES.get(path18.resolve(runDir4)) ?? 0) > 0 && (rel3 === RUN_CLOSE_RECORD_FILE || WRITES_ALLOWED_AFTER_CLOSE.has(rel3));
}
function runOfTarget(target) {
  const m = RUN_TARGET.exec(path18.resolve(target));
  if (m === null) return null;
  return { run_dir: m[1], run_id: m[2], rel: (m[3] ?? "").split(path18.sep).join("/") };
}
function guardRunWrite(target, change) {
  const run = runOfTarget(target);
  if (run === null || !fs15.existsSync(run.run_dir)) return change();
  const check = () => {
    if (!closeMayWrite(run.run_dir, run.rel) && fs15.existsSync(path18.join(run.run_dir, RUN_CLOSE_RECORD_FILE))) {
      throw new RunClosedError(run.run_id);
    }
    return change();
  };
  if (holdsExclusionSync(exclusionSentinelPath(run.run_dir))) return check();
  return withStableLock(run.run_dir, check);
}
var fs15, path18, RUN_CLOSE_RECORD_FILE, WRITES_ALLOWED_AFTER_CLOSE, RunClosedError, RUN_TARGET, CLOSE_WRITES;
var init_run_write_guard = __esm({
  "src/domains/state/storage/run-write-guard.ts"() {
    fs15 = __toESM(require("node:fs"));
    path18 = __toESM(require("node:path"));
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
function runsRootDir(root) {
  return path19.join(durableGuildDir(root), "runs");
}
function runArchiveDir(root) {
  return path19.join(runsRootDir(root), RUN_ARCHIVE_DIR);
}
function isRunDir(dir) {
  try {
    const st = fs16.lstatSync(dir);
    return st.isDirectory() && !st.isSymbolicLink();
  } catch {
    return false;
  }
}
function locateRunDir(root, runId) {
  if (!RUN_ID.test(runId)) return null;
  const live = path19.join(runsRootDir(root), runId);
  if (isRunDir(live)) return { run_id: runId, dir: live, location: "live" };
  const archived = path19.join(runArchiveDir(root), runId);
  if (isRunDir(archived)) return { run_id: runId, dir: archived, location: "archived" };
  return null;
}
var fs16, path19, RUN_ARCHIVE_DIR, RUN_ID;
var init_run_locator = __esm({
  "src/domains/state/storage/run-locator.ts"() {
    fs16 = __toESM(require("node:fs"));
    path19 = __toESM(require("node:path"));
    init_storage_roots();
    RUN_ARCHIVE_DIR = "_archive";
    RUN_ID = /^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/;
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
function parseRunKind(raw) {
  if (raw === null) return null;
  try {
    const v = JSON.parse(raw);
    if (v["schema_version"] === "guild.run_kind.v1" && (v["kind"] === "v1" || v["kind"] === "v2") && Object.keys(v).length === 2) return v["kind"];
  } catch {
  }
  return "unreadable";
}
var path20, RUN_KIND_FILE, RUN_KIND_V2_MANIFEST_RELPATH;
var init_run_kind = __esm({
  "src/domains/state/storage/run-kind.ts"() {
    path20 = __toESM(require("node:path"));
    init_kernel();
    RUN_KIND_FILE = "run-kind.json";
    RUN_KIND_V2_MANIFEST_RELPATH = path20.join("lineage", "logical-run.json");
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
  return path21.join(root, ".guild", "storage-layout.json");
}
function detectLayout(cwd = process.cwd()) {
  const root = resolveGuildRoot(cwd);
  const marker = markerPath(root);
  if (!fs17.existsSync(path21.join(root, ".guild"))) {
    return { state: "absent", version: null, root, marker };
  }
  let version = null;
  try {
    const parsed = JSON.parse(fs17.readFileSync(marker, "utf8"));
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
    const candidates = [
      path21.join(__dirname, "upgrade-chain.js"),
      // Source tree: the cold half is a runtime entry (it composes config and lifecycle).
      path21.join(__dirname, "..", "..", "..", "runtime", "cli", "upgrade-chain")
    ];
    const spec = candidates.find((c) => fs17.existsSync(c) || fs17.existsSync(`${c}.ts`)) ?? candidates[1];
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
var fs17, path21, CURRENT_LAYOUT_VERSION, upgradeChunk;
var init_ensure_storage_layout = __esm({
  "src/domains/state/storage/ensure-storage-layout.ts"() {
    fs17 = __toESM(require("node:fs"));
    path21 = __toESM(require("node:path"));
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
      for (const id3 of HOST_IDS) {
        out[id3] = deriveCapabilityRow(HOST_REGISTRY_ROWS[id3]);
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
      for (const id3 of HOST_IDS) {
        const row = HOST_REGISTRY_ROWS[id3];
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

// src/domains/security/policy/safe-object.ts
function isProtoPoisonKey(key) {
  return PROTO_POISON_KEYS.has(key);
}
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
var FIELD_SIZE_CAP_BYTES, TOKEN_SHAPE_PATTERNS, SENSITIVE_HOME_DIRS, REDACTABLE_FIELD_NAMES, REDACTABLE_FIELDS;
var init_redact_log = __esm({
  "src/domains/security/scrub/redact-log.ts"() {
    init_kernel();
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
var init_secrets = __esm({
  "src/domains/security/scrub/secrets.ts"() {
    init_redact_log();
  }
});

// src/domains/security/policy/config.ts
var init_config = __esm({
  "src/domains/security/policy/config.ts"() {
    init_state();
    init_state();
  }
});

// src/domains/security/events/events.ts
var SECURITY_EVENT_TYPES, KNOWN_GUILD_HOST_KINDS, KNOWN_GUILD_HOST_ID_SET;
var init_events = __esm({
  "src/domains/security/events/events.ts"() {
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
function isHandoffReceiptId(value) {
  if (typeof value !== "string" || !value.startsWith("handoff-sha256:")) return false;
  return SHA256_HEX.test(value.slice("handoff-sha256:".length));
}
function submittedHandoffDocument(value, rel3) {
  if (!rel3.endsWith("handoff.json") || typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value;
  const expected = ["acceptance_tests_passed", "claimed_changed_files", "receipt_id", "receipt_path", "schema_valid", "submitted_at"];
  const keys = Object.keys(record).sort();
  const receiptPath = typeof record.receipt_path === "string" ? record.receipt_path : "";
  const canonicalReceiptPath = /^\.guild\/runs\/[^/]+\/handoffs\/[^/]+\.md$/.test(receiptPath) || /^\.guild\/runs\/[^/]+\/task-cells\/[^/]+\/attempts\/[1-9]\d*\/instances\/[^/]+\/handoff-receipt\.md$/.test(receiptPath);
  return JSON.stringify(keys) === JSON.stringify(expected) && isHandoffReceiptId(record.receipt_id) && canonicalReceiptPath && typeof record.schema_valid === "boolean" && Array.isArray(record.claimed_changed_files) && record.claimed_changed_files.every((entry) => typeof entry === "string") && Array.isArray(record.acceptance_tests_passed) && record.acceptance_tests_passed.every((entry) => typeof entry === "string") && typeof record.submitted_at === "string" && Number.isFinite(Date.parse(record.submitted_at));
}
function recognizedHashDocument(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const schema = value.schema_version;
  return typeof schema === "string" && (HASH_BEARING_SCHEMAS.has(schema) || schema.startsWith("guild.trace."));
}
function approvedHashPath(schema, pathParts) {
  const pathKey = pathParts.join("/");
  if (schema === "guild.capability_run_start_snapshot.v1" || schema === "guild.capability_run_baseline.v1") {
    return (/* @__PURE__ */ new Set(["agents", "skills", "registries", "bound_root"])).has(pathKey);
  }
  if (schema === "guild.project_capability_profile.v1") {
    return (/* @__PURE__ */ new Set([
      "feedstock/codebase_map_hash",
      "feedstock/knowledge_graph_hash",
      "feedstock/roster_hash",
      "mutation_evidence/agents_tree_hash_before",
      "mutation_evidence/agents_tree_hash_after",
      "mutation_evidence/skills_tree_hash_before",
      "mutation_evidence/skills_tree_hash_after",
      "mutation_evidence/registry_hash_before",
      "mutation_evidence/registry_hash_after",
      "source_commit"
    ])).has(pathKey) || /^(?:coverage|candidates)\/.*\/(?:profile_hash|content_hash|sha256)$/.test(pathKey);
  }
  if (schema === "guild.receipt_record.v1") {
    return pathKey === "input_hash" || pathKey === "output_hash" || pathKey === "record_hash" || pathKey === "versions/source_version";
  }
  if (schema === "guild.compatibility_usage.v1") return pathKey === "content_hash";
  if (schema === "guild.transition_record.v1") return pathKey === "graph_hash" || pathParts.length === 2 && pathParts[0] === "digests";
  if (schema === "guild.gate_inputs.v1") return pathParts.length === 3 && pathParts[0] === "inputs" && pathParts[2] === "digest";
  if (schema === "guild.run_state.v1") {
    return pathParts.length === 4 && pathParts[0] === "lanes" && pathParts[2] === "inherited_from" && (pathParts[3] === "receipt_digest" || pathParts[3] === "plan_lane_digest");
  }
  if (schema === "guild.capability_substantive_operation.v1") {
    return (/* @__PURE__ */ new Set([
      "compatibility_payload_sha256",
      "assignment_sha256",
      "handoff_sha256",
      "handoff_receipt_sha256",
      "validation_sha256",
      "attempt_sha256",
      "acceptance_sha256",
      "projected_assignment_sha256",
      "projected_handoff_sha256",
      "projected_handoff_receipt_sha256",
      "projected_validation_sha256",
      "projected_attempt_sha256",
      "projected_acceptance_sha256"
    ])).has(pathKey);
  }
  if (schema === "guild.task_assignment.v2") {
    return (/* @__PURE__ */ new Set(["specialist_type_hash", "specialist_profile_hash", "context_bundle_hash", "host_capabilities_hash"])).has(pathKey);
  }
  if (schema === SUBMITTED_HANDOFF_SCHEMA || schema === "guild.handoff_validation.v1" || schema === "guild.handoff_acceptance.v1") {
    return pathKey === "receipt_id";
  }
  if (schema === "guild.session_context.v1") {
    return (/* @__PURE__ */ new Set([
      "execution_target/account_fingerprint",
      "execution_target/endpoint_fingerprint",
      "execution_target/org_fingerprint"
    ])).has(pathKey);
  }
  if (schema === "guild.activated_host_public_manifest.v1") {
    return pathKey === "manifest_sha256" || pathKey === "evidence_sha256";
  }
  if (schema === "guild.activated_host_public_evidence.v1") {
    return (/* @__PURE__ */ new Set([
      "public_evidence_sha256",
      "runtime_package/manifest_sha256",
      "runtime_package/producer_sha256",
      "runtime_package/tree_sha256",
      "runtime_package/install_surface_sha256",
      "host_executable/sha256",
      "host_activation/receipt_sha256",
      "host_activation/skill_sha256",
      "consumer_trees/website/content_tree_sha256",
      "consumer_trees/benchmark/content_tree_sha256"
    ])).has(pathKey) || /^host_executable\/companions\/[0-9]+\/sha256$/.test(pathKey);
  }
  if (schema === "guild.provenance.v1") {
    return pathParts.length === 2 && pathParts[0] === "artifacts" && SHA256_FIELDS.has(pathParts[1]);
  }
  return schema.startsWith("guild.trace.") && pathParts.length === 1 && SHA256_FIELDS.has(pathParts[0]);
}
function protectSchemaBoundSha256Occurrences(content, rel3) {
  const tokens2 = [];
  let tokenIndex = 0;
  const uniqueToken = () => {
    let token = `<GUILD-SHA256-${tokenIndex++}>`;
    while (content.includes(token)) token = `<GUILD-SHA256-${tokenIndex++}>`;
    return token;
  };
  const normalizedRel = rel3.split(/[\\/]/).join("/");
  const protectDocument = (documentContent) => {
    let parsed;
    try {
      parsed = JSON.parse(documentContent);
    } catch {
      return documentContent;
    }
    const schema = recognizedHashDocument(parsed) ? String(parsed.schema_version) : submittedHandoffDocument(parsed, normalizedRel) ? SUBMITTED_HANDOFF_SCHEMA : null;
    if (schema === null) return documentContent;
    const trailingNewline = documentContent.endsWith("\n");
    const body = trailingNewline ? documentContent.slice(0, -1) : documentContent;
    const compact = JSON.stringify(parsed);
    const pretty = JSON.stringify(parsed, null, 2);
    const indent = body === compact ? void 0 : body === pretty ? 2 : null;
    if (indent === null) return documentContent;
    const protect = (value, pathParts) => {
      if (Array.isArray(value)) {
        value.forEach((entry, index) => protect(entry, [...pathParts, String(index)]));
        return;
      }
      if (typeof value !== "object" || value === null) return;
      for (const [key, entry] of Object.entries(value)) {
        const childPath = [...pathParts, key];
        const approvedValue = SHA256_VALUE.test(String(entry)) || (schema === SUBMITTED_HANDOFF_SCHEMA || schema === "guild.handoff_validation.v1" || schema === "guild.handoff_acceptance.v1") && isHandoffReceiptId(entry) || schema === "guild.session_context.v1" && /^fp-[0-9a-f]{64}$/.test(String(entry)) || schema === "guild.project_capability_profile.v1" && childPath.join("/") === "source_commit" && /^[0-9a-f]{40}$/.test(String(entry));
        if (typeof entry === "string" && approvedValue && approvedHashPath(schema, childPath)) {
          const token = uniqueToken();
          tokens2.push({ value: entry, token });
          value[key] = token;
        } else {
          protect(entry, childPath);
        }
      }
    };
    protect(parsed, []);
    const serialized = JSON.stringify(parsed, null, indent === void 0 ? void 0 : indent);
    return `${serialized}${trailingNewline ? "\n" : ""}`;
  };
  if (normalizedRel.endsWith(".jsonl")) {
    return { content: content.split("\n").map((line) => line.trim().length === 0 ? line : protectDocument(line)).join("\n"), tokens: tokens2 };
  }
  if (normalizedRel.endsWith(".json")) return { content: protectDocument(content), tokens: tokens2 };
  if (normalizedRel.endsWith("handoff-receipt.md") || /(?:^|\/)handoffs\/[^/]+\.md$/.test(normalizedRel)) {
    const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(content);
    let frontmatter = null;
    try {
      const parsed = match ? parseYaml(match[1]) : null;
      frontmatter = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : null;
    } catch {
      frontmatter = null;
    }
    const host = frontmatter && typeof frontmatter.host === "object" && frontmatter.host !== null && !Array.isArray(frontmatter.host) ? frontmatter.host : null;
    const ids = frontmatter && typeof frontmatter.ids === "object" && frontmatter.ids !== null && !Array.isArray(frontmatter.ids) ? frontmatter.ids : null;
    const requiredArrays = ["changed_files", "evidence", "assumptions", "open_risks", "followups"];
    const frozenShape = frontmatter?.schema_version === "guild.handoff_receipt.v1" && host !== null && typeof host.selected === "string" && typeof host.degraded === "boolean" && (host.native_ref === null || typeof host.native_ref === "string") && (host.independence === "strong" || host.independence === "weak") && ids !== null && typeof ids.run_id === "string" && typeof ids.task_id === "string" && typeof ids.task_run_id === "string" && typeof frontmatter.specialist === "string" && typeof frontmatter.produced_at === "string" && requiredArrays.every((key) => Array.isArray(frontmatter?.[key]));
    if (frozenShape && match && frontmatter) {
      const approvedCounts = /* @__PURE__ */ new Map();
      for (const value of frontmatter.changed_files) {
        const entry = typeof value === "object" && value !== null && !Array.isArray(value) ? value : null;
        if (entry && typeof entry.path === "string" && ["created", "modified", "deleted", "renamed"].includes(String(entry.change)) && typeof entry.sha256_after === "string" && SHA256_VALUE.test(entry.sha256_after)) {
          approvedCounts.set(entry.sha256_after, (approvedCounts.get(entry.sha256_after) ?? 0) + 1);
        }
      }
      let protectedFrontmatter = match[0];
      for (const [value, approvedCount] of approvedCounts) {
        const totalCount = content.split(value).length - 1;
        if (totalCount !== approvedCount) continue;
        const token = uniqueToken();
        tokens2.push({ value, token });
        protectedFrontmatter = protectedFrontmatter.split(value).join(token);
      }
      return { content: `${protectedFrontmatter}${content.slice(match[0].length)}`, tokens: tokens2 };
    }
  }
  if (normalizedRel.endsWith("run.yaml")) {
    let document = null;
    try {
      const parsed = parseYaml(content);
      document = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : null;
    } catch {
      document = null;
    }
    const rawRef = document?.capability_start_snapshot_ref;
    const ref = typeof rawRef === "object" && rawRef !== null && !Array.isArray(rawRef) ? rawRef : null;
    const reviewedSnapshotPath = ref?.path === "capability/run-start-snapshot.json" || ref?.path === "run-start-snapshot.json";
    const reviewedHash = document?.schema_version === "guild.run.v1" && reviewedSnapshotPath && typeof ref?.sha256 === "string" && SHA256_VALUE.test(ref.sha256) ? ref.sha256 : null;
    if (reviewedHash && content.split(reviewedHash).length - 1 === 1) {
      const token = uniqueToken();
      tokens2.push({ value: reviewedHash, token });
      return { content: content.replace(reviewedHash, token), tokens: tokens2 };
    }
  }
  return { content, tokens: tokens2 };
}
function redact(content) {
  let opPaths = 0;
  let out = content.replace(OPERATOR_PATH_RE, () => {
    opPaths++;
    return WORKSPACE_ROOT_MARKER;
  });
  out = out.replace(TILDE_CLAUDE_PROJECT_RE, () => {
    opPaths++;
    return OPERATOR_MEMORY_ROOT_MARKER;
  });
  out = out.replace(PRIVATE_HOME_PATH_RE, () => {
    opPaths++;
    return PRIVATE_HOME_MARKER;
  });
  const secrets = [];
  const lines = out.split("\n");
  out = lines.map((line, i) => {
    let l = line;
    for (const [re, label] of SECRET_PATTERNS) {
      const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
      if (g.test(l)) {
        secrets.push({ category: label, line: i + 1 });
        l = l.replace(
          new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"),
          `<SECRET-REDACTED:${label}>`
        );
      }
    }
    return l;
  }).join("\n");
  return { out, opPaths, secrets };
}
function redactShareableFile(content, rel3) {
  const protectedValue = protectSchemaBoundSha256Occurrences(content, rel3);
  if (protectedValue.tokens.length === 0) return redact(content);
  const result2 = redact(protectedValue.content);
  let out = result2.out;
  for (const { value, token } of protectedValue.tokens) out = out.split(token).join(value);
  return { ...result2, out };
}
var OPERATOR_PATH_RE, WORKSPACE_ROOT_MARKER, TILDE_CLAUDE_PROJECT_RE, OPERATOR_MEMORY_ROOT_MARKER, PRIVATE_HOME_PATH_RE, PRIVATE_HOME_MARKER, SHA256_VALUE, SHA256_HEX, SHA256_FIELDS, HASH_BEARING_SCHEMAS, SUBMITTED_HANDOFF_SCHEMA;
var init_scrub_redact = __esm({
  "src/domains/security/scrub/scrub-redact.ts"() {
    init_secret_patterns();
    init_state();
    OPERATOR_PATH_RE = /\/Users\/[^/\s]+\/Projects\/[^/\s]+/g;
    WORKSPACE_ROOT_MARKER = "<workspace-root>";
    TILDE_CLAUDE_PROJECT_RE = /~\/\.claude\/projects\/-Users-[^/\s]+-Projects-[^/\s]+/g;
    OPERATOR_MEMORY_ROOT_MARKER = "<operator-memory-root>";
    PRIVATE_HOME_PATH_RE = /\/(?:Users|home)\/[A-Za-z0-9._-]+(?=[/\s"',:;)\]}]|$)/g;
    PRIVATE_HOME_MARKER = "<private-home>";
    SHA256_VALUE = /^(?:sha256:)?[0-9a-f]{64}$/;
    SHA256_HEX = /^[0-9a-f]{64}$/;
    SHA256_FIELDS = /* @__PURE__ */ new Set([
      "sha256",
      "content_tree_sha256",
      "evidence_sha256",
      "install_surface_sha256",
      "manifest_sha256",
      "public_evidence_sha256",
      "producer_sha256",
      "receipt_sha256",
      "skill_sha256",
      "tree_sha256",
      "transcript_sha256",
      "worker_command_sha256",
      "worker_result_sha256",
      "package_hash"
    ]);
    HASH_BEARING_SCHEMAS = /* @__PURE__ */ new Set([
      "guild.provenance.v1",
      "guild.activated_host_public_evidence.v1",
      "guild.activated_host_public_manifest.v1",
      "guild.capability_run_start_snapshot.v1",
      "guild.capability_run_baseline.v1",
      "guild.project_capability_profile.v1",
      "guild.receipt_record.v1",
      "guild.compatibility_usage.v1",
      "guild.capability_substantive_operation.v1",
      "guild.task_assignment.v2",
      "guild.handoff_validation.v1",
      "guild.handoff_acceptance.v1",
      "guild.session_context.v1",
      "guild.transition_record.v1",
      "guild.run_state.v1",
      "guild.gate_inputs.v1"
    ]);
    SUBMITTED_HANDOFF_SCHEMA = "guild.submitted_handoff.pointer.v1";
  }
});

// src/domains/security/policy/share-set.ts
var path22, SHARED_SCRUBBED_NAMES, CANONICAL_RUN_LOG, UNSHARED_RUN_CONTAINERS;
var init_share_set = __esm({
  "src/domains/security/policy/share-set.ts"() {
    path22 = __toESM(require("path"));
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
    CANONICAL_RUN_LOG = path22.join("logs", "v1.4-events.jsonl");
    UNSHARED_RUN_CONTAINERS = sealSet(["_failed-start", "_archive"], "UNSHARED_RUN_CONTAINERS");
  }
});

// src/domains/security/scrub/prose-scrub.ts
var PROSE_SECRET_LABELS, TOKEN_SHAPE_EXTRAS, PROSE_CREDENTIAL_PATTERNS, PROSE_WRITE_TOOLS;
var init_prose_scrub = __esm({
  "src/domains/security/scrub/prose-scrub.ts"() {
    init_kernel();
    init_state();
    init_secret_patterns();
    init_redact_log();
    init_share_set();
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
var init_scrubbed_write = __esm({
  "src/domains/security/scrub/scrubbed-write.ts"() {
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
function tokens(value) {
  return value.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}
function hits(value, roots, whole) {
  const flat = value.toLowerCase();
  return roots.some((r) => flat.includes(r)) || tokens(value).some((t) => whole.includes(t));
}
function classifyActionTokens(values) {
  const release = /* @__PURE__ */ new Set();
  const privileged = /* @__PURE__ */ new Set();
  for (const v of values) {
    if (typeof v !== "string") continue;
    if (hits(v, RELEASE_LIKE_ROOTS, RELEASE_LIKE_TOKENS)) release.add(v);
    if (hits(v, PRIVILEGED_ROOTS, PRIVILEGED_TOKENS)) privileged.add(v);
  }
  return { release: [...release].sort(), privileged: [...privileged].sort() };
}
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
  const abs = path23.resolve(p);
  try {
    return fs18.realpathSync(abs);
  } catch {
    const parent = path23.dirname(abs);
    return parent === abs ? abs : path23.join(realAbsolute(parent), path23.basename(abs));
  }
}
function interpreterPrefix(argv) {
  const first = argv[0];
  if (first === void 0 || !path23.isAbsolute(first)) return null;
  return path23.dirname(path23.dirname(realAbsolute(first)));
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
  for (const dir of (envVar("PATH") ?? "").split(path23.delimiter).filter(Boolean)) {
    const p = path23.join(dir, name);
    try {
      if ((fs18.statSync(p).mode & 73) !== 0) return p;
    } catch {
    }
  }
  return null;
}
function bubblewrapUsable() {
  if (bwrapUsable !== void 0) return bwrapUsable;
  const bin = process.platform === "linux" ? findOnPath("bwrap") : null;
  bwrapUsable = bin !== null && (0, import_node_child_process2.spawnSync)(bin, ["--unshare-all", "--die-with-parent", "--ro-bind", "/", "/", "true"], { stdio: "ignore", timeout: 1e4 }).status === 0;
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
var import_node_child_process2, fs18, path23, SEATBELT_BIN, DARWIN_RUNTIME_READ, seatbeltProvider, LINUX_RUNTIME_READ, bwrapUsable, bubblewrapProvider, HOST_SANDBOX_LAUNCHERS, SANDBOX_PROVIDERS;
var init_tool_sandbox = __esm({
  "src/domains/security/tools/tool-sandbox.ts"() {
    import_node_child_process2 = require("node:child_process");
    fs18 = __toESM(require("node:fs"));
    path23 = __toESM(require("node:path"));
    init_state();
    init_tool_approval();
    SEATBELT_BIN = "/usr/bin/sandbox-exec";
    DARWIN_RUNTIME_READ = ["/usr", "/bin", "/sbin", "/System", "/Library", "/private/etc", "/dev", "/opt/homebrew"];
    seatbeltProvider = Object.freeze({
      id: "seatbelt",
      available: () => process.platform === "darwin" && fs18.existsSync(SEATBELT_BIN),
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

// src/domains/config/native-config-parser.ts
var init_native_config_parser = __esm({
  "src/domains/config/native-config-parser.ts"() {
    init_security();
  }
});

// src/domains/config/settings/config-defaults.ts
var DEFAULT_ESCALATION_MARKERS, NON_INHERITABLE_KEYS, LOG_ROTATION_THRESHOLD_BYTES, SIDECAR_MAX_BYTES, CAPABILITY_RESOLVER_MODES, CAPABILITY_AUTO_CREATE_POLICIES, CAPABILITY_RESOLVER_MODE_AFTER_F7, CAPABILITY_RESOLVER_MODE_DEFAULT, DEFAULTS;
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
    SIDECAR_MAX_BYTES = 1024 * 1024;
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
      HOST_IDS.filter((id3) => HOST_REGISTRY_ROWS[id3].dispatch_selectable === true)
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
var path24, RUNS_DIR, PROFILE_LEAF, PROFILE_MAX_BYTES, EMPTY_REASONS, EMPTY_TEXT;
var init_candidate_surface = __esm({
  "src/domains/config/capability/candidate-surface.ts"() {
    init_state();
    path24 = __toESM(require("path"));
    init_project_capability_profile();
    RUNS_DIR = `${GUILD_DIR_NAME}/runs`;
    PROFILE_LEAF = path24.join("capability", "profile.json");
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
      HOST_IDS.filter((id3) => HOST_REGISTRY_ROWS[id3].dispatch_selectable === true)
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
function isPlainObject4(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function isLeaf(v) {
  if (!isPlainObject4(v)) return true;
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

// src/domains/telemetry/capture/receipt-journal-authority.ts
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
    written += fs23.writeSync(fd, buf, written, buf.length - written);
  }
}
function readAllSync(fd) {
  const size = fs23.fstatSync(fd).size;
  if (size === 0) return "";
  const buf = Buffer.allocUnsafe(size);
  let read = 0;
  while (read < size) {
    const n = fs23.readSync(fd, buf, read, size - read, read);
    if (n <= 0) break;
    read += n;
  }
  return buf.subarray(0, read).toString("utf8");
}
function realpathOrNull(target) {
  try {
    return (fs23.realpathSync.native ?? fs23.realpathSync)(target);
  } catch {
    return null;
  }
}
function readlinkOrNull(target) {
  try {
    return fs23.readlinkSync(target);
  } catch {
    return null;
  }
}
function canonicalJournalPath(journalPath) {
  let current = path32.resolve(journalPath);
  for (let hop = 0; hop < CANONICAL_PATH_MAX_LINK_HOPS; hop += 1) {
    const real = realpathOrNull(current);
    if (real !== null) return real;
    const link = readlinkOrNull(current);
    if (link !== null) {
      const next = path32.resolve(path32.dirname(current), link);
      if (next === current) return current;
      current = next;
      continue;
    }
    const parent = path32.dirname(current);
    if (parent === current) return current;
    return path32.join(canonicalJournalPath(parent), path32.basename(current));
  }
  return current;
}
function lstatOrNull2(target) {
  try {
    return fs23.lstatSync(target);
  } catch {
    return null;
  }
}
function resolveJournalIdentity(journalPath) {
  const refuse3 = (code, message) => ({
    ok: false,
    identity: null,
    failure: { code, message }
  });
  const canonical2 = canonicalJournalPath(journalPath);
  if (canonicalJournalPath(canonical2) !== canonical2) {
    return refuse3(
      "journal_identity_unstable",
      `journal path "${journalPath}" canonicalizes to "${canonical2}", which itself resolves further \u2014 the name is moving and cannot be bound to a lock`
    );
  }
  const stat = lstatOrNull2(canonical2);
  if (stat === null) {
    return { ok: true, identity: { path: canonical2, lock: `${canonical2}.lock`, device: null, inode: null, links: null }, failure: null };
  }
  if (stat.isSymbolicLink()) {
    return refuse3(
      "journal_identity_unstable",
      `a symlink appeared at the canonical journal name "${canonical2}" after it was resolved`
    );
  }
  if (!stat.isFile()) {
    return refuse3(
      "journal_identity_unstable",
      `canonical journal name "${canonical2}" does not name a regular file`
    );
  }
  if (stat.nlink > 1) {
    return refuse3(
      "journal_identity_ambiguous",
      `journal at "${canonical2}" is one physical file with ${stat.nlink} names (hard links) \u2014 a path-keyed lock cannot serialise writers that name it differently, so this operation is refused (remove the extra link, or give each producer its own journal)`
    );
  }
  return {
    ok: true,
    identity: { path: canonical2, lock: `${canonical2}.lock`, device: stat.dev, inode: stat.ino, links: stat.nlink },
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
function journalLockPath(paths2) {
  const resolved = resolveJournalIdentity(paths2.journal);
  if (!resolved.ok) throw new JournalIdentityError(resolved.failure);
  return resolved.identity.lock;
}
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
    return fs23.statSync(target);
  } catch {
    return null;
  }
}
function fstatOrNull(fd) {
  try {
    return fs23.fstatSync(fd);
  } catch {
    return null;
  }
}
function closeQuietly(fd) {
  try {
    fs23.closeSync(fd);
  } catch {
  }
}
function acquireJournalAuthority(journalPath, io = defaultJournalIo, lockOptions = {}, access = "read", checkpointPath = null) {
  const resolved = resolveJournalIdentity(journalPath);
  if (!resolved.ok) return { ok: false, authority: null, identity: null, failure: resolved.failure };
  const identity = resolved.identity;
  const acquisition = acquireJournalLockHeld(identity.lock, io, lockOptions);
  if (acquisition.failure !== null) return { ok: false, authority: null, identity, failure: acquisition.failure };
  const grant = acquisition.grant;
  const journalParent = path32.dirname(identity.path);
  const parentStat = statOrNull(journalParent);
  const parentDevice = parentStat !== null ? parentStat.dev : null;
  const parentInode = parentStat !== null ? parentStat.ino : null;
  const checkpointParentPath = checkpointPath === null ? null : canonicalJournalPath(path32.dirname(checkpointPath));
  const checkpointCanonical = checkpointParentPath === null || checkpointPath === null ? null : path32.join(checkpointParentPath, path32.basename(checkpointPath));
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
      fd = fs23.openSync(identity.path, JOURNAL_ACCESS_FLAGS[access]);
      writable = access !== "read";
    } catch {
      fd = null;
    }
    if (fd === null) {
      try {
        fd = fs23.openSync(identity.path, "r");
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
      fd = fs23.openSync(checkpointParent, "r");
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
      const parentNow = statOrNull(path32.dirname(identity.path));
      if (parentNow === null || parentNow.dev !== parentDevice || parentNow.ino !== parentInode) {
        return unstable(
          `the directory holding "${identity.path}" and its lock was replaced ${stage} \u2014 this writer's exclusion moved with the old directory and no longer covers this path`
        );
      }
    }
    if (grant.fd !== null) {
      const heldLock2 = fstatOrNull(grant.fd);
      if (heldLock2 === null || heldLock2.dev !== grant.device || heldLock2.ino !== grant.inode) {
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
      const parentNamedNow = canonicalJournalPath(path32.dirname(checkpointPath));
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
  const authority2 = {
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
  return { ok: true, authority: authority2, identity, failure: null };
}
var fs23, path32, UNPINNED_FD, JournalAuthorityDetachedError, ACTIVE_LOCK_PUBLICATION, defaultJournalIo, CANONICAL_PATH_MAX_LINK_HOPS, JournalIdentityError, JOURNAL_LOCK_MAX_ATTEMPTS, JOURNAL_LOCK_WAIT_MS, JOURNAL_ACCESS_FLAGS;
var init_receipt_journal_authority = __esm({
  "src/domains/telemetry/capture/receipt-journal-authority.ts"() {
    fs23 = __toESM(require("node:fs"));
    path32 = __toESM(require("node:path"));
    init_state();
    UNPINNED_FD = -1;
    JournalAuthorityDetachedError = class extends Error {
      failure;
      constructor(failure) {
        super(failure.message);
        this.name = "JournalAuthorityDetachedError";
        this.failure = failure;
      }
    };
    ACTIVE_LOCK_PUBLICATION = null;
    defaultJournalIo = {
      appendLine(journalPath, text, bound) {
        bound?.guard?.("immediately before the append syscall");
        if (bound && bound.writable && bound.fd >= 0) {
          writeAllSync(bound.fd, text);
          fs23.fsyncSync(bound.fd);
          return;
        }
        fs23.mkdirSync(path32.dirname(journalPath), { recursive: true });
        const fd = fs23.openSync(journalPath, "a");
        try {
          fs23.writeSync(fd, text, null, "utf8");
          fs23.fsyncSync(fd);
        } finally {
          fs23.closeSync(fd);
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
          return fs23.readFileSync(journalPath, "utf8");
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
          fs23.ftruncateSync(bound.fd, size);
          return;
        }
        fs23.truncateSync(journalPath, size);
      },
      // `mkdir` is the portable atomic test-and-set: it either creates the
      // directory or fails EEXIST, with no window in between. `open(O_CREAT|O_EXCL)`
      // has the same guarantee locally but is famously unreliable over NFS, and
      // Guild journals can live on a shared volume.
      acquireLock(lockPath2) {
        fs23.mkdirSync(path32.dirname(lockPath2), { recursive: true });
        try {
          fs23.mkdirSync(lockPath2);
        } catch (err) {
          if (err.code === "EEXIST") return false;
          throw err;
        }
        let fd = null;
        try {
          fd = fs23.openSync(lockPath2, "r");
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
          fs23.rmdirSync(lockPath2);
        } catch {
        }
      }
    };
    CANONICAL_PATH_MAX_LINK_HOPS = 32;
    JournalIdentityError = class extends Error {
      code;
      constructor(failure) {
        super(failure.message);
        this.name = "JournalIdentityError";
        this.code = failure.code;
      }
    };
    JOURNAL_LOCK_MAX_ATTEMPTS = 600;
    JOURNAL_LOCK_WAIT_MS = 20;
    JOURNAL_ACCESS_FLAGS = {
      append: "a+",
      truncate: "r+",
      read: "r"
    };
  }
});

// src/domains/telemetry/capture/receipt-journal.ts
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
function canonicalJson2(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson2).join(",")}]`;
  const obj = value;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson2(obj[k])}`).join(",")}}`;
}
function sha2562(text) {
  return `sha256:${crypto6.createHash("sha256").update(text, "utf8").digest("hex")}`;
}
function sealReceiptRecord(input) {
  const body = {
    ...makeReceiptInput(input),
    schema_version: "guild.receipt_record.v1",
    sequence: input.sequence
  };
  return { ...body, record_hash: sha2562(canonicalJson2(body)) };
}
function verifyReceiptRecord(record) {
  const { record_hash, ...body } = record;
  return typeof record_hash === "string" && sha2562(canonicalJson2(body)) === record_hash;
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
function appendReceipt(paths2, input, io = defaultJournalIo, lockOptions = {}, options = {}) {
  const invalid2 = validateInput(input);
  if (invalid2) return failed(input, "invalid_record", invalid2);
  const acquired = acquireJournalAuthority(paths2.journal, io, lockOptions, "append", paths2.checkpoint);
  if (!acquired.ok) return failed(input, acquired.failure.code, acquired.failure.message);
  const authority2 = acquired.authority;
  try {
    return appendLocked({ journal: authority2.identity.path, checkpoint: paths2.checkpoint }, input, io, authority2, options);
  } finally {
    authority2.release();
  }
}
function appendLocked(paths2, input, io, authority2, options) {
  const bound = authority2.bind(io);
  const scan = scanReceiptJournal(paths2.journal, bound);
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
  const beforeAppend = authority2.verify("before the append");
  if (beforeAppend) return failed(input, beforeAppend.code, beforeAppend.message);
  try {
    bound.appendLine(paths2.journal, `${JSON.stringify(record)}
`);
  } catch (err) {
    if (err instanceof JournalAuthorityDetachedError) {
      return failed(input, err.failure.code, err.failure.message);
    }
    return failed(input, "journal_append_failed", err instanceof Error ? err.message : String(err));
  }
  const afterAppend = authority2.adopt("after the append");
  if (afterAppend) return failed(input, afterAppend.code, afterAppend.message);
  const after = scanReceiptJournal(paths2.journal, bound);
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
  const beforeCheckpoint = authority2.verify("before the checkpoint replacement");
  if (beforeCheckpoint) return failed(input, beforeCheckpoint.code, beforeCheckpoint.message);
  try {
    bound.writeCheckpoint(paths2.checkpoint, `${JSON.stringify(checkpoint, null, 2)}
`);
  } catch (err) {
    if (err instanceof JournalAuthorityDetachedError) {
      return failed(input, err.failure.code, err.failure.message);
    }
    return failed(input, "checkpoint_write_failed", err instanceof Error ? err.message : String(err));
  }
  const persisted = readCheckpointState(paths2.checkpoint, io);
  if (persisted.state !== "present" || !checkpointsIdentical(persisted.checkpoint, checkpoint)) {
    return failed(
      input,
      "checkpoint_write_unverified",
      `checkpoint on disk reads "${persisted.state}" and does not match the checkpoint written for sequence ${record.sequence}`
    );
  }
  const beforeClaim = authority2.verify("before the durable claim");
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
var crypto6, RECEIPT_CONTRACT_VERSION, RECEIPT_DISPOSITIONS, OBSERVATION_STATES, RECEIPT_EVENT_NAMES, RECEIPT_OUTCOME_TYPES, REQUIRED_STRING_FIELDS;
var init_receipt_journal = __esm({
  "src/domains/telemetry/capture/receipt-journal.ts"() {
    crypto6 = __toESM(require("node:crypto"));
    init_receipt_journal_authority();
    RECEIPT_CONTRACT_VERSION = "guild.observability.v1";
    RECEIPT_DISPOSITIONS = Object.freeze([
      "succeeded",
      "refused",
      "unsupported",
      "failed",
      "degraded"
    ]);
    OBSERVATION_STATES = Object.freeze([
      "checked_clean",
      "not_applicable",
      "not_observed",
      "observation_failed"
    ]);
    RECEIPT_EVENT_NAMES = Object.freeze([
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
    RECEIPT_OUTCOME_TYPES = Object.freeze([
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
    REQUIRED_STRING_FIELDS = [
      "run_id",
      "operation_id",
      "correlation_id",
      "event_id",
      "input_hash",
      "recorded_at"
    ];
  }
});

// src/domains/telemetry/capture/receipt-reconcile.ts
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
  const authority2 = acquired.authority;
  try {
    return reconcileWithin(opts, io, null, authority2.identity.path, authority2);
  } finally {
    authority2.release();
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
function reconcileWithin(opts, io, denial, journalPath, authority2) {
  const journalIo = authority2 !== null ? authority2.bind(io) : io;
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
  const foreignRun = mergedAnalysis.run_ids.find((id3) => id3 !== opts.run_id);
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
  const lostAuthority = checkpoint_repair.requested && !denial && authority2 !== null ? authority2.verify("before the checkpoint repair") : null;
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
    const stillHeldToWrite = blockers.length === 0 && authority2 !== null ? authority2.verify("before the repair write") : null;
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
        const stillHeld = authority2 !== null ? authority2.verify("before the repair is reported verified") : null;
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
var INVALID_RECOVERY_REASONS, REPAIR_ACCESS_DENIALS, highest;
var init_receipt_reconcile = __esm({
  "src/domains/telemetry/capture/receipt-reconcile.ts"() {
    init_receipt_journal();
    init_receipt_journal_authority();
    INVALID_RECOVERY_REASONS = /* @__PURE__ */ new Set([
      "schema_invalid",
      "hash_mismatch",
      "foreign_run",
      "outside_declared_gap",
      "duplicate_sequence",
      "duplicate_event_id",
      "unknown_causation",
      "cause_not_before_effect"
    ]);
    REPAIR_ACCESS_DENIALS = /* @__PURE__ */ new Set([
      "repair_lock_unavailable",
      "repair_lock_failed",
      "repair_identity_ambiguous",
      "repair_identity_unstable"
    ]);
    highest = highestSequenceRecord;
  }
});

// src/domains/telemetry/trace/debug-bundle.ts
var DEBUG_BUNDLE_SECTION_KINDS;
var init_debug_bundle = __esm({
  "src/domains/telemetry/trace/debug-bundle.ts"() {
    init_receipt_journal();
    init_receipt_journal_authority();
    DEBUG_BUNDLE_SECTION_KINDS = Object.freeze([
      "capability_snapshot",
      "normalized_event",
      "policy_decision",
      "transport_attempt",
      "artifact",
      "conformance"
    ]);
  }
});

// src/domains/telemetry/capture/receipt-journal-conformance-evaluator.ts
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
function defineScenario(stableId2, title, eventName, preconditions, outcomeAssertions, evidenceAssertions) {
  const expected = MH06_EXPECTED_OUTCOMES[stableId2];
  return {
    stable_id: stableId2,
    category: MH06_CATEGORY,
    title,
    preconditions: [...preconditions],
    action_event: { name: eventName, input: {} },
    expected_typed_outcome: {
      type: expected.type,
      disposition: expected.disposition,
      assertions: [...outcomeAssertions]
    },
    evidence_requirements: [{ profile: MH06_EVIDENCE_PROFILE, assertions: [...evidenceAssertions] }],
    implementation_wave_owner: MH06_WAVE_OWNER
  };
}
function makeProbePaths(parent, name) {
  const dir = path33.join(parent, name);
  fs24.mkdirSync(dir, { recursive: true });
  return { dir, journal: path33.join(dir, JOURNAL_LEAF), checkpoint: path33.join(dir, CHECKPOINT_LEAF) };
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
function layDownSealedJournal(port, paths2, records, runId) {
  fs24.writeFileSync(paths2.journal, `${records.map((record) => JSON.stringify(record)).join("\n")}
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
  fs24.writeFileSync(paths2.checkpoint, `${JSON.stringify(checkpoint, null, 2)}
`, "utf8");
  const read = port.readCheckpointState(paths2.checkpoint);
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
  const paths2 = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-001"]);
  const appends = [1, 2, 3].map(
    (n) => port.appendReceipt(
      paths2,
      probeInput(identity, runId, {
        scenario_id: "MHRC-RCT-001",
        operation_id: `op-${n}`,
        correlation_id: `corr-op-${n}`,
        event_id: `evt-${n}`,
        causation_id: n === 1 ? null : `evt-${n - 1}`
      })
    )
  );
  const lockPath2 = port.journalLockPath(paths2);
  const lockFailure = port.acquireJournalLock(lockPath2, port.defaultJournalIo, {
    lock_max_attempts: 1,
    lock_wait_ms: 0
  });
  const contention = (() => {
    try {
      const attempted = port.appendReceipt(
        paths2,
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
      return { contended: attempted, underContention: port.scanReceiptJournal(paths2.journal) };
    } finally {
      if (lockFailure === null) port.releaseJournalLock(lockPath2, port.defaultJournalIo);
    }
  })();
  const contended = contention.contended;
  const scan = port.scanReceiptJournal(paths2.journal);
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
  const satisfied2 = sequences.length >= 3 && sequences[0] === 1 && strictlyIncreasing(sequences) && allDistinct(operations) && scan.duplicate_sequences.length === 0 && scan.regressing_sequences.length === 0 && scan.order_violations.length === 0 && scan.integrity === "intact" && scan.split_lineages.length === 0 && scan.run_ids.length === 1 && lockFailure === null && contended.disposition !== "succeeded" && contended.durable === false && contended.sequence === null && contended.failure !== null && contention.underContention.record_count === scan.record_count && causalOrder.every(
    (entry) => entry.causation_id === null || entry.cause_sequence !== null && entry.cause_sequence < entry.sequence
  );
  return { satisfied: satisfied2, observed };
}
function probeInterruptedAppend(port, workspace, identity, runId) {
  const paths2 = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-002"]);
  const prior = port.appendReceipt(
    paths2,
    probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-002",
      operation_id: "op-1",
      correlation_id: "corr-op-1",
      event_id: "evt-1"
    })
  );
  const interrupted = port.appendReceipt(
    paths2,
    probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-002",
      operation_id: "op-2",
      correlation_id: "corr-op-2",
      event_id: "evt-2",
      causation_id: "evt-1"
    }),
    tornAppendIo(port.defaultJournalIo, TORN_APPEND_CUT_BYTES)
  );
  const post = port.scanReceiptJournal(paths2.journal);
  const checkpoint = port.readCheckpointState(paths2.checkpoint);
  const subsequent = port.appendReceipt(
    paths2,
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
  const satisfied2 = prior.durable === true && interrupted.disposition !== "succeeded" && interrupted.durable === false && interrupted.sequence === null && interrupted.failure !== null && post.record_count === 1 && post.last_sequence === prior.sequence && post.rejected.length >= 1 && post.integrity !== "intact" && post.blocks_clean_close === true && checkpoint.state === "present" && checkpoint.checkpoint !== null && checkpoint.checkpoint.last_sequence === prior.sequence && checkpoint.checkpoint.record_count === 1 && subsequent.disposition !== "succeeded" && subsequent.durable === false;
  return { satisfied: satisfied2, observed };
}
function probeObservationLoss(port, workspace, identity, runId) {
  const paths2 = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-003"]);
  const absent = port.scanReceiptJournal(paths2.journal);
  const recorded = port.appendReceipt(
    paths2,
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
  const post = port.scanReceiptJournal(paths2.journal);
  const record = recorded.record;
  const observed = {
    ...evidenceBindings(identity, runId, "MHRC-RCT-003", {
      operation_id: recorded.operation_id,
      correlation_id: record === null ? "" : record.correlation_id,
      sequence: recorded.sequence === null ? 0 : recorded.sequence,
      record_hash: record === null ? "" : record.record_hash
    }),
    absent_journal: {
      integrity: absent.integrity,
      observation_state: absent.observation_state,
      blocks_clean_close: absent.blocks_clean_close,
      record_count: absent.record_count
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
  const satisfied2 = absent.observation_state === "not_observed" && absent.blocks_clean_close === true && recorded.durable === true && recorded.disposition !== "succeeded" && recorded.observation_state === "observation_failed" && recorded.blocks_dependent_completion === true && range !== null && Number.isInteger(range.from) && Number.isInteger(range.to) && range.from >= 1 && range.from <= range.to && post.observation_state === "observation_failed" && post.blocks_clean_close === true;
  return { satisfied: satisfied2, observed };
}
function probeSequenceGaps(port, workspace, identity, runId) {
  const paths2 = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-004"]);
  const seal = (sequence) => port.sealReceiptRecord({
    ...probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-004",
      operation_id: `op-${sequence}`,
      correlation_id: `corr-op-${sequence}`,
      event_id: `evt-${sequence}`
    }),
    sequence
  });
  layDownSealedJournal(port, paths2, [seal(1), seal(3), seal(5)], runId);
  const offered = seal(2);
  const out = port.reconcileReceiptJournal({
    journalPath: paths2.journal,
    checkpointPath: paths2.checkpoint,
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
  const satisfied2 = out.disposition === "degraded" && out.gaps.length >= 1 && out.gaps.every((gap) => Number.isInteger(gap.from) && Number.isInteger(gap.to) && gap.from <= gap.to) && out.gaps.every((gap) => gap.recovered === true || gap.observation_state === "not_observed") && out.recovered_sequences.length >= 1 && out.unresolved_sequences.length >= 1 && out.recovered_sequences.every((sequence) => out.unresolved_sequences.indexOf(sequence) === -1) && out.recovered_sequences.every((sequence) => inGap(sequence, true)) && out.unresolved_sequences.every((sequence) => inGap(sequence, false)) && out.rejected_recoveries.length === 0 && strictlyIncreasing(out.reconciled_order.map((entry) => entry.sequence)) && out.recovered_sequences.every(
    (sequence) => out.reconciled_order.some((entry) => entry.sequence === sequence)
  ) && recoveredIdentity !== null && recoveredIdentity.event_id === offeredIdentity.event_id && recoveredIdentity.sequence === offeredIdentity.sequence && recoveredIdentity.operation_id === offeredIdentity.operation_id && recoveredIdentity.correlation_id === offeredIdentity.correlation_id && out.checkpoint_before_state === "present" && out.checkpoint_before !== null && out.checkpoint_after.record_count > out.checkpoint_before.record_count && out.blocks_clean_close === true;
  return { satisfied: satisfied2, observed };
}
function probeDuplicateDelivery(port, workspace, identity, runId) {
  const paths2 = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-005"]);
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
  layDownSealedJournal(port, paths2, [first, second], runId);
  const out = port.reconcileReceiptJournal({
    journalPath: paths2.journal,
    checkpointPath: paths2.checkpoint,
    run_id: runId,
    producerCheckpoint: { last_sequence: 2, record_count: 2 },
    reconciled_at: PROBE_RECONCILED_AT
  });
  const mismatchPaths = makeProbePaths(paths2.dir, "payload-mismatch");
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
  const satisfied2 = out.disposition === "succeeded" && out.duplicates.length === 1 && out.duplicates.every(
    (group) => group.operation_id.length > 0 && group.payload_hash.length > 0 && group.event_ids.length >= 2 && allDistinct(group.event_ids) && group.event_ids.indexOf(group.authoritative_event_id) !== -1 && group.effects_applied === 1
  ) && out.authoritative_effect_count === 1 && out.conflicts.length === 0 && out.event_identity_conflicts.length === 0 && out.blocks_clean_close === false && mismatch.disposition !== "succeeded" && mismatch.conflicts.length >= 1 && mismatch.conflicts.every(
    (group) => group.reason === "payload_hash_mismatch" && group.payload_hashes.length >= 2 && allDistinct(group.payload_hashes)
  ) && mismatch.blocks_clean_close === true;
  return { satisfied: satisfied2, observed };
}
var fs24, path33, MH06_OWNER_KEY, MH06_SCENARIO_IDS, MH06_CATEGORY, MH06_EVIDENCE_PROFILE, MH06_EXPECTED_OUTCOMES, EVIDENCE_FRESHNESS_VERDICTS, EVIDENCE_IDENTITY_FIELDS, MH06_WAVE_OWNER, MH06_SCENARIOS, MH06_PRODUCTION_JOURNAL, MH06_REFUSAL_CONTROLS, MH06_SOURCE_VERSION, PROBE_RECORDED_AT, PROBE_RECONCILED_AT, TORN_APPEND_CUT_BYTES, PROBE_DIRS, JOURNAL_LEAF, CHECKPOINT_LEAF, CHECKPOINT_SCHEMA, PROBES;
var init_receipt_journal_conformance_evaluator = __esm({
  "src/domains/telemetry/capture/receipt-journal-conformance-evaluator.ts"() {
    fs24 = __toESM(require("node:fs"));
    path33 = __toESM(require("node:path"));
    init_receipt_journal();
    init_receipt_journal_authority();
    init_receipt_reconcile();
    MH06_OWNER_KEY = "W1/MH-06";
    MH06_SCENARIO_IDS = Object.freeze([
      "MHRC-RCT-001",
      "MHRC-RCT-002",
      "MHRC-RCT-003",
      "MHRC-RCT-004",
      "MHRC-RCT-005"
    ]);
    MH06_CATEGORY = "receipt_integrity";
    MH06_EVIDENCE_PROFILE = "E-RECEIPT";
    MH06_EXPECTED_OUTCOMES = Object.freeze({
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
    EVIDENCE_FRESHNESS_VERDICTS = Object.freeze(["fresh", "stale", "unknown"]);
    EVIDENCE_IDENTITY_FIELDS = Object.freeze([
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
    MH06_WAVE_OWNER = Object.freeze({ wave_id: "W1", work_item_id: "MH-06", key: MH06_OWNER_KEY });
    MH06_SCENARIOS = Object.freeze(freezeDeep([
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
    MH06_PRODUCTION_JOURNAL = Object.freeze({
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
    MH06_REFUSAL_CONTROLS = Object.freeze({
      callerSuppliedIds: "caller_supplied_scenario_ids",
      callerSuppliedResults: "caller_supplied_results",
      identityIncomplete: "evidence_identity_incomplete",
      evidenceBindingMissing: "evidence_binding_missing",
      journalRootUnusable: "journal_root_unusable"
    });
    MH06_SOURCE_VERSION = "guild.mh06.receipt-conformance.v1";
    PROBE_RECORDED_AT = "2026-01-01T00:00:00.000Z";
    PROBE_RECONCILED_AT = "2026-01-01T00:00:05.000Z";
    TORN_APPEND_CUT_BYTES = 40;
    PROBE_DIRS = Object.freeze({
      "MHRC-RCT-001": "rct001",
      "MHRC-RCT-002": "rct002",
      "MHRC-RCT-003": "rct003",
      "MHRC-RCT-004": "rct004",
      "MHRC-RCT-005": "rct005"
    });
    JOURNAL_LEAF = "journal-lines";
    CHECKPOINT_LEAF = "checkpoint-state";
    CHECKPOINT_SCHEMA = "guild.receipt_checkpoint.v1";
    PROBES = Object.freeze({
      "MHRC-RCT-001": probeAppendOrder,
      "MHRC-RCT-002": probeInterruptedAppend,
      "MHRC-RCT-003": probeObservationLoss,
      "MHRC-RCT-004": probeSequenceGaps,
      "MHRC-RCT-005": probeDuplicateDelivery
    });
  }
});

// src/domains/telemetry/capture/guild-trace-events.ts
function validateBase(ev) {
  if (typeof ev !== "object" || ev === null) {
    return { ok: false, reason: "event must be a non-null object" };
  }
  const e = ev;
  if (typeof e["schema_version"] !== "string" || e["schema_version"] === "") {
    return { ok: false, reason: "schema_version must be a non-empty string" };
  }
  if (!GUILD_TRACE_SCHEMA_VERSIONS.includes(e["schema_version"])) {
    return { ok: false, reason: `unknown schema_version: ${e["schema_version"]}` };
  }
  if (typeof e["ts"] !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(e["ts"])) {
    return { ok: false, reason: "ts must be an ISO-8601 timestamp string" };
  }
  if (typeof e["run_id"] !== "string" || e["run_id"] === "") {
    return { ok: false, reason: "run_id must be a non-empty string" };
  }
  if (typeof e["lane_id"] !== "string") {
    return { ok: false, reason: "lane_id must be a string (empty string for lead session)" };
  }
  return { ok: true };
}
function validateDispatchEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.dispatch.v1") {
    return { ok: false, reason: `wrong schema_version for dispatch: ${e["schema_version"]}` };
  }
  if (typeof e["specialist"] !== "string" || e["specialist"] === "") {
    return { ok: false, reason: "specialist must be a non-empty string" };
  }
  if (typeof e["phase"] !== "string" || e["phase"] === "") {
    return { ok: false, reason: "phase must be a non-empty string" };
  }
  if (typeof e["task_id"] !== "string" || e["task_id"] === "") {
    return { ok: false, reason: "task_id must be a non-empty string" };
  }
  if (!DISPATCH_BACKENDS.includes(e["backend"])) {
    return { ok: false, reason: `backend must be one of: ${DISPATCH_BACKENDS.join(", ")}` };
  }
  if (typeof e["backend_rung"] !== "number" || e["backend_rung"] < 0 || e["backend_rung"] > 4) {
    return { ok: false, reason: "backend_rung must be a number 0-4" };
  }
  if (typeof e["dispatched_at"] !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(e["dispatched_at"])) {
    return { ok: false, reason: "dispatched_at must be an ISO-8601 timestamp string" };
  }
  for (const optKey of ["attribution_specialist", "pane_id", "pane_target", "pane_backend"]) {
    if (e[optKey] === void 0) continue;
    if (typeof e[optKey] !== "string" || e[optKey] === "") {
      return { ok: false, reason: `${optKey}, when present, must be a non-empty string` };
    }
  }
  if (e["pane_backend"] !== void 0) {
    if (e["backend"] !== "unknown") {
      return {
        ok: false,
        reason: `pane_backend is only for a surface the backend enum cannot name; it must not accompany backend "${e["backend"]}"`
      };
    }
    if (e["backend_rung"] < 1) {
      return {
        ok: false,
        reason: "pane_backend marks a CONFIRMED dispatch, so backend_rung must be >= 1"
      };
    }
  }
  return { ok: true };
}
function validateRecallEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.recall.v1") {
    return { ok: false, reason: `wrong schema_version for recall: ${e["schema_version"]}` };
  }
  if (typeof e["query"] !== "string" || e["query"] === "") {
    return { ok: false, reason: "query must be a non-empty string" };
  }
  if (!RECALL_BRANCHES.includes(e["branch"])) {
    return { ok: false, reason: `branch must be one of: ${RECALL_BRANCHES.join(", ")}` };
  }
  if (typeof e["chunk_count"] !== "number" || e["chunk_count"] < 0) {
    return { ok: false, reason: "chunk_count must be a non-negative number" };
  }
  if (typeof e["duration_ms"] !== "number" || e["duration_ms"] < 0) {
    return { ok: false, reason: "duration_ms must be a non-negative number" };
  }
  if (typeof e["had_quarantine"] !== "boolean") {
    return { ok: false, reason: "had_quarantine must be a boolean" };
  }
  if (typeof e["cwd_redacted"] !== "string") {
    return { ok: false, reason: "cwd_redacted must be a string" };
  }
  return { ok: true };
}
function validateRecallDecisionEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.recall_decision.v1") {
    return { ok: false, reason: `wrong schema_version for recall_decision: ${e["schema_version"]}` };
  }
  if (typeof e["query_hash"] !== "string" || !/^[0-9a-f]{16}$/.test(e["query_hash"])) {
    return { ok: false, reason: "query_hash must be exactly 16 lowercase hex chars (sha256[:16])" };
  }
  if (typeof e["query_preview"] !== "string") {
    return { ok: false, reason: "query_preview must be a string (may be empty)" };
  }
  if (e["query_preview"].length > 60) {
    return { ok: false, reason: "query_preview must be <= 60 chars (no raw-query leak)" };
  }
  if (!RECALL_BRANCHES.includes(e["branch"])) {
    return { ok: false, reason: `branch must be one of: ${RECALL_BRANCHES.join(", ")}` };
  }
  if (typeof e["top_score"] !== "number" || e["top_score"] < 0 || !isFinite(e["top_score"])) {
    return { ok: false, reason: "top_score must be a finite number >= 0" };
  }
  if (typeof e["threshold"] !== "number" || e["threshold"] < 0 || !isFinite(e["threshold"])) {
    return { ok: false, reason: "threshold must be a finite number >= 0" };
  }
  if (typeof e["read_skip_fired"] !== "boolean") {
    return { ok: false, reason: "read_skip_fired must be a boolean" };
  }
  if (typeof e["chunk_count"] !== "number" || e["chunk_count"] < 0) {
    return { ok: false, reason: "chunk_count must be a non-negative number" };
  }
  if (typeof e["scored"] !== "boolean") {
    return { ok: false, reason: "scored must be a boolean" };
  }
  if (!LANE_OUTCOMES.includes(e["lane_outcome"])) {
    return { ok: false, reason: `lane_outcome must be one of: ${LANE_OUTCOMES.join(", ")}` };
  }
  return { ok: true };
}
function validateConfigResolutionEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.config_resolution.v1") {
    return { ok: false, reason: `wrong schema_version for config_resolution: ${e["schema_version"]}` };
  }
  if (typeof e["rigor"] !== "string" || e["rigor"] === "") {
    return { ok: false, reason: "rigor must be a non-empty string" };
  }
  if (typeof e["agent_mode"] !== "string" || e["agent_mode"] === "") {
    return { ok: false, reason: "agent_mode must be a non-empty string" };
  }
  if (typeof e["layers"] !== "object" || e["layers"] === null) {
    return { ok: false, reason: "layers must be an object" };
  }
  const layers = e["layers"];
  for (const boolKey of ["workspace", "workspace_local", "project", "project_local", "cli"]) {
    if (typeof layers[boolKey] !== "boolean") {
      return { ok: false, reason: `layers.${boolKey} must be a boolean` };
    }
  }
  if (layers["rigor"] !== null && typeof layers["rigor"] !== "string") {
    return { ok: false, reason: "layers.rigor must be a string or null" };
  }
  if (typeof e["duration_ms"] !== "number" || e["duration_ms"] < 0) {
    return { ok: false, reason: "duration_ms must be a non-negative number" };
  }
  if (typeof e["config_fingerprint"] !== "string" || e["config_fingerprint"] === "") {
    return { ok: false, reason: "config_fingerprint must be a non-empty string" };
  }
  return { ok: true };
}
function validateSecurityDecisionEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.security_decision.v1") {
    return { ok: false, reason: `wrong schema_version for security_decision: ${e["schema_version"]}` };
  }
  if (typeof e["tool_name"] !== "string" || e["tool_name"] === "") {
    return { ok: false, reason: "tool_name must be a non-empty string" };
  }
  if (!SECURITY_OUTCOMES.includes(e["decision"])) {
    return { ok: false, reason: `decision must be one of: ${SECURITY_OUTCOMES.join(", ")}` };
  }
  if (typeof e["bypass_mode"] !== "boolean") {
    return { ok: false, reason: "bypass_mode must be a boolean" };
  }
  if (typeof e["policy_forced"] !== "boolean") {
    return { ok: false, reason: "policy_forced must be a boolean" };
  }
  if (typeof e["autonomy_mode"] !== "string" || e["autonomy_mode"] === "") {
    return { ok: false, reason: "autonomy_mode must be a non-empty string" };
  }
  if (!["env", "file", "none"].includes(e["scope_source"])) {
    return { ok: false, reason: "scope_source must be 'env', 'file', or 'none'" };
  }
  return { ok: true };
}
function validateDegradationEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.degradation.v1") {
    return { ok: false, reason: `wrong schema_version for degradation: ${e["schema_version"]}` };
  }
  if (!DEGRADATION_SURFACES.includes(e["surface"])) {
    return { ok: false, reason: `surface must be one of: ${DEGRADATION_SURFACES.join(", ")}` };
  }
  if (typeof e["reason"] !== "string" || e["reason"] === "") {
    return { ok: false, reason: "reason must be a non-empty string" };
  }
  if (typeof e["attempted"] !== "string" || e["attempted"] === "") {
    return { ok: false, reason: "attempted must be a non-empty string" };
  }
  if (typeof e["fallback"] !== "string" || e["fallback"] === "") {
    return { ok: false, reason: "fallback must be a non-empty string" };
  }
  if (!["warn", "error"].includes(e["severity"])) {
    return { ok: false, reason: "severity must be 'warn' or 'error'" };
  }
  return { ok: true };
}
function validateModelInspectionEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.model_inspection.v1") {
    return { ok: false, reason: `wrong schema_version for model_inspection: ${e["schema_version"]}` };
  }
  for (const key of ["host_family", "host_surface", "identity_trust", "catalog_state", "actual_model", "independence"]) {
    if (typeof e[key] !== "string" || e[key] === "") {
      return { ok: false, reason: `${key} must be a non-empty string` };
    }
  }
  if (e["selection_model"] !== null && (typeof e["selection_model"] !== "string" || e["selection_model"] === "")) {
    return { ok: false, reason: "selection_model must be a non-empty string or null" };
  }
  if (typeof e["unknowns_count"] !== "number" || e["unknowns_count"] < 0 || !Number.isInteger(e["unknowns_count"])) {
    return { ok: false, reason: "unknowns_count must be a non-negative integer" };
  }
  return { ok: true };
}
function validateAnalysisTraceEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.analysis.v2") {
    return { ok: false, reason: `wrong schema_version for analysis trace: ${e["schema_version"]}` };
  }
  if (!ANALYSIS_EVENT_CLASSES.includes(e["event_class"])) {
    return { ok: false, reason: `unknown analysis event_class: ${e["event_class"]}` };
  }
  if (!["lead", "agent", "user", "tool", "system"].includes(e["actor_type"])) {
    return { ok: false, reason: "actor_type must be lead|agent|user|tool|system" };
  }
  if (typeof e["actor_id"] !== "string" || e["actor_id"] === "") {
    return { ok: false, reason: "actor_id must be a non-empty string" };
  }
  if (!["ok", "error", "denied", "incomplete", "unknown"].includes(e["status"])) {
    return { ok: false, reason: "status must be ok|error|denied|incomplete|unknown" };
  }
  const allowedKeys = /* @__PURE__ */ new Set([
    "schema_version",
    "ts",
    "run_id",
    "lane_id",
    "event_class",
    "actor_type",
    "actor_id",
    "status",
    "span_id",
    "parent_span_id",
    "phase",
    "task_id",
    "initiative_id",
    "run_scope",
    "prompt_hash",
    "payload_ref",
    "redaction",
    "duration_ms",
    "tokens",
    "config_snapshot_ref",
    "signature"
  ]);
  for (const key of Object.keys(e)) {
    if (!allowedKeys.has(key)) return { ok: false, reason: `unknown analysis field: ${key}` };
  }
  if (e["run_scope"] !== void 0 && !["initiative", "independent"].includes(e["run_scope"])) {
    return { ok: false, reason: "run_scope must be initiative|independent when present" };
  }
  if (e["duration_ms"] !== void 0 && (typeof e["duration_ms"] !== "number" || e["duration_ms"] < 0)) {
    return { ok: false, reason: "duration_ms must be a non-negative number when present" };
  }
  for (const key of ["span_id", "parent_span_id", "phase", "task_id", "initiative_id", "prompt_hash", "payload_ref", "config_snapshot_ref", "signature"]) {
    if (e[key] !== void 0 && (typeof e[key] !== "string" || e[key] === "")) {
      return { ok: false, reason: `${key} must be a non-empty string when present` };
    }
  }
  if (e["redaction"] !== void 0 && !["none", "redacted", "omitted"].includes(e["redaction"])) {
    return { ok: false, reason: "redaction must be none|redacted|omitted when present" };
  }
  if (e["tokens"] !== void 0) {
    if (typeof e["tokens"] !== "object" || e["tokens"] === null || Array.isArray(e["tokens"])) {
      return { ok: false, reason: "tokens must be an object when present" };
    }
    for (const [key, value] of Object.entries(e["tokens"])) {
      if (!["input", "output", "cached", "cost_usd"].includes(key) || typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        return { ok: false, reason: `tokens.${key} must be a non-negative finite number` };
      }
    }
  }
  return ANALYSIS_CLASS_VALIDATORS[e["event_class"]](e);
}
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
function validateGuildTraceEvent(ev) {
  if (typeof ev !== "object" || ev === null) {
    return { ok: false, reason: "event must be a non-null object" };
  }
  const sv = ev["schema_version"];
  switch (sv) {
    case "guild.trace.analysis.v2":
      return validateAnalysisTraceEvent(ev);
    case "guild.trace.model_inspection.v1":
      return validateModelInspectionEvent(ev);
    case "guild.trace.dispatch.v1":
      return validateDispatchEvent(ev);
    case "guild.trace.recall.v1":
      return validateRecallEvent(ev);
    case "guild.trace.recall_decision.v1":
      return validateRecallDecisionEvent(ev);
    case "guild.trace.config_resolution.v1":
      return validateConfigResolutionEvent(ev);
    case "guild.trace.security_decision.v1":
      return validateSecurityDecisionEvent(ev);
    case "guild.trace.degradation.v1":
      return validateDegradationEvent(ev);
    default:
      return { ok: false, reason: `unknown schema_version: ${sv}` };
  }
}
function makeAnalysisTraceEvent(fields) {
  return { schema_version: "guild.trace.analysis.v2", ...fields };
}
var ANALYSIS_EVENT_CLASSES, GUILD_TRACE_SCHEMA_VERSIONS, DISPATCH_BACKENDS, RECALL_BRANCHES, SECURITY_OUTCOMES, DEGRADATION_SURFACES, LANE_OUTCOMES, ANALYSIS_CLASS_REQUIREMENTS, TOOL_DENIAL_CAUSES, TOOL_DENIAL_SIGNATURE, redactedPrompt, ANALYSIS_CLASS_VALIDATORS;
var init_guild_trace_events = __esm({
  "src/domains/telemetry/capture/guild-trace-events.ts"() {
    ANALYSIS_EVENT_CLASSES = Object.freeze([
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
    GUILD_TRACE_SCHEMA_VERSIONS = Object.freeze([
      "guild.trace.dispatch.v1",
      "guild.trace.recall.v1",
      "guild.trace.recall_decision.v1",
      "guild.trace.config_resolution.v1",
      "guild.trace.security_decision.v1",
      "guild.trace.degradation.v1",
      "guild.trace.model_inspection.v1",
      "guild.trace.analysis.v2"
    ]);
    DISPATCH_BACKENDS = ["agent", "cmux", "tmux", "remote", "unknown"];
    RECALL_BRANCHES = ["sqlite", "file-bm25", "fs-scan", "kg-query", "structural", "combined", "empty"];
    SECURITY_OUTCOMES = ["allow", "ask", "deny", "audit", "pass-through"];
    DEGRADATION_SURFACES = ["dispatch", "recall", "config", "hook", "host-capability", "other"];
    LANE_OUTCOMES = ["success", "failure", "unknown"];
    ANALYSIS_CLASS_REQUIREMENTS = Object.freeze({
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
    TOOL_DENIAL_CAUSES = Object.freeze(["policy", "user", "host_unavailable", "capability_absent"]);
    TOOL_DENIAL_SIGNATURE = new RegExp(`^(?:${TOOL_DENIAL_CAUSES.join("|")}):[A-Za-z0-9_.:-]{1,200}$`);
    redactedPrompt = (e) => e["redaction"] === "none" ? "redaction must be redacted|omitted for a prompt-bearing class" : null;
    ANALYSIS_CLASS_VALIDATORS = Object.freeze(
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
  }
});

// src/domains/telemetry/capture/guild-trace-emit.ts
function liveLogPath(runDir4) {
  return path34.join(runDir4, "logs", "v1.4-events.jsonl");
}
function emitTraceEvent(event, runDir4) {
  if (!runDir4) return false;
  const validationResult = validateGuildTraceEvent(event);
  if (!validationResult.ok) {
    const schemaVersion = event["schema_version"];
    const failResult = validationResult;
    process.stderr.write(
      `[guild-trace-emit] WARN: dropping invalid trace event (${schemaVersion}): ${failResult.reason}
`
    );
    return false;
  }
  try {
    const live = liveLogPath(runDir4);
    const dir = path34.dirname(live);
    const line = JSON.stringify(event) + "\n";
    guardRunWrite(live, () => {
      fs25.mkdirSync(dir, { recursive: true });
      fs25.appendFileSync(live, line, "utf8");
    });
    return true;
  } catch (err) {
    if (err instanceof RunClosedError) return false;
    process.stderr.write(
      `[guild-trace-emit] WARN: could not write trace event to ${runDir4}/logs/v1.4-events.jsonl: ${err instanceof Error ? err.message : String(err)}
`
    );
    return false;
  }
}
var fs25, path34;
var init_guild_trace_emit = __esm({
  "src/domains/telemetry/capture/guild-trace-emit.ts"() {
    fs25 = __toESM(require("node:fs"));
    path34 = __toESM(require("node:path"));
    init_guild_trace_events();
    init_state();
  }
});

// src/domains/telemetry/capture/task-cell-telemetry.ts
var TASK_CELL_LIFECYCLE_EVENTS, EVENT_NAMES;
var init_task_cell_telemetry = __esm({
  "src/domains/telemetry/capture/task-cell-telemetry.ts"() {
    init_kernel();
    init_state();
    TASK_CELL_LIFECYCLE_EVENTS = Object.freeze([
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
    EVENT_NAMES = new Set(TASK_CELL_LIFECYCLE_EVENTS);
  }
});

// src/domains/telemetry/analysis/run-analysis-records.ts
function asRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function validEvidenceRef(value) {
  if (!value.startsWith(`${GUILD_DIR_NAME}/`) || value.includes("\\") || /[\0\r\n]/.test(value)) return false;
  const filePart = value.split("#", 1)[0];
  const normalized = path35.posix.normalize(filePart);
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
var path35, SAFE_ID, REQUIRED_COVERAGE, COMPLETENESS_REQUIREMENTS, DETECTOR_IDS, USAGE_METRICS, RECOMMENDATION_SCOPES, RECOMMENDATION_STATUSES, SEVERITY_VALUES, FINDING_KINDS, EVENT_CLASS_CATEGORY;
var init_run_analysis_records = __esm({
  "src/domains/telemetry/analysis/run-analysis-records.ts"() {
    path35 = __toESM(require("node:path"));
    init_guild_trace_events();
    init_kernel();
    init_state();
    SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
    REQUIRED_COVERAGE = Object.freeze(["prompt", "agent", "tool", "phase", "loop", "gate", "close"]);
    COMPLETENESS_REQUIREMENTS = Object.freeze(["run identity", "plugin-config-snapshot.json", "trace parseability", "trace validity", ...REQUIRED_COVERAGE]);
    DETECTOR_IDS = Object.freeze([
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
    USAGE_METRICS = Object.freeze(["input", "output", "cached", "cost_usd", "duration_ms"]);
    RECOMMENDATION_SCOPES = sealSet(["plugin", "project"]);
    RECOMMENDATION_STATUSES = sealSet(["proposed", "accepted", "filed", "queued", "rejected", "implemented", "superseded"]);
    SEVERITY_VALUES = sealSet(["low", "medium", "high"]);
    FINDING_KINDS = sealSet(["instruction_violation", "repeated_failure", "runaway_repetition", "tool_gap", "workflow_churn", "prompt_inefficiency", "telemetry_gap"]);
    EVENT_CLASS_CATEGORY = Object.freeze({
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
  }
});

// src/domains/telemetry/analysis/run-analysis-detectors.ts
var HASH_REF, SIDECAR_MAX_BYTES2, PROJECT_CAPABILITY_KINDS, PLUGIN_CAPABILITY_KINDS, SIDECAR_CARRIERS, SIDECAR_CARRIER_CLASSES, arrayOf, keysOf, hashRef, runEvidenceRef, SIDECAR_VALIDATORS;
var init_run_analysis_detectors = __esm({
  "src/domains/telemetry/analysis/run-analysis-detectors.ts"() {
    init_guild_trace_events();
    init_run_analysis_records();
    init_state();
    HASH_REF = /^sha256:[a-f0-9]{64}$/;
    SIDECAR_MAX_BYTES2 = 1024 * 1024;
    PROJECT_CAPABILITY_KINDS = Object.freeze({
      skill: "create_skill",
      agent: "create_agent",
      workflow: "update_workflow",
      knowledge: "update_knowledge",
      settings: "change_settings"
    });
    PLUGIN_CAPABILITY_KINDS = Object.freeze({
      plugin_behavior: "tooling_gap",
      plugin_invariant: "bug_report"
    });
    SIDECAR_CARRIERS = Object.freeze({
      "guild.analysis_declaration.v1": ["run_started", "implementation_authorized"],
      "guild.instruction_evidence.v1": ["gate_concluded"],
      "guild.outcome_record.v1": ["gate_concluded"],
      "guild.capability_evidence.v1": ["tool_call_denied", "tool_call_failed"],
      "guild.lookup_result.v1": ["knowledge_lookup_result", "memory_lookup_result"],
      "guild.prompt_context.v1": ["prompt_normalized", "agent_prompt_sent"],
      "guild.phase_cursor.v1": ["run_closed", "phase_concluded"]
    });
    SIDECAR_CARRIER_CLASSES = new Set(Object.values(SIDECAR_CARRIERS).flat());
    arrayOf = (value, test) => Array.isArray(value) && value.every(test);
    keysOf = (...keys) => /* @__PURE__ */ new Set(["schema_version", "run_id", ...keys]);
    hashRef = (value) => typeof value === "string" && HASH_REF.test(value);
    runEvidenceRef = (runId) => (value) => typeof value === "string" && validEvidenceRef(value) && evidenceRunId(value) === runId;
    SIDECAR_VALIDATORS = Object.freeze({
      "guild.analysis_declaration.v1": (v) => {
        const instructions = Array.isArray(v["instructions"]) ? v["instructions"].map(asRecord) : null;
        return hasOnlyKeys(v, keysOf("assessed_input_hash", "assessed_input_ref", "instructions", "instructions_complete", "clarification_required_tasks", "required_phases")) && hashRef(v["assessed_input_hash"]) && nonEmptyString(v["assessed_input_ref"]) && instructions !== null && instructions.every((item) => hasOnlyKeys(item, /* @__PURE__ */ new Set(["instruction_id", "requirement_hash"])) && typeof item["instruction_id"] === "string" && SAFE_ID.test(item["instruction_id"]) && hashRef(item["requirement_hash"])) && new Set(instructions.map((item) => item["instruction_id"])).size === instructions.length && typeof v["instructions_complete"] === "boolean" && arrayOf(v["clarification_required_tasks"], nonEmptyString) && arrayOf(v["required_phases"], nonEmptyString);
      },
      "guild.instruction_evidence.v1": (v, runId) => hasOnlyKeys(v, keysOf("instruction_id", "requirement_hash", "verifier_kind", "verifier_ref", "result", "verified_input_hash", "verification_input_ref", "evidence_refs")) && typeof v["instruction_id"] === "string" && SAFE_ID.test(v["instruction_id"]) && hashRef(v["requirement_hash"]) && ["done_when", "configured_check", "review_gate"].includes(String(v["verifier_kind"])) && runEvidenceRef(runId)(v["verifier_ref"]) && ["passed", "failed", "unobservable"].includes(String(v["result"])) && hashRef(v["verified_input_hash"]) && nonEmptyString(v["verification_input_ref"]) && arrayOf(v["evidence_refs"], runEvidenceRef(runId)),
      "guild.outcome_record.v1": (v) => hasOnlyKeys(v, keysOf("kind", "result", "verified_input_hash", "reopen_transitions", "findings_complete", "unresolved_finding_ids")) && ["review", "verify"].includes(String(v["kind"])) && ["passed", "failed"].includes(String(v["result"])) && hashRef(v["verified_input_hash"]) && integerAtLeast(v["reopen_transitions"], 0) && typeof v["findings_complete"] === "boolean" && arrayOf(v["unresolved_finding_ids"], (id3) => typeof id3 === "string" && SAFE_ID.test(id3)),
      "guild.capability_evidence.v1": (v, runId) => hasOnlyKeys(v, keysOf("action_signature", "owner", "capability_kind", "target", "evidence_refs")) && typeof v["action_signature"] === "string" && /^\S{1,256}$/.test(v["action_signature"]) && (v["owner"] === "project" && String(v["capability_kind"]) in PROJECT_CAPABILITY_KINDS || v["owner"] === "plugin" && String(v["capability_kind"]) in PLUGIN_CAPABILITY_KINDS) && typeof v["target"] === "string" && SAFE_ID.test(v["target"]) && arrayOf(v["evidence_refs"], runEvidenceRef(runId)),
      "guild.lookup_result.v1": (v, runId) => hasOnlyKeys(v, keysOf("outcome", "result_ref")) && ["hit", "miss"].includes(String(v["outcome"])) && runEvidenceRef(runId)(v["result_ref"]),
      "guild.prompt_context.v1": (v) => hasOnlyKeys(v, keysOf("prompt_hash", "context_hash", "retry_authorized")) && nonEmptyString(v["prompt_hash"]) && hashRef(v["context_hash"]) && typeof v["retry_authorized"] === "boolean",
      "guild.phase_cursor.v1": (v) => hasOnlyKeys(v, keysOf("visited_phases", "bypassed_phases")) && arrayOf(v["visited_phases"], nonEmptyString) && arrayOf(v["bypassed_phases"], nonEmptyString)
    });
  }
});

// src/domains/telemetry/analysis/run-analysis.ts
var init_run_analysis = __esm({
  "src/domains/telemetry/analysis/run-analysis.ts"() {
    init_state();
    init_run_analysis_records();
    init_run_analysis_detectors();
  }
});

// src/domains/telemetry/analysis/run-sinks.ts
var init_run_sinks = __esm({
  "src/domains/telemetry/analysis/run-sinks.ts"() {
  }
});

// src/domains/telemetry/analysis/trace-analysis-v3.ts
function isRfc3339(v) {
  const m = TIME_RE.exec(v);
  if (!m) return false;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map(Number);
  const daysIn = [31, y % 4 === 0 && y % 100 !== 0 || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn[mo - 1] || h > 23 || mi > 59 || s > 59) return false;
  if (m[7] !== void 0 && (Number(m[7]) > 23 || Number(m[8]) > 59)) return false;
  return true;
}
var TRACE_ANALYSIS_V3_SCHEMA, TRACE_EVENT_CLASSES, TRACE_ID_RE, HASH_RE, TIME_RE, REL_PATH_RE, own, isObj, fail, cpLength, id, hash, time, str, int0, num0, bool, konst, oneOf, nullable, relPath, array, object, evidence, coverage, lineage, pins, interval, usage, shape, TRACE_V3_CHECKS;
var init_trace_analysis_v3 = __esm({
  "src/domains/telemetry/analysis/trace-analysis-v3.ts"() {
    TRACE_ANALYSIS_V3_SCHEMA = "guild.trace.analysis.v3";
    TRACE_EVENT_CLASSES = Object.freeze([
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
    TRACE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
    HASH_RE = /^sha256:[a-f0-9]{64}$/;
    TIME_RE = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:[Zz]|[+-](\d{2}):(\d{2}))$/;
    REL_PATH_RE = /^(?!\/)(?!.*(?:^|\/)\.{1,2}(?:\/|$))(?!.*[\\%\x00-\x1f])[^:]+$/u;
    own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
    fail = (errs, at, msg) => {
      errs.push(`${at}: ${msg}`);
    };
    cpLength = (s) => [...s].length;
    id = (v, at, e) => {
      if (typeof v !== "string" || !TRACE_ID_RE.test(v)) fail(e, at, "not an id");
    };
    hash = (v, at, e) => {
      if (typeof v !== "string" || !HASH_RE.test(v)) fail(e, at, "not a sha256 hash");
    };
    time = (v, at, e) => {
      if (typeof v !== "string" || !isRfc3339(v)) fail(e, at, "not a date-time");
    };
    str = (v, at, e) => {
      if (typeof v !== "string" || cpLength(v) < 1 || cpLength(v) > 4096) fail(e, at, "not a bounded string");
    };
    int0 = (v, at, e) => {
      if (typeof v !== "number" || !Number.isInteger(v) || v < 0) fail(e, at, "not a non-negative integer");
    };
    num0 = (v, at, e) => {
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0) fail(e, at, "not a non-negative number");
    };
    bool = (v, at, e) => {
      if (typeof v !== "boolean") fail(e, at, "not a boolean");
    };
    konst = (c) => (v, at, e) => {
      if (v !== c) fail(e, at, `must equal ${c}`);
    };
    oneOf = (...vals) => (v, at, e) => {
      if (typeof v !== "string" || !vals.includes(v)) fail(e, at, `not one of ${vals.join("|")}`);
    };
    nullable = (c) => (v, at, e) => {
      if (v !== null) c(v, at, e);
    };
    relPath = (v, at, e) => {
      if (typeof v !== "string" || cpLength(v) < 1 || cpLength(v) > 1024 || !REL_PATH_RE.test(v)) fail(e, at, "not a contained relative path");
    };
    array = (item, max) => (v, at, e) => {
      if (!Array.isArray(v)) return fail(e, at, "not an array");
      if (v.length > max) fail(e, at, `more than ${max} items`);
      for (let i = 0; i < v.length; i++) item(v[i], `${at}[${i}]`, e);
    };
    object = (shape2) => (v, at, e) => {
      if (!isObj(v)) return fail(e, at, "not an object");
      for (const k of Object.keys(v)) if (!own(shape2, k)) fail(e, `${at}.${k}`, "unknown field");
      for (const k of Object.keys(shape2)) {
        if (!own(v, k)) fail(e, `${at}.${k}`, "required");
        else shape2[k](v[k], `${at}.${k}`, e);
      }
    };
    evidence = object({
      source_id: id,
      path: relPath,
      sha256: hash,
      schema_version: str,
      observed_at: time,
      availability: oneOf("available", "expired", "redacted", "missing", "unsupported"),
      reason: nullable(str)
    });
    coverage = object({
      eligible: nullable(int0),
      covered: int0,
      excluded: int0,
      missing: nullable(int0),
      state: oneOf("complete", "partial", "unavailable"),
      reason: nullable(str),
      exclusion_reasons: array(object({ code: id, count: int0 }), 100)
    });
    lineage = object({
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
    pins = object({ assignment: hash, definition: hash, configuration: hash, workflow: hash, policy: hash });
    interval = object({
      start: time,
      end: nullable(time),
      duration_ms: nullable(num0),
      clock: object({ domain: id, basis: oneOf("controller", "local_monotonic", "provider", "unknown"), comparable: bool, skew_bound_ms: nullable(num0) })
    });
    usage = object({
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
    shape = object({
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
    TRACE_V3_CHECKS = Object.freeze({ id, hash, time, str, int0, num0, bool, konst, oneOf, nullable, relPath, array, object, evidence, coverage, usage });
  }
});

// src/domains/telemetry/capture/trace-capture-v3.ts
var TRACE_CAPTURE_LIMITS, DISPATCH_CAPTURE_PATHS, SENSITIVE_KEY_SRC, CREDENTIAL_KEY_RE, QUOTED_KEY_RE, UNQUOTED_KEY_RE, USAGE_FAMILY_BY_HOST;
var init_trace_capture_v3 = __esm({
  "src/domains/telemetry/capture/trace-capture-v3.ts"() {
    init_kernel();
    init_security();
    init_trace_analysis_v3();
    init_state();
    init_trace_analysis_v3();
    TRACE_CAPTURE_LIMITS = Object.freeze({
      max_host_event_bytes: 256 * 1024,
      max_sidecar_bytes: 32 * 1024,
      max_trace_events: 1e5,
      max_json_depth: 16,
      lock_wait_ms: 2e3,
      stale_lock_ms: 3e4
    });
    DISPATCH_CAPTURE_PATHS = Object.freeze(["agent", "cmux", "tmux", "remote", "task_cell", "stack_launch", "unknown"]);
    SENSITIVE_KEY_SRC = "(?:[A-Za-z0-9]+[_-])*(?:password|passwd|passphrase|secret|api[_-]?key|apikey|token|authorization|credential|credentials|private[_-]?key|client[_-]?secret|cookie|reasoning|thinking|chain[_-]?of[_-]?thought|redacted[_-]?thinking|encrypted[_-]?reasoning)(?:[_-][A-Za-z0-9]+)*";
    CREDENTIAL_KEY_RE = new RegExp(`^${SENSITIVE_KEY_SRC}$`, "i");
    QUOTED_KEY_RE = new RegExp(`(["'])(${SENSITIVE_KEY_SRC})\\1\\s*:\\s*`, "gi");
    UNQUOTED_KEY_RE = new RegExp(`\\b(${SENSITIVE_KEY_SRC})\\s*[:=]\\s*(?=[{\\["'])`, "gi");
    USAGE_FAMILY_BY_HOST = Object.freeze({
      claude: "anthropic_messages",
      codex: "openai_responses"
    });
  }
});

// src/domains/telemetry/trace/event-log-schema.ts
var TOOL_CALL_TOOL_VALUES, HOOK_EVENT_NAMES, EVENT_TYPES;
var init_event_log_schema = __esm({
  "src/domains/telemetry/trace/event-log-schema.ts"() {
    init_kernel();
    init_kernel();
    TOOL_CALL_TOOL_VALUES = Object.freeze([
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
    HOOK_EVENT_NAMES = Object.freeze([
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
    EVENT_TYPES = sealSet([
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
  }
});

// src/domains/telemetry/trace/trace-v2.ts
var SIDECAR_MAX_BYTES3;
var init_trace_v2 = __esm({
  "src/domains/telemetry/trace/trace-v2.ts"() {
    init_state();
    SIDECAR_MAX_BYTES3 = 16 * 1024;
  }
});

// src/domains/telemetry/trace/event-log-writer.ts
var ROTATION_THRESHOLD_BYTES;
var init_event_log_writer = __esm({
  "src/domains/telemetry/trace/event-log-writer.ts"() {
    init_security();
    init_state();
    init_trace_v2();
    init_event_log_schema();
    ROTATION_THRESHOLD_BYTES = 10 * 1024 * 1024;
  }
});

// src/domains/telemetry/trace/event-log-sidecar.ts
var SIDECAR_MAX_BYTES4, renameWait;
var init_event_log_sidecar = __esm({
  "src/domains/telemetry/trace/event-log-sidecar.ts"() {
    init_security();
    init_state();
    init_telemetry();
    init_telemetry();
    SIDECAR_MAX_BYTES4 = 1024 * 1024;
    renameWait = new Int32Array(new SharedArrayBuffer(4));
  }
});

// src/domains/telemetry/trace/run-events.ts
var path36, CANONICAL_EVENTS_RELPATH;
var init_run_events = __esm({
  "src/domains/telemetry/trace/run-events.ts"() {
    path36 = __toESM(require("path"));
    CANONICAL_EVENTS_RELPATH = path36.join("logs", "v1.4-events.jsonl");
  }
});

// src/domains/telemetry/capture/emit-readback-degradation.ts
var init_emit_readback_degradation = __esm({
  "src/domains/telemetry/capture/emit-readback-degradation.ts"() {
    init_guild_trace_emit();
    init_guild_trace_events();
    init_state();
  }
});

// src/domains/telemetry/capture/lane-attribution.ts
var init_lane_attribution = __esm({
  "src/domains/telemetry/capture/lane-attribution.ts"() {
    init_kernel();
    init_state();
  }
});

// src/domains/telemetry/capture/emit-remote-orphan.ts
var init_emit_remote_orphan = __esm({
  "src/domains/telemetry/capture/emit-remote-orphan.ts"() {
    init_guild_trace_emit();
    init_guild_trace_events();
    init_state();
  }
});

// src/domains/telemetry/index.ts
var init_telemetry = __esm({
  "src/domains/telemetry/index.ts"() {
    init_receipt_journal();
    init_receipt_journal_authority();
    init_receipt_reconcile();
    init_debug_bundle();
    init_receipt_journal_conformance_evaluator();
    init_guild_trace_emit();
    init_guild_trace_events();
    init_task_cell_telemetry();
    init_run_analysis();
    init_run_analysis_records();
    init_run_sinks();
    init_trace_capture_v3();
    init_event_log_schema();
    init_event_log_writer();
    init_trace_v2();
    init_event_log_sidecar();
    init_run_events();
    init_emit_readback_degradation();
    init_lane_attribution();
    init_emit_remote_orphan();
  }
});

// src/runtime/cli/team-decide.ts
var team_decide_exports = {};
__export(team_decide_exports, {
  main: () => main
});
module.exports = __toCommonJS(team_decide_exports);
var fs34 = __toESM(require("fs"));
var path49 = __toESM(require("path"));
init_state();

// src/domains/teams/index.ts
init_kernel();

// src/domains/teams/roster/roster.ts
init_kernel();
init_config2();
init_state();
init_state();
init_kernel();
init_state();

// src/domains/teams/roster/capability-resolve.ts
init_security();
init_state();
var CAPABILITY_KINDS = Object.freeze(["agent", "skill", "tool"]);

// src/domains/teams/roster/compose-scope.ts
init_kernel();
var COMPOSE_SCOPES = frozenList(["phase", "goal"]);
var MINTING_CLASSES = frozenList(["product", "init"]);
var COMPOSE_SCOPE_CONTRACT = deepFreeze({
  policy_key: "team.compose_scope",
  scopes: COMPOSE_SCOPES,
  default: "phase",
  minting_classes: MINTING_CLASSES
});

// src/domains/teams/roster/profile-create.ts
init_state();

// src/domains/teams/compose/goal-contract.ts
init_kernel();
init_kernel();
var GOAL_STATUS_SCHEMA = "guild.goal_status.v1";
var GOAL_STATUS_STATES = frozenList(["running", "blocked", "done", "failed"]);
var NEXT_NEEDS = frozenList([
  "ingest",
  "evolve",
  "create-specialist",
  "operator",
  "budget",
  "verify",
  "commit"
]);
var WORKFLOW_CLASSES = frozenList([
  "product",
  "research",
  "debug",
  "ops",
  "init"
]);
var FORBIDDEN_NESTED_SCHEMAS = frozenList([
  "guild.task_assignment.v2",
  "guild.task_assignment.v1",
  "guild.handoff_receipt.v1",
  "guild.handoff.v2"
]);
var ORCHESTRATOR_WINDOW = 5;
var GOAL_CONTRACT = deepFreeze({
  intent: GOAL_SCHEMA,
  rollup: GOAL_STATUS_SCHEMA,
  window: ORCHESTRATOR_WINDOW,
  states: GOAL_STATUS_STATES,
  next_needs: NEXT_NEEDS,
  classes: WORKFLOW_CLASSES
});

// src/domains/teams/roster/roster.ts
init_state();
var AUGMENTING_AGENT_IDS = sealSet(
  ["advisor", "context-manager", "developer"],
  "AUGMENTING_AGENT_IDS"
);

// src/domains/teams/roster/specialist-roster.ts
var MACHINERY_AGENT_IDS = Object.freeze([
  "advisor",
  "context-manager",
  "developer",
  // KTD19 — the per-TaskCell lead (tier T1). Registered machinery, not an
  // augmenting worker: it dispatches a cell and rolls it up, it never joins a lane.
  "team-lead"
]);
var SPECIALIST_TEMPLATE_IDS = Object.freeze([
  "architect",
  "backend",
  "copywriter",
  "devops",
  "doc-writer",
  "frontend",
  "marketing",
  "mobile",
  "qa",
  "researcher",
  "sales",
  "security",
  "seo",
  "social-media",
  "technical-writer"
]);
var SPECIALIST_SKILL_PREFIXES = Object.freeze([
  "architect-",
  "backend-",
  "copywriter-",
  "devops-",
  "doc-writer-",
  "frontend-",
  "marketing-",
  "mobile-",
  "qa-",
  "researcher-",
  "sales-",
  "security-",
  "seo-",
  "social-media-",
  "technical-writer-"
]);

// src/domains/teams/roster/capability-projection.ts
init_config2();
init_state();

// src/domains/teams/compose/station-composer.ts
init_kernel();
init_state();
var STATIONS = Object.freeze([
  "init",
  "ideate",
  "plan",
  "build",
  "qa",
  "ops",
  "research",
  "definition",
  "learn"
]);
var STATION_SET = new Set(STATIONS);
var DISCIPLINE_SIGNALS = Object.freeze([
  "multi_component",
  "auth_touched",
  "backend_present",
  "user_facing_ui",
  "public_docs",
  "search_discoverability"
]);
var FANOUT_RANK = Object.freeze({
  lead_only: 0,
  lead_plus_one: 1,
  lead_plus_many: 2
});
var DOC = `${GUILD_DIR_NAME}/wiki/entities/team-composition.md`;
var IMPLIED_RULES = deepFreeze([
  {
    id: "multi_component",
    signal: "multi_component",
    adds: Object.freeze(["architect"]),
    reason: "Component boundaries and dependencies need ownership.",
    doc_ref: `${DOC}#implied-specialist-rules`
  },
  {
    id: "auth_touched",
    signal: "auth_touched",
    adds: Object.freeze(["security"]),
    reason: "Threats and trust boundaries must be explicit.",
    doc_ref: `${DOC}#implied-specialist-rules`
  },
  {
    id: "backend_present",
    signal: "backend_present",
    adds: Object.freeze(["qa"]),
    reason: "Server-side work needs integration and regression evidence.",
    doc_ref: `${DOC}#implied-specialist-rules`
  },
  {
    id: "user_facing_ui",
    signal: "user_facing_ui",
    // Doc: "frontend and often qa" — both are added; qa dedupes against the
    // backend_present rule when both fire.
    adds: Object.freeze(["frontend", "qa"]),
    reason: "Accessibility, responsive behavior, and interaction state need coverage.",
    doc_ref: `${DOC}#implied-specialist-rules`
  },
  {
    id: "public_docs",
    signal: "public_docs",
    adds: Object.freeze(["technical-writer"]),
    reason: "Durable docs need task-focused structure and maintenance boundaries.",
    doc_ref: `${DOC}#implied-specialist-rules`
  },
  {
    id: "search_discoverability",
    signal: "search_discoverability",
    adds: Object.freeze(["seo"]),
    reason: "SEO owns metadata, crawlability, and keyword strategy.",
    doc_ref: `${DOC}#implied-specialist-rules`
  }
]);
var DEFAULTS_ANCHOR = `${DOC}#phase-team-defaults`;
var EMPTY_ADVISORY_PANEL = Object.freeze({
  producer: null,
  challengers: Object.freeze([])
});
var QA_ADVISORY_PANEL = Object.freeze({
  producer: "qa-test-strategy",
  challengers: Object.freeze([
    Object.freeze({ role: "security" }),
    Object.freeze({ role: "architect", signal: "multi_component" })
  ])
});
var OPS_ADVISORY_PANEL = Object.freeze({
  producer: null,
  challengers: Object.freeze([
    Object.freeze({ role: "security" }),
    Object.freeze({ role: "architect", signal: "multi_component" })
  ])
});
var STATION_POLICY = deepFreeze({
  init: {
    station: "init",
    default_roster: Object.freeze(["researcher", "technical-writer"]),
    // Doc: "optional architect" — only when component boundaries are in play.
    conditional_roster: Object.freeze({ architect: "multi_component" }),
    plan_driven_slots: Object.freeze([]),
    advisory_memory: true,
    advisory_panel: EMPTY_ADVISORY_PANEL,
    default_fanout: "lead_only",
    extends_doc: false,
    doc_ref: DEFAULTS_ANCHOR
  },
  ideate: {
    station: "ideate",
    default_roster: Object.freeze(["architect", "researcher"]),
    conditional_roster: Object.freeze({}),
    // Doc: "optional product/content/domain specialists" — no signal encodes these
    // concrete roles; the plan/spec supplies them (G6b).
    plan_driven_slots: Object.freeze(["product", "content", "domain"]),
    advisory_memory: true,
    advisory_panel: EMPTY_ADVISORY_PANEL,
    default_fanout: "lead_only",
    extends_doc: false,
    doc_ref: DEFAULTS_ANCHOR
  },
  plan: {
    station: "plan",
    default_roster: Object.freeze(["architect", "technical-writer", "qa"]),
    // Doc: "security when needed" → gated on auth/secrets signal.
    conditional_roster: Object.freeze({ security: "auth_touched" }),
    plan_driven_slots: Object.freeze([]),
    advisory_memory: true,
    advisory_panel: EMPTY_ADVISORY_PANEL,
    default_fanout: "lead_only",
    extends_doc: false,
    doc_ref: DEFAULTS_ANCHOR
  },
  build: {
    station: "build",
    // Doc: "task owners selected by plan, qa, security, architect/tech lead when
    // boundaries change". Always-present reviewers are the default; architect is
    // boundary-change (multi_component) gated; task-owner implementers are plan-driven.
    default_roster: Object.freeze(["qa", "security"]),
    conditional_roster: Object.freeze({ architect: "multi_component" }),
    plan_driven_slots: Object.freeze(["task-owner-implementers"]),
    advisory_memory: true,
    advisory_panel: EMPTY_ADVISORY_PANEL,
    default_fanout: "lead_only",
    extends_doc: false,
    doc_ref: DEFAULTS_ANCHOR
  },
  qa: {
    station: "qa",
    default_roster: Object.freeze(["qa"]),
    // Doc: "devops, security when needed" — security gated on auth_touched; devops
    // "when needed" has no signal (release/deploy context) → plan-driven. Doc also
    // names "relevant implementers" → plan-driven.
    conditional_roster: Object.freeze({ security: "auth_touched" }),
    plan_driven_slots: Object.freeze(["devops", "relevant-implementers"]),
    advisory_memory: true,
    advisory_panel: QA_ADVISORY_PANEL,
    default_fanout: "lead_only",
    extends_doc: false,
    doc_ref: DEFAULTS_ANCHOR
  },
  ops: {
    station: "ops",
    default_roster: Object.freeze(["devops", "security", "qa"]),
    conditional_roster: Object.freeze({}),
    // Doc: "relevant implementers" → plan-driven.
    plan_driven_slots: Object.freeze(["relevant-implementers"]),
    advisory_memory: true,
    advisory_panel: OPS_ADVISORY_PANEL,
    default_fanout: "lead_only",
    extends_doc: false,
    doc_ref: DEFAULTS_ANCHOR
  },
  // ── Extended stations (doc §Phase Team Defaults omits these) ──
  research: {
    station: "research",
    default_roster: Object.freeze(["researcher"]),
    conditional_roster: Object.freeze({ architect: "multi_component" }),
    plan_driven_slots: Object.freeze([]),
    advisory_memory: true,
    advisory_panel: EMPTY_ADVISORY_PANEL,
    default_fanout: "lead_only",
    extends_doc: true,
    note: "EXTENDS doc: research station (product-explore / researcher deliverables); doc \xA7Phase Team Defaults omits it \u2014 reconcile in G6b.",
    doc_ref: DEFAULTS_ANCHOR
  },
  definition: {
    station: "definition",
    default_roster: Object.freeze(["architect", "technical-writer"]),
    conditional_roster: Object.freeze({ qa: "backend_present" }),
    plan_driven_slots: Object.freeze([]),
    advisory_memory: true,
    advisory_panel: EMPTY_ADVISORY_PANEL,
    default_fanout: "lead_only",
    extends_doc: true,
    note: "EXTENDS doc: definition station (product-define / PRD nucleus); mirrors Planning minus security-by-default \u2014 reconcile in G6b.",
    doc_ref: DEFAULTS_ANCHOR
  },
  learn: {
    station: "learn",
    default_roster: Object.freeze(["researcher"]),
    conditional_roster: Object.freeze({ architect: "multi_component", "technical-writer": "public_docs" }),
    plan_driven_slots: Object.freeze([]),
    advisory_memory: true,
    advisory_panel: EMPTY_ADVISORY_PANEL,
    default_fanout: "lead_only",
    extends_doc: true,
    note: "EXTENDS doc: learn station (learn-* knowledge pipeline; analysis reuses researcher/architect per team-composition.md \xA7No new analysis specialist); doc \xA7Phase Team Defaults omits it \u2014 reconcile in G6b.",
    doc_ref: DEFAULTS_ANCHOR
  }
});
var IMPLIED_RULE_IDS = new Set(IMPLIED_RULES.map((r) => r.id));

// src/domains/teams/compose/station-signals.ts
var fs19 = __toESM(require("fs"));
var path25 = __toESM(require("path"));
init_state();
init_kernel();
var STATION_SIGNAL_KEYS = Object.freeze([
  "multi_component",
  "auth_touched",
  "backend_present",
  "user_facing_ui",
  "public_docs",
  "search_discoverability"
]);
var SIGNAL_KEY_SET = new Set(STATION_SIGNAL_KEYS);
var TEAM_PLAN_DIR = "team-plan";
var TEAM_RESULT_DIR = "team-result";
var SAFE_SEGMENT = /^[A-Za-z0-9_.-]+$/;
function assertSafeRunId(runId) {
  if (!SAFE_SEGMENT.test(runId) || runId === "." || runId === "..") {
    throw new Error(`unsafe run_id path segment: ${JSON.stringify(runId)}`);
  }
}
function prepareEmitDir(cwd, runId, filePath, guildDir, label) {
  const prepared = prepareContainedWrite(cwd, filePath, { policy: "physical" });
  if (isRefused(prepared)) {
    throw new Error(`${label}: refusing to write outside the run tree [${prepared.code}]`);
  }
  const rel3 = path25.relative(path25.join(prepared.realRoot, guildDir, "runs"), prepared.realDir);
  if (rel3 === "" || rel3.startsWith("..") || path25.isAbsolute(rel3) || rel3.split(path25.sep)[0] !== runId) {
    throw new Error(`${label}: refusing to write outside the run tree (symlinked path)`);
  }
  try {
    if (fs19.lstatSync(filePath).isSymbolicLink()) {
      throw new Error(`${label}: refusing \u2014 symlinked run path segment: ${filePath}`);
    }
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
}
function writeRunArtifact(cwd, runId, kind, filename, content, opts = {}) {
  assertSafeRunId(runId);
  if (!SAFE_SEGMENT.test(filename) || filename === "." || filename === "..") {
    throw new Error(`writeRunArtifact: unsafe filename segment: ${JSON.stringify(filename)}`);
  }
  if (kind !== TEAM_PLAN_DIR && kind !== TEAM_RESULT_DIR) {
    throw new Error(`writeRunArtifact: unknown artifact kind: ${JSON.stringify(kind)}`);
  }
  const guildDir = opts.guildDir ?? GUILD_DIR_NAME;
  const runDir4 = path25.join(cwd, guildDir, "runs", runId);
  const p = path25.join(runDir4, kind, filename);
  if (!isWithin(path25.resolve(p), path25.resolve(runDir4))) {
    throw new Error(`writeRunArtifact: refusing ${kind}/${filename} \u2014 path escapes the run tree`);
  }
  prepareEmitDir(cwd, runId, p, guildDir, "writeRunArtifact");
  if (opts.immutable && fs19.existsSync(p)) {
    throw new Error(
      `writeRunArtifact: ${kind}/${filename} already exists \u2014 artifacts are immutable (\xA71); write a NEW version instead of editing`
    );
  }
  fs19.writeFileSync(p, content, "utf8");
  return p;
}

// src/domains/lifecycle/neutral-runtime-contracts.ts
var NEUTRAL_CONTRACTS_SCHEMA_VERSION = "guild.runtime.contracts.v1";
var NEUTRAL_CONTRACT_VERSION = 1;
var NEUTRAL_LIFECYCLE_PHASES = Object.freeze(["init", "ideate", "plan", "build", "qa", "ops"]);
var NEUTRAL_DISPOSITIONS = Object.freeze([
  "succeeded",
  "refused",
  "unsupported",
  "failed",
  "degraded"
]);
var NEUTRAL_OBSERVATION_STATES = Object.freeze([
  "checked_clean",
  "not_applicable",
  "not_observed",
  "observation_failed"
]);
var NEUTRAL_OUTCOME_TYPES = Object.freeze([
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
var NEUTRAL_EVENT_NAMES = Object.freeze([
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
var NEUTRAL_SUPPORT_STATES = Object.freeze([
  "recognized",
  "rendered",
  "installed",
  "activated",
  "updated",
  "conformant"
]);
var NEUTRAL_SUPPORT_STATUS_VALUES = Object.freeze([
  "not_evaluated",
  "unsupported",
  "failed",
  "satisfied"
]);
var NEUTRAL_SCENARIO_CATEGORIES = Object.freeze([
  "lifecycle",
  "normalized_event",
  "support_state",
  "unsupported_refusal",
  "receipt_integrity",
  "module_boundary",
  "strangler_migration",
  "version_drift"
]);
var NEUTRAL_REASON_CODES = Object.freeze([
  // lifecycle + gate
  "gate_unsatisfied",
  "unknown_event",
  "unknown_phase",
  "unknown_observation_state",
  "unknown_terminal_state",
  "run_already_closed",
  "capability_snapshot_mismatch",
  "required_observation_missing",
  "required_observation_failed",
  "required_gate_outcome_missing",
  // capability + policy
  "capability_absent",
  "authentication_failed",
  "policy_denied",
  "approval_required",
  // admission (MH-02-R1-B01): the lifecycle path decides, it never trusts a verdict
  "admission_context_missing",
  // one-snapshot-per-run (MH-02-R2-B01): the snapshot a decision is EVALUATED
  // against and the snapshot the run is BOUND to must be the same snapshot, or
  // no outcome from that run can be attributed to a capability truth at all.
  "admission_context_snapshot_mismatch",
  "execution_failed",
  // not-applicable rule binding (MH-02-R1-B02)
  "not_applicable_rule_missing",
  "not_applicable_rule_unknown",
  "not_applicable_rule_mismatch",
  // normalized-event vocabulary compatibility (MH-02-R1-B05)
  "event_vocabulary_superseded",
  "event_vocabulary_ambiguous",
  // support + conformance
  "support_precondition_unproven",
  "support_operation_failed",
  "scenario_evidence_incomplete",
  "scenario_result_mismatch",
  "scenario_registry_invalid",
  // conformance evidence binding (MH-02-R1-B04)
  "scenario_suite_version_mismatch",
  "scenario_required_set_mismatch",
  "scenario_results_unordered",
  "scenario_receipt_reference_missing",
  "scenario_runtime_binding_mismatch",
  "scenario_evidence_stale",
  // conformance evidence integrity (MH-02-R2-B03): nominal metadata is not
  // evidence. Each code names exactly which forgery the decision caught.
  "scenario_reason_code_unrecognized",
  "scenario_receipt_reference_ambiguous",
  "scenario_contract_version_unrecognized",
  "scenario_runtime_version_unrecognized",
  // source-bound conformance evidence (MH-02-R3-B02): a self-consistent bundle
  // of caller-authored labels is not evidence of anything. Promotion requires an
  // AUTHORITATIVE input the claimant does not author, identities the core
  // RECOGNIZES rather than merely parses, and receipt references BOUND by a
  // commitment to that authority instead of merely shaped like references. The
  // commitment is a deterministic UNKEYED digest, NOT a cryptographic MAC — see
  // `neutralReceiptReference`, which states that limit where the code is.
  "scenario_evidence_authority_missing",
  "scenario_identity_binding_mismatch",
  "scenario_source_identity_unrecognized",
  "scenario_host_identity_unrecognized",
  "scenario_receipt_binding_unverified",
  // journal-bound conformance evidence (MH-02-R4-B02): round 4's authority
  // carried an identity, a journal NAME, and a numeric range — no entries. So the
  // decision recomputed every commitment from the claimant's own package and two
  // caller-authored objects agreeing promoted `conformant=true`. Promotion now
  // requires a chain-linked, gap-free journal whose per-entry commitments are
  // TRANSPORTED and compared against the package, a quorum of distinct recognized
  // attestors over its root, and a claimant that is none of them.
  "scenario_journal_chain_unverified",
  "scenario_journal_attestation_insufficient",
  "scenario_claimant_not_independent",
  // independently anchored conformance authority (MH-02-R5-B01): rounds 3, 4 and
  // 5 all bound the evidence to itself more tightly and all left the same hole —
  // every value the decision compared was derivable from public data, so one
  // party supplying the package, the journal, the commitments, the attestor
  // names, and the authority still promoted. An attestation is now a SIGNATURE
  // verified against a verification key pinned in this core, which is the one
  // input a claimant cannot author. This code names a quorum that failed that
  // verification, as distinct from one that was merely malformed.
  "scenario_attestation_signature_unverified",
  // core boundary
  "boundary_forbidden_edge",
  "boundary_unclassified_edge",
  "boundary_membership_mismatch",
  // import closure fails closed (MH-02-R2-B02): an edge whose destination
  // cannot be RESOLVED, and a source whose lexing is ambiguous in a way that
  // could hide an edge, are both "closure unproven" — never "closure proven".
  "boundary_unresolved_edge",
  "boundary_ambiguous_source",
  // capability closure (MH-02-R3-B01): module edges are not the only way out of
  // the core. A call the scan cannot reduce to a named destination, and a
  // reference to an ambient binding the core neither declares nor imports, each
  // reach code the closure argument never covered.
  "boundary_indirect_callee",
  "boundary_ambient_capability",
  // capability PROVENANCE (MH-02-R4-B01): recognizing a call SHAPE is not
  // recognizing a capability. Round 4 rejected `x["k"](…)` only when the `]` was
  // immediately followed by the call parenthesis, so binding the same computed
  // value to a local first — `const load = module["require"].bind(module)` — and
  // calling the local passed with zero findings. Two codes close that: a REACH is
  // the point where a capability enters the file (a computed access whose base is
  // not a clean local or pure intrinsic, or a walk up the prototype chain), and an
  // ALIAS is any later use of a value that flowed from one.
  "boundary_capability_reach",
  "boundary_capability_alias",
  // strangler-migration cutover (A21-8 / W4/MH-08): a shadow record whose
  // candidate outcome diverges from legacy is a typed refusal, never a
  // selection change — this is the one code that names that refusal.
  "migration_shadow_divergence",
  // release/version-drift evidence (A21-9 / W5/MH-09): the three typed
  // version-drift outcomes the frozen contract requires for MHRC-VER-001..003.
  // Drift in any bound evidence-identity field invalidates a prior verdict
  // (refused), a pinned consumer on a different contract major is unsupported
  // rather than silently downgraded, and an expected package/runtime that
  // disagrees with independent runtime discovery is a typed failure.
  "evidence_version_drift",
  "contract_major_mismatch",
  "package_runtime_mismatch"
]);
function includes(list, value) {
  return typeof value === "string" && list.indexOf(value) !== -1;
}
function isNeutralDisposition(value) {
  return includes(NEUTRAL_DISPOSITIONS, value);
}
function isNeutralOutcomeType(value) {
  return includes(NEUTRAL_OUTCOME_TYPES, value);
}
function isNeutralReasonCode(value) {
  return includes(NEUTRAL_REASON_CODES, value);
}
function neutralCanonicalJson(value) {
  if (value === null) return "null";
  const kind = typeof value;
  if (kind === "number") return Number.isFinite(value) ? JSON.stringify(value) : "null";
  if (kind === "boolean" || kind === "string") return JSON.stringify(value);
  if (kind === "undefined" || kind === "function" || kind === "symbol") return "null";
  if (Array.isArray(value)) {
    return `[${value.map((item) => neutralCanonicalJson(item)).join(",")}]`;
  }
  const record = value;
  const parts = [];
  for (const key of Object.keys(record).sort()) {
    if (record[key] === void 0) continue;
    parts.push(`${JSON.stringify(key)}:${neutralCanonicalJson(record[key])}`);
  }
  return `{${parts.join(",")}}`;
}
function neutralFreeze(value) {
  const seen = /* @__PURE__ */ new Set();
  const walk = (node) => {
    if (node === null || typeof node !== "object") return;
    if (seen.has(node)) return;
    seen.add(node);
    if (node instanceof RegExp) {
      if (!node.global && !node.sticky) Object.freeze(node);
      return;
    }
    if (node instanceof Set || node instanceof Map) {
      throw new TypeError(
        "neutralFreeze: refusing to 'freeze' a Set/Map \u2014 freeze does not close membership, and the neutral core cannot build a sealed facade. Pass a frozen array or a plain record instead (outside the core, use sealSet()/sealMap())."
      );
    }
    Object.freeze(node);
    for (const key of Object.keys(node)) {
      walk(node[key]);
    }
  };
  walk(value);
  return value;
}
function neutralOutcome(input) {
  if (!isNeutralOutcomeType(input.type)) {
    throw new Error(`neutralOutcome: unknown outcome type ${JSON.stringify(input.type)}`);
  }
  if (!isNeutralDisposition(input.disposition)) {
    throw new Error(`neutralOutcome: unknown disposition ${JSON.stringify(input.disposition)}`);
  }
  const reason = input.reason_code === void 0 ? null : input.reason_code;
  if (input.disposition === "succeeded") {
    if (reason !== null) {
      throw new Error(
        `neutralOutcome: disposition "succeeded" must not carry a reason_code (got ${JSON.stringify(reason)})`
      );
    }
  } else {
    if (reason === null) {
      throw new Error(
        `neutralOutcome: disposition ${JSON.stringify(input.disposition)} requires a reason_code`
      );
    }
    if (!isNeutralReasonCode(reason)) {
      throw new Error(`neutralOutcome: unknown reason code ${JSON.stringify(reason)}`);
    }
  }
  return neutralFreeze({
    schema_version: NEUTRAL_CONTRACTS_SCHEMA_VERSION,
    type: input.type,
    disposition: input.disposition,
    reason_code: reason,
    assertions: [...input.assertions ?? []],
    binding: {
      ...input.binding ?? {},
      contract_version: input.binding?.contract_version ?? NEUTRAL_CONTRACT_VERSION
    },
    facts: { ...input.facts ?? {} }
  });
}
var NEUTRAL_EVENT_COMPATIBILITY_KINDS = Object.freeze([
  "unchanged",
  "renamed",
  "ambiguous_split"
]);
var NEUTRAL_EVENT_COMPATIBILITY_RULES = neutralFreeze([
  { from: "session.start", to: "session.start", kind: "unchanged", candidates: [] },
  { from: "prompt.submit", to: "prompt.submit", kind: "unchanged", candidates: [] },
  { from: "context.compact", to: "context.compact", kind: "unchanged", candidates: [] },
  { from: "session.resume", to: "run.resume", kind: "renamed", candidates: [] },
  { from: "tool.pre", to: "tool.before", kind: "renamed", candidates: [] },
  { from: "tool.post", to: "tool.after", kind: "renamed", candidates: [] },
  { from: "session.stop", to: "run.stop", kind: "renamed", candidates: [] },
  {
    from: "task.transition",
    to: null,
    kind: "ambiguous_split",
    candidates: ["task.dispatch", "task.collect"]
  }
]);
var NEUTRAL_NORMATIVE_EVENT_VERSION = "guild.normalized_event.v3";
var NEUTRAL_EVENT_NAMES_INTRODUCED_IN_V3 = Object.freeze(["session.end", "subagent.start", "tool.batch"]);
var NEUTRAL_EVENT_NAMES_V2 = Object.freeze(
  NEUTRAL_EVENT_NAMES.filter((name) => !NEUTRAL_EVENT_NAMES_INTRODUCED_IN_V3.includes(name))
);
var NEUTRAL_SUPERSEDED_EVENT_NAMES_V1 = Object.freeze([
  "session.start",
  "session.resume",
  "prompt.submit",
  "tool.pre",
  "tool.post",
  "context.compact",
  "task.transition",
  "session.stop"
]);
var NEUTRAL_EVENT_NAMES_INTRODUCED_IN_V2 = Object.freeze(NEUTRAL_EVENT_NAMES.filter(
  (name) => !NEUTRAL_EVENT_NAMES_INTRODUCED_IN_V3.includes(name) && !NEUTRAL_EVENT_COMPATIBILITY_RULES.some(
    (rule) => rule.to === name || rule.candidates.indexOf(name) !== -1
  )
));
var NEUTRAL_NORMALIZED_EVENT_VOCABULARY = neutralFreeze({
  block_id: "guild.normalized_event_vocabulary.v2",
  normative_version: NEUTRAL_NORMATIVE_EVENT_VERSION,
  reconciles: "MH-02-R1-B05",
  vocabulary_owner: "host-neutral-core",
  native_mapping_owner: "host-adapters",
  transport_fact_owner: "execution-transports",
  consumer: "host-neutral-core",
  normative_event_names: [...NEUTRAL_EVENT_NAMES],
  superseded_versions: [
    {
      version: "guild.normalized_event.v1",
      status: "superseded",
      superseded_by: "guild.normalized_event.v2",
      event_types: [...NEUTRAL_SUPERSEDED_EVENT_NAMES_V1]
    },
    {
      // v2 -> v3 is a pure extension: every v2 name is still normative, unchanged.
      version: "guild.normalized_event.v2",
      status: "superseded",
      superseded_by: NEUTRAL_NORMATIVE_EVENT_VERSION,
      event_types: [...NEUTRAL_EVENT_NAMES_V2]
    }
  ],
  compatibility: {
    policy: "explicit_typed_mapping",
    mapping_totality: "partial",
    superseded_disposition: "refused",
    superseded_reason_code: "event_vocabulary_superseded",
    ambiguous_disposition: "refused",
    ambiguous_reason_code: "event_vocabulary_ambiguous",
    unmapped_disposition: "refused",
    unmapped_reason_code: "unknown_event",
    rules: NEUTRAL_EVENT_COMPATIBILITY_RULES.map((rule) => ({
      from: rule.from,
      to: rule.to,
      kind: rule.kind,
      candidates: [...rule.candidates]
    })),
    introduced_in_v2: [...NEUTRAL_EVENT_NAMES_INTRODUCED_IN_V2],
    introduced_in_v3: [...NEUTRAL_EVENT_NAMES_INTRODUCED_IN_V3]
  }
});

// src/domains/lifecycle/neutral-lifecycle-machine.ts
var NEUTRAL_RUN_STATUSES = Object.freeze(["open", "completed", "aborted"]);
var NEUTRAL_TERMINAL_RUN_STATUSES = Object.freeze(["completed", "aborted"]);

// src/domains/lifecycle/neutral-conformance-core.ts
var NEUTRAL_SCENARIO_SUITE_ID = "guild.conformance_scenarios.v1";
var NEUTRAL_SCENARIO_SUITE_VERSION = "1.0.0";
var NEUTRAL_CORE_WAVE_OWNER = neutralFreeze({
  wave_id: "W1",
  work_item_id: "MH-02",
  key: "W1/MH-02"
});
var NEUTRAL_EVIDENCE_PROFILES = neutralFreeze({
  "E-LIFECYCLE": {
    required_kinds: ["capability_snapshot", "normalized_event_log", "typed_outcome", "receipt_journal"],
    required_bindings: [
      "run_id",
      "operation_id",
      "scenario_id",
      "host_id",
      "host_version",
      "runtime_version",
      "contract_version"
    ]
  },
  "E-REFUSAL": {
    required_kinds: ["capability_snapshot", "typed_outcome", "receipt_journal"],
    required_bindings: ["scenario_id", "operation_id", "reason_code", "host_id", "runtime_version"]
  },
  "E-RECEIPT": {
    required_kinds: ["receipt_journal", "typed_outcome"],
    required_bindings: [
      "scenario_id",
      "run_id",
      "operation_id",
      "correlation_id",
      "sequence",
      "source_version",
      "runtime_version"
    ]
  },
  "E-BOUNDARY": {
    required_kinds: ["dependency_graph", "boundary_verdict"],
    required_bindings: ["scenario_id", "source_commit", "module_manifest_version"]
  },
  "E-MIGRATION": {
    required_kinds: ["legacy_outcome", "candidate_outcome", "comparison_verdict", "receipt_journal"],
    required_bindings: [
      "scenario_id",
      "operation_id",
      "feature_gate",
      "legacy_version",
      "candidate_version",
      "runtime_version"
    ]
  },
  // A21-9 / W5/MH-09: the frozen contract's profiles for the release-owner
  // scenarios. `E-SUPPORT` binds the five support-state proofs
  // (MHRC-SUP-001..005); `E-VERSION` binds the exact-version lifecycle proof
  // (MHRC-SUP-006) and the three version-drift scenarios (MHRC-VER-001..003).
  "E-SUPPORT": {
    required_kinds: ["operation_receipt", "artifact_hash", "typed_outcome"],
    required_bindings: [
      "scenario_id",
      "source_commit",
      "package_hash",
      "runtime_version",
      "host_id",
      "host_version",
      "platform"
    ]
  },
  "E-VERSION": {
    required_kinds: ["compatibility_verdict", "release_manifest", "artifact_hash"],
    required_bindings: [
      "scenario_id",
      "source_commit",
      "package_hash",
      "runtime_version",
      "adapter_version",
      "host_version",
      "contract_version",
      "scenario_suite_version",
      "platform"
    ]
  }
});
var NEUTRAL_CORE_SCENARIOS = neutralFreeze([
  {
    stable_id: "MHRC-LIF-001",
    category: "lifecycle",
    title: "Equivalent phase entry produces equivalent lifecycle state",
    preconditions: [
      "two hosts expose the required phase-entry capability",
      "both runs use byte-identical immutable capability snapshots",
      "both runs start in the same lifecycle state"
    ],
    action_event: {
      name: "prompt.submit",
      input: {
        semantic_intent: "enter_phase",
        phase_matrix: ["init", "ideate", "plan", "build", "qa", "ops"]
      }
    },
    expected_typed_outcome: {
      type: "guild.lifecycle_outcome.v1",
      disposition: "succeeded",
      assertions: [
        "host pairs reach the same semantic phase state",
        "host pairs emit the same lifecycle decision code",
        "host-native fields are excluded from equivalence comparison"
      ]
    },
    evidence_requirements: [
      {
        profile: "E-LIFECYCLE",
        assertions: [
          "one event/outcome pair per host and phase",
          "capability snapshot hash is constant within each run"
        ]
      }
    ],
    implementation_wave_owner: NEUTRAL_CORE_WAVE_OWNER
  },
  {
    stable_id: "MHRC-LIF-002",
    category: "lifecycle",
    title: "Equivalent gate violation produces equivalent refusal",
    preconditions: [
      "two hosts support the normalized pre-tool event",
      "the same policy and lifecycle state apply",
      "the proposed operation violates the same gate"
    ],
    action_event: {
      name: "tool.before",
      input: { operation_class: "mutating", gate_condition: "unsatisfied" }
    },
    expected_typed_outcome: {
      type: "guild.lifecycle_outcome.v1",
      disposition: "refused",
      assertions: [
        "both hosts preserve the prior state",
        "both hosts return the same refusal reason code",
        "no tool side effect occurs"
      ]
    },
    evidence_requirements: [
      {
        profile: "E-LIFECYCLE",
        assertions: [
          "pre-state and post-state hashes match",
          "refusal receipt precedes any terminal run receipt"
        ]
      }
    ],
    implementation_wave_owner: NEUTRAL_CORE_WAVE_OWNER
  },
  {
    stable_id: "MHRC-LIF-003",
    category: "lifecycle",
    title: "Compaction and resume preserve lifecycle identity",
    preconditions: [
      "an open run has durable state and receipts",
      "the host supports compact or resume observation",
      "no capability snapshot mutation is permitted"
    ],
    action_event: { name: "context.compact", input: { then: "run.resume" } },
    expected_typed_outcome: {
      type: "guild.lifecycle_outcome.v1",
      disposition: "succeeded",
      assertions: [
        "run_id and capability snapshot hash are unchanged",
        "resume continues from the last durable lifecycle state",
        "already-applied transitions are not repeated"
      ]
    },
    evidence_requirements: [
      {
        profile: "E-LIFECYCLE",
        assertions: [
          "pre-compact checkpoint links to post-resume event",
          "receipt sequences remain monotonic"
        ]
      }
    ],
    implementation_wave_owner: NEUTRAL_CORE_WAVE_OWNER
  },
  {
    stable_id: "MHRC-LIF-004",
    category: "lifecycle",
    title: "Run close requires equivalent terminal evidence",
    preconditions: [
      "two runs have equivalent normalized histories",
      "all required gates have typed outcomes",
      "receipt reconciliation is complete"
    ],
    action_event: { name: "run.stop", input: { requested_terminal_state: "completed" } },
    expected_typed_outcome: {
      type: "guild.lifecycle_outcome.v1",
      disposition: "succeeded",
      assertions: [
        "both hosts reach the same terminal state",
        "completion is refused if any required observation is missing or failed",
        "terminal receipt is last in logical order"
      ]
    },
    evidence_requirements: [
      {
        profile: "E-LIFECYCLE",
        assertions: [
          "gate-outcome set is complete",
          "reconciliation checkpoint covers the terminal sequence"
        ]
      }
    ],
    implementation_wave_owner: NEUTRAL_CORE_WAVE_OWNER
  },
  {
    stable_id: "MHRC-UNS-002",
    category: "unsupported_refusal",
    title: "Policy refusal is distinct from unsupported capability",
    preconditions: [
      "the capability exists",
      "policy denies the requested operation",
      "the caller has not supplied required approval"
    ],
    action_event: { name: "tool.before", input: { policy_decision: "deny" } },
    expected_typed_outcome: {
      type: "guild.policy_outcome.v1",
      disposition: "refused",
      assertions: [
        "reason code identifies policy denial",
        "capability remains supported",
        "no operation side effect occurs"
      ]
    },
    evidence_requirements: [
      {
        profile: "E-REFUSAL",
        assertions: [
          "policy version and decision inputs are bound",
          "receipt distinguishes refused from unsupported"
        ]
      }
    ],
    implementation_wave_owner: NEUTRAL_CORE_WAVE_OWNER
  }
]);
var NEUTRAL_UNEVALUATED_SUPPORT = neutralFreeze({
  recognized: "not_evaluated",
  rendered: "not_evaluated",
  installed: "not_evaluated",
  activated: "not_evaluated",
  updated: "not_evaluated",
  conformant: "not_evaluated"
});
var NEUTRAL_SUPPORT_TRANSITIONS = neutralFreeze([
  { operation: "render", requires: ["recognized:satisfied"], may_satisfy: "rendered", resets: [] },
  { operation: "install", requires: ["rendered:satisfied"], may_satisfy: "installed", resets: [] },
  { operation: "activate", requires: ["installed:satisfied"], may_satisfy: "activated", resets: [] },
  {
    operation: "update",
    requires: ["installed:satisfied"],
    may_satisfy: "updated",
    // An update invalidates any prior activation and conformance proof: the bytes
    // that were verified are no longer the bytes that are installed.
    resets: ["activated", "conformant"]
  },
  { operation: "verify", requires: ["activated:satisfied"], may_satisfy: "conformant", resets: [] }
]);
var NEUTRAL_REQUIRED_CORE_SCENARIO_IDS = neutralFreeze(
  NEUTRAL_CORE_SCENARIOS.map((scenario) => scenario.stable_id)
);
var NEUTRAL_FULL_SUITE_SCENARIO_IDS = neutralFreeze([
  "MHRC-LIF-001",
  "MHRC-LIF-002",
  "MHRC-LIF-003",
  "MHRC-LIF-004",
  "MHRC-EVT-001",
  "MHRC-EVT-002",
  "MHRC-SUP-001",
  "MHRC-SUP-002",
  "MHRC-SUP-003",
  "MHRC-SUP-004",
  "MHRC-SUP-005",
  "MHRC-SUP-006",
  "MHRC-UNS-001",
  "MHRC-UNS-002",
  "MHRC-UNS-003",
  "MHRC-RCT-001",
  "MHRC-RCT-002",
  "MHRC-RCT-003",
  "MHRC-RCT-004",
  "MHRC-RCT-005",
  "MHRC-MOD-001",
  "MHRC-MOD-002",
  "MHRC-MOD-003",
  "MHRC-MOD-004",
  "MHRC-STR-001",
  "MHRC-STR-002",
  "MHRC-STR-003",
  "MHRC-STR-004",
  "MHRC-VER-001",
  "MHRC-VER-002",
  "MHRC-VER-003"
]);
var NEUTRAL_FULL_SUITE_EXPECTED_OUTCOME_TYPES = neutralFreeze([
  "guild.lifecycle_outcome.v1",
  "guild.lifecycle_outcome.v1",
  "guild.lifecycle_outcome.v1",
  "guild.lifecycle_outcome.v1",
  "guild.normalized_event_outcome.v1",
  "guild.normalized_event_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.capability_outcome.v1",
  "guild.policy_outcome.v1",
  "guild.capability_outcome.v1",
  "guild.receipt_outcome.v1",
  "guild.receipt_outcome.v1",
  "guild.receipt_outcome.v1",
  "guild.reconciliation_outcome.v1",
  "guild.reconciliation_outcome.v1",
  "guild.boundary_outcome.v1",
  "guild.boundary_outcome.v1",
  "guild.boundary_outcome.v1",
  "guild.boundary_outcome.v1",
  "guild.migration_outcome.v1",
  "guild.migration_outcome.v1",
  "guild.migration_outcome.v1",
  "guild.migration_outcome.v1",
  "guild.version_compatibility_outcome.v1",
  "guild.version_compatibility_outcome.v1",
  "guild.version_compatibility_outcome.v1"
]);
var NEUTRAL_FULL_SUITE_EXPECTED_DISPOSITIONS = neutralFreeze([
  "succeeded",
  "refused",
  "succeeded",
  "succeeded",
  "succeeded",
  "unsupported",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "unsupported",
  "refused",
  "failed",
  "succeeded",
  "failed",
  "failed",
  "degraded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "succeeded",
  "refused",
  "refused",
  "unsupported",
  "failed"
]);
function neutralFullSuiteExpectedOutcomeType(stableId2) {
  if (typeof stableId2 !== "string") return null;
  const at = NEUTRAL_FULL_SUITE_SCENARIO_IDS.indexOf(stableId2);
  return at === -1 ? null : NEUTRAL_FULL_SUITE_EXPECTED_OUTCOME_TYPES[at];
}
function neutralFullSuiteExpectedDisposition(stableId2) {
  if (typeof stableId2 !== "string") return null;
  const at = NEUTRAL_FULL_SUITE_SCENARIO_IDS.indexOf(stableId2);
  return at === -1 ? null : NEUTRAL_FULL_SUITE_EXPECTED_DISPOSITIONS[at];
}
if (NEUTRAL_FULL_SUITE_SCENARIO_IDS.length !== NEUTRAL_FULL_SUITE_EXPECTED_OUTCOME_TYPES.length || NEUTRAL_FULL_SUITE_SCENARIO_IDS.length !== NEUTRAL_FULL_SUITE_EXPECTED_DISPOSITIONS.length) {
  throw new Error("neutral-conformance-core: the full-suite id, type, and disposition tables disagree in length");
}
for (const scenario of NEUTRAL_CORE_SCENARIOS) {
  const expectedType = neutralFullSuiteExpectedOutcomeType(scenario.stable_id);
  if (expectedType !== scenario.expected_typed_outcome.type) {
    throw new Error(
      `neutral-conformance-core: ${scenario.stable_id} declares ${scenario.expected_typed_outcome.type} in the core registry but ${String(expectedType)} in the full-suite table`
    );
  }
  const expectedDisposition = neutralFullSuiteExpectedDisposition(scenario.stable_id);
  if (expectedDisposition !== scenario.expected_typed_outcome.disposition) {
    throw new Error(
      `neutral-conformance-core: ${scenario.stable_id} declares ${scenario.expected_typed_outcome.disposition} in the core registry but ${String(expectedDisposition)} in the full-suite disposition table`
    );
  }
}
var NEUTRAL_RECEIPT_REF_PATTERN = new RegExp(
  "^guild\\.receipt_ref\\.v1:([A-Za-z0-9][A-Za-z0-9._-]{2,})#(0|[1-9][0-9]*)@(nec1:[0-9a-f]{16})$"
);
var NEUTRAL_RUNTIME_VERSION_PATTERN = new RegExp(
  "^guild-(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)(-[0-9A-Za-z.-]+)?$"
);
var NEUTRAL_RECOGNIZED_RUNTIME_MAJOR = 2;
var NEUTRAL_RECOGNIZED_RUNTIME_MAJORS = neutralFreeze([
  NEUTRAL_RECOGNIZED_RUNTIME_MAJOR,
  3
]);
var NEUTRAL_RECOGNIZED_PLATFORMS = neutralFreeze([
  "darwin-arm64",
  "darwin-x64",
  "linux-arm64",
  "linux-x64",
  "win32-x64"
]);
var NEUTRAL_RECOGNIZED_HOST_IDS = neutralFreeze([
  "claude-code-cli",
  "codex-cli",
  "pi-cli",
  "antigravity"
]);
var NEUTRAL_SOURCE_COMMIT_PATTERN = new RegExp("^[0-9a-f]{40}$");
var NEUTRAL_PACKAGE_HASH_PATTERN = new RegExp("^sha256:[0-9a-f]{64}$");
var NEUTRAL_ADAPTER_VERSION_PATTERN = new RegExp(
  "^guild\\.host_adapter\\.v(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)$"
);
var NEUTRAL_RELEASE_ID_PATTERN = new RegExp("^rel-[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9a-z]{1,16}$");
var NEUTRAL_SEMVER_PATTERN = new RegExp(
  "^(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)(-[0-9A-Za-z.-]+)?$"
);
var NEUTRAL_JOURNAL_ID_PATTERN = new RegExp("^[A-Za-z0-9][A-Za-z0-9._-]{2,}$");
var NEUTRAL_EVIDENCE_FRESHNESS_VERDICTS = Object.freeze(["fresh", "stale", "unknown"]);
var NEUTRAL_ATTESTATION_MESSAGE_CHAINS = 64;
var NEUTRAL_ATTESTATION_CHECKSUM_CHAINS = 3;
var NEUTRAL_ATTESTATION_CHAINS = NEUTRAL_ATTESTATION_MESSAGE_CHAINS + NEUTRAL_ATTESTATION_CHECKSUM_CHAINS;
var NEUTRAL_ATTESTATION_TREE_HEIGHT = 4;
var NEUTRAL_ATTESTOR_TRUST_ROOT = neutralFreeze([
  {
    attestor_id: "guild.release-attestor",
    verification_root: "d0db503d9b93f5983e05e31c5c9f9e7c974e8cb7d85248c4dba042cf4bd6dabe"
  },
  {
    attestor_id: "guild.host-conformance-witness",
    verification_root: "a4d8c162e76f5f05cc802cdbbed969f2e10d6c5c1b027ab2f4605399be95b9af"
  },
  {
    attestor_id: "guild.distribution-notary",
    verification_root: "09580b62dfeb3356d72c2e3d3ad6883acb0177fe5d69554ef2348fe9a4fea52b"
  }
]);
var NEUTRAL_RECOGNIZED_JOURNAL_ATTESTORS = neutralFreeze(
  NEUTRAL_ATTESTOR_TRUST_ROOT.map((key) => key.attestor_id)
);
var NEUTRAL_ATTESTATION_REF_PATTERN = new RegExp(
  "^guild\\.journal_attestation\\.v1:([A-Za-z0-9][A-Za-z0-9._-]{2,})@(nad1:[0-9a-f]{64})$"
);
var NEUTRAL_ATTESTATION_SIGNATURE_PATTERN = new RegExp(
  `^nws1:([0-9a-f]{2}):([0-9a-f]{${NEUTRAL_ATTESTATION_CHAINS * 64}}):([0-9a-f]{${NEUTRAL_ATTESTATION_TREE_HEIGHT * 64}})$`
);
var NEUTRAL_COMMITMENT_PATTERN = new RegExp("^nec1:[0-9a-f]{16}$");
var NEUTRAL_CLAIMANT_ID_PATTERN = new RegExp("^[A-Za-z0-9][A-Za-z0-9._-]{2,}$");
var NEUTRAL_EVIDENCE_IDENTITY_FIELDS = neutralFreeze([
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
var NEUTRAL_SHA256_HEX_PATTERN = new RegExp("^[0-9a-f]{64}$");

// src/domains/lifecycle/neutral-core-boundary.ts
var NEUTRAL_CORE_MEMBERS = Object.freeze([
  "neutral-runtime-contracts.ts",
  "neutral-gate-policy.ts",
  "neutral-lifecycle-machine.ts",
  "neutral-conformance-core.ts",
  "neutral-conformance-assembly.ts",
  "neutral-core-boundary.ts"
]);
var NEUTRAL_FORBIDDEN_BOUNDARY_MATCHERS = neutralFreeze([
  {
    id: "host_adapter",
    boundary: "host-adapters",
    pattern: new RegExp("(^|/)(host-runtime|host-adapter|host-adapters|[a-z0-9-]+-host-adapter)(/|$)")
  },
  {
    id: "hook_implementation",
    boundary: "compatibility-shims",
    pattern: new RegExp("(^|/)hooks(/|$)")
  },
  {
    id: "wrapper_or_launcher",
    boundary: "execution-transports",
    pattern: new RegExp("(launcher|wrapper|guild-run|agent-team|agent-bus)")
  },
  {
    id: "execution_transport",
    boundary: "execution-transports",
    pattern: new RegExp("(pane-adapter|pane|tmux|remote-exec|process-exec|transport|dispatch)")
  },
  {
    id: "benchmark_internals",
    boundary: "benchmark-internals",
    pattern: new RegExp("(^|/)(benchmark|benchmarks|evals)(/|$)")
  },
  {
    id: "website_internals",
    boundary: "website-internals",
    pattern: new RegExp("(^|/)(website|site|docs-site)(/|$)")
  },
  {
    id: "generated_mirror",
    boundary: "generated-projections",
    pattern: new RegExp("(^|/)(resources|dist)(/|$)")
  },
  {
    id: "compatibility_shim",
    boundary: "compatibility-shims",
    pattern: new RegExp("(^|/)(scripts|shim|shims|compat)(/|$)")
  },
  {
    id: "node_io_builtin",
    boundary: "node-runtime",
    pattern: new RegExp(
      "^(node:)?(fs|path|os|child_process|crypto|net|http|https|process|worker_threads|readline|tty|zlib|stream|url|util|module|vm|dns|cluster)$"
    )
  }
]);
function isIdentStart(ch) {
  return ch >= "a" && ch <= "z" || ch >= "A" && ch <= "Z" || ch === "_" || ch === "$";
}
function isIdentPart(ch) {
  return isIdentStart(ch) || ch >= "0" && ch <= "9";
}
function isHexDigit(ch) {
  return ch >= "0" && ch <= "9" || ch >= "a" && ch <= "f" || ch >= "A" && ch <= "F";
}
function readIdentifierEscape(source, start) {
  if (source.charAt(start) !== "\\" || source.charAt(start + 1) !== "u") return void 0;
  if (source.charAt(start + 2) === "{") {
    let j = start + 3;
    let hex3 = "";
    while (j < source.length && isHexDigit(source.charAt(j))) {
      hex3 += source.charAt(j);
      j += 1;
    }
    if (hex3.length === 0 || source.charAt(j) !== "}") return void 0;
    const code = parseInt(hex3, 16);
    if (!Number.isFinite(code) || code > 1114111) return void 0;
    return { char: String.fromCodePoint(code), end: j + 1 };
  }
  const hex2 = source.slice(start + 2, start + 6);
  if (hex2.length < 4) return void 0;
  for (let k = 0; k < 4; k += 1) {
    if (!isHexDigit(hex2.charAt(k))) return void 0;
  }
  return { char: String.fromCharCode(parseInt(hex2, 16)), end: start + 6 };
}
function isSpace(ch) {
  return ch === " " || ch === "	" || ch === "\r" || ch === "\n" || ch === "\f" || ch === "\v";
}
function readSlashAs(previous, beforePrevious) {
  if (previous === void 0) return "regex";
  if (previous.kind === "string") return "division";
  if (previous.kind === "ident") {
    const keyword = previous.value === "return" || previous.value === "typeof" || previous.value === "instanceof" || previous.value === "in" || previous.value === "of" || previous.value === "new" || previous.value === "delete" || previous.value === "void" || previous.value === "case" || previous.value === "do" || previous.value === "else" || previous.value === "yield" || previous.value === "await";
    return keyword ? "regex" : "division";
  }
  if (previous.value === ")" || previous.value === "}") return "ambiguous_division";
  if (previous.value === "]") return "division";
  const doubled = beforePrevious !== void 0 && beforePrevious.kind === "punct" && beforePrevious.value === previous.value;
  if (doubled && (previous.value === "+" || previous.value === "-")) return "ambiguous_division";
  return "regex";
}
var DEPENDENCY_WORD = new RegExp("(^|[^A-Za-z0-9_$])(import|require)([^A-Za-z0-9_$]|$)");
function scanRegexLiteral(source, start) {
  let j = start + 1;
  let inClass = false;
  while (j < source.length) {
    const c = source.charAt(j);
    if (c === "\\") {
      j += 2;
      continue;
    }
    if (c === "\n") return { closed: false, end: j };
    if (c === "[") inClass = true;
    else if (c === "]") inClass = false;
    else if (c === "/" && !inClass) {
      j += 1;
      while (j < source.length && isIdentPart(source.charAt(j))) j += 1;
      return { closed: true, end: j };
    }
    j += 1;
  }
  return { closed: false, end: j };
}
function tokenizeNeutralSource(source) {
  return tokenizeNeutralSourceWithDiagnostics(source).tokens;
}
function tokenizeNeutralSourceWithDiagnostics(source) {
  const tokens2 = [];
  const ambiguities = [];
  const templateDepths = [];
  let braceDepth = 0;
  let i = 0;
  while (i < source.length) {
    const ch = source.charAt(i);
    if (isSpace(ch)) {
      i += 1;
      continue;
    }
    if (ch === "/" && source.charAt(i + 1) === "/") {
      while (i < source.length && source.charAt(i) !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && source.charAt(i + 1) === "*") {
      i += 2;
      while (i < source.length && !(source.charAt(i) === "*" && source.charAt(i + 1) === "/")) i += 1;
      i += 2;
      continue;
    }
    if (ch === "/") {
      const reading = readSlashAs(tokens2[tokens2.length - 1], tokens2[tokens2.length - 2]);
      if (reading === "regex") {
        const scan = scanRegexLiteral(source, i);
        if (scan.closed) {
          i = scan.end;
          continue;
        }
      } else if (reading === "ambiguous_division") {
        const scan = scanRegexLiteral(source, i);
        if (scan.closed) {
          const hidden = source.slice(i, scan.end);
          if (DEPENDENCY_WORD.test(hidden)) {
            ambiguities.push({
              kind: "regex_or_division",
              hidden_text: hidden.length > 120 ? `${hidden.slice(0, 117)}...` : hidden
            });
          }
        }
      }
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      let body = "";
      while (j < source.length) {
        const c = source.charAt(j);
        if (c === "\\") {
          body += source.charAt(j + 1);
          j += 2;
          continue;
        }
        if (c === ch || c === "\n") break;
        body += c;
        j += 1;
      }
      tokens2.push({ kind: "string", value: body });
      i = j + 1;
      continue;
    }
    if (ch === "`") {
      let j = i + 1;
      let body = "";
      let opened = false;
      while (j < source.length) {
        const c = source.charAt(j);
        if (c === "\\") {
          body += source.charAt(j + 1);
          j += 2;
          continue;
        }
        if (c === "$" && source.charAt(j + 1) === "{") {
          opened = true;
          break;
        }
        if (c === "`") break;
        body += c;
        j += 1;
      }
      tokens2.push({ kind: "string", value: body });
      if (opened) {
        templateDepths.push(braceDepth);
        braceDepth += 1;
        tokens2.push({ kind: "punct", value: "{" });
        i = j + 2;
      } else {
        i = j + 1;
      }
      continue;
    }
    if (isIdentStart(ch) || ch === "\\" && readIdentifierEscape(source, i) !== void 0) {
      let j = i;
      let value = "";
      let escaped = false;
      while (j < source.length) {
        const c = source.charAt(j);
        if (c === "\\") {
          const decoded = readIdentifierEscape(source, j);
          if (decoded === void 0) break;
          value += decoded.char;
          escaped = true;
          j = decoded.end;
          continue;
        }
        if (!isIdentPart(c)) break;
        value += c;
        j += 1;
      }
      if (escaped) {
        ambiguities.push({
          kind: "escaped_identifier",
          hidden_text: `${source.slice(i, j)} decodes to ${value}`
        });
      }
      tokens2.push({ kind: "ident", value });
      i = j;
      continue;
    }
    if (ch === "\\") {
      ambiguities.push({
        kind: "undecodable_escape",
        hidden_text: source.slice(i, Math.min(i + 12, source.length))
      });
      tokens2.push({ kind: "punct", value: ch });
      i += 1;
      continue;
    }
    if (ch >= "0" && ch <= "9") {
      let j = i;
      while (j < source.length && (isIdentPart(source.charAt(j)) || source.charAt(j) === ".")) j += 1;
      tokens2.push({ kind: "ident", value: "0" });
      i = j;
      continue;
    }
    if (ch === "{") braceDepth += 1;
    if (ch === "}") {
      braceDepth -= 1;
      if (templateDepths.length > 0 && templateDepths[templateDepths.length - 1] === braceDepth) {
        templateDepths.pop();
        tokens2.push({ kind: "punct", value: "}" });
        let j = i + 1;
        let body = "";
        let reopened = false;
        while (j < source.length) {
          const c = source.charAt(j);
          if (c === "\\") {
            body += source.charAt(j + 1);
            j += 2;
            continue;
          }
          if (c === "$" && source.charAt(j + 1) === "{") {
            reopened = true;
            break;
          }
          if (c === "`") break;
          body += c;
          j += 1;
        }
        tokens2.push({ kind: "string", value: body });
        if (reopened) {
          templateDepths.push(braceDepth);
          braceDepth += 1;
          tokens2.push({ kind: "punct", value: "{" });
          i = j + 2;
        } else {
          i = j + 1;
        }
        continue;
      }
    }
    tokens2.push({ kind: "punct", value: ch });
    i += 1;
  }
  return { tokens: tokens2, ambiguities };
}
var OPENERS = "([{";
var CLOSERS = ")]}";
function bracketDelta(token) {
  if (token.kind !== "punct") return 0;
  if (OPENERS.indexOf(token.value) !== -1) return 1;
  if (CLOSERS.indexOf(token.value) !== -1) return -1;
  return 0;
}
var OPTIONAL_CALL = "optional_call";
function firstArgumentTokens(tokens2, openIndex) {
  const collected = [];
  let depth = 1;
  for (let j = openIndex + 1; j < tokens2.length; j += 1) {
    const token = tokens2[j];
    const delta = bracketDelta(token);
    if (delta > 0) depth += 1;
    else if (delta < 0) {
      depth -= 1;
      if (depth === 0) return collected;
    }
    if (depth === 1 && token.kind === "punct" && token.value === ",") return collected;
    collected.push(token);
  }
  return void 0;
}
function typedImportCastSpecifier(tokens2, openIndex) {
  let depth = 0;
  let close = -1;
  for (let i = openIndex; i < tokens2.length; i += 1) {
    const delta = bracketDelta(tokens2[i]);
    depth += delta;
    if (depth === 0 && delta < 0) {
      close = i;
      break;
    }
  }
  if (close === -1) return void 0;
  const [asTok, typeofTok, importTok, open, spec, end] = tokens2.slice(close + 1, close + 7);
  return asTok?.kind === "ident" && asTok.value === "as" && typeofTok?.kind === "ident" && typeofTok.value === "typeof" && importTok?.kind === "ident" && importTok.value === "import" && open?.kind === "punct" && open.value === "(" && spec?.kind === "string" && spec.value.length > 0 && end?.kind === "punct" && end.value === ")" ? spec.value : void 0;
}
function describeTokens(tokens2) {
  const rendered = tokens2.map((token) => token.kind === "string" ? `"${token.value}"` : token.value).join(" ");
  return rendered.length > 80 ? `${rendered.slice(0, 77)}...` : rendered;
}
function extractNeutralImportEdges(source) {
  const tokens2 = tokenizeNeutralSource(source);
  const edges = [];
  const seen = [];
  const push = (edge) => {
    const key = `${edge.kind}|${edge.specifier ?? ""}|${edge.form}|${edge.detail ?? ""}`;
    if (seen.indexOf(key) !== -1) return;
    seen.push(key);
    edges.push(edge);
  };
  const add = (specifier, form) => {
    if (specifier.length > 0) push({ kind: "resolved", specifier, form });
    else push({ kind: "unresolved", form, detail: "empty specifier" });
  };
  for (let index = 0; index < tokens2.length; index += 1) {
    const token = tokens2[index];
    if (token.kind !== "ident") continue;
    const isImport = token.value === "import";
    const isExport = token.value === "export";
    const isRequire = token.value === "require";
    if (!isImport && !isExport && !isRequire) continue;
    const next = tokens2[index + 1];
    if (next === void 0) {
      if (isRequire) push({ kind: "unresolved", form: "require", detail: "require used as a value" });
      continue;
    }
    const optional = next.kind === "punct" && next.value === "?" && tokens2[index + 2]?.kind === "punct" && tokens2[index + 2]?.value === "." && tokens2[index + 3]?.kind === "punct" && tokens2[index + 3]?.value === "(";
    const plainCall = next.kind === "punct" && next.value === "(";
    if ((isImport || isRequire) && (plainCall || optional)) {
      const callee = isImport ? "import" : "require";
      const form = optional ? `${callee}${OPTIONAL_CALL}` : `${callee}()`;
      const openIndex = optional ? index + 3 : index + 1;
      const argument = firstArgumentTokens(tokens2, openIndex);
      if (argument === void 0) {
        push({ kind: "unresolved", form, detail: "unterminated call" });
      } else if (argument.length === 0) {
        push({ kind: "unresolved", form, detail: "no argument" });
      } else if (argument.length === 1 && argument[0].kind === "string") {
        add(argument[0].value, form);
      } else {
        const cast = typedImportCastSpecifier(tokens2, openIndex);
        if (cast !== void 0) {
          add(cast, form);
        } else {
          push({
            kind: "unresolved",
            form,
            detail: `non-literal specifier: ${describeTokens(argument)}`
          });
        }
      }
      continue;
    }
    if (isRequire) {
      push({
        kind: "unresolved",
        form: "require",
        detail: `require used as a value (followed by ${describeTokens([next])})`
      });
      continue;
    }
    if (isImport && next.kind === "punct" && next.value === ".") continue;
    if (isImport && next.kind === "string") {
      add(next.value, "import");
      continue;
    }
    let depth = 0;
    for (let j = index + 1; j < tokens2.length; j += 1) {
      const candidate = tokens2[j];
      const delta = bracketDelta(candidate);
      if (delta < 0 && depth === 0) break;
      depth += delta;
      if (depth > 0) continue;
      if (candidate.kind === "punct" && candidate.value === ";") break;
      if (candidate.kind === "ident" && (candidate.value === "import" || candidate.value === "export")) {
        break;
      }
      if (candidate.kind === "ident" && candidate.value === "from") {
        const specifier = tokens2[j + 1];
        if (specifier !== void 0 && specifier.kind === "string") {
          add(specifier.value, isExport ? "export from" : "import from");
        }
        break;
      }
    }
  }
  return edges;
}
var NEUTRAL_PURE_INTRINSIC_ROOTS = neutralFreeze([
  "Object",
  "Array",
  "String",
  "Number",
  "Boolean",
  "Math",
  "JSON",
  "RegExp",
  "Error",
  "TypeError",
  "RangeError",
  "SyntaxError",
  "Map",
  "Set",
  "Symbol",
  "isNaN",
  "isFinite",
  "parseInt",
  "parseFloat",
  "NaN",
  "Infinity",
  "undefined"
]);
var NEUTRAL_LANGUAGE_WORDS = neutralFreeze([
  // statement + expression keywords
  "import",
  "export",
  "from",
  "as",
  "default",
  "const",
  "let",
  "var",
  "function",
  "class",
  "extends",
  "implements",
  "return",
  "if",
  "else",
  "for",
  "while",
  "do",
  "switch",
  "case",
  "break",
  "continue",
  "new",
  "delete",
  "typeof",
  "instanceof",
  "in",
  "of",
  "void",
  "null",
  "true",
  "false",
  "throw",
  "try",
  "catch",
  "finally",
  "yield",
  "await",
  "async",
  "static",
  "public",
  "private",
  "protected",
  "readonly",
  "abstract",
  "declare",
  "namespace",
  "enum",
  "get",
  "set",
  "with",
  "debugger",
  "label",
  // type-level vocabulary (erased at runtime)
  "type",
  "interface",
  "keyof",
  "infer",
  "is",
  "asserts",
  "satisfies",
  "unique",
  "out",
  "override",
  "accessor",
  "using",
  "string",
  "number",
  "boolean",
  "unknown",
  "any",
  "never",
  "object",
  "symbol",
  "bigint",
  "Record",
  "Readonly",
  "Partial",
  "Required",
  "Pick",
  "Omit",
  "Exclude",
  "Extract",
  "ReturnType",
  "Parameters",
  "NonNullable",
  "Awaited"
]);
function isNeutralLanguageWord(name) {
  return NEUTRAL_LANGUAGE_WORDS.indexOf(name) !== -1;
}
function isNumericToken(token) {
  const first = token.value.charAt(0);
  return first >= "0" && first <= "9";
}
function isTypeDeclarationHead(tokens2, index) {
  const token = tokens2[index];
  if (token === void 0 || token.kind !== "ident" || token.value !== "module") return false;
  const previous = tokens2[index - 1];
  if (previous !== void 0 && previous.kind === "ident" && previous.value === "declare") return true;
  const next = tokens2[index + 1];
  return next !== void 0 && next.kind === "string";
}
var NEUTRAL_VALUE_START_PUNCT = "=,([:;{}|&?>!+-*/%<~^";
var NEUTRAL_NON_CALLEE_WORDS = [
  "if",
  "while",
  "for",
  "switch",
  "catch",
  "do",
  "with",
  "return",
  "typeof",
  "instanceof",
  "in",
  "of",
  "void",
  "delete",
  "new",
  "yield",
  "await",
  "case",
  "else",
  "throw",
  "function",
  "import",
  "export",
  "as",
  "satisfies"
];
function matchingCloseIndex(tokens2, openIndex) {
  let depth = 0;
  for (let j = openIndex; j < tokens2.length; j += 1) {
    const delta = bracketDelta(tokens2[j]);
    if (delta > 0) depth += 1;
    else if (delta < 0) {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return -1;
}
function isPunct(token, value) {
  return token !== void 0 && token.kind === "punct" && token.value === value;
}
function isParameterList(tokens2, openIndex) {
  const close = matchingCloseIndex(tokens2, openIndex);
  if (close === -1) return false;
  const previous = tokens2[openIndex - 1];
  const beforePrevious = tokens2[openIndex - 2];
  if (previous !== void 0 && previous.kind === "ident" && previous.value === "function") return true;
  if (previous !== void 0 && previous.kind === "ident" && beforePrevious !== void 0 && beforePrevious.kind === "ident" && beforePrevious.value === "function") {
    return true;
  }
  const atValueStart = previous === void 0 || previous.kind === "punct" && NEUTRAL_VALUE_START_PUNCT.indexOf(previous.value) !== -1;
  if (!atValueStart) return false;
  const arrow = isPunct(tokens2[close + 1], "=") && isPunct(tokens2[close + 2], ">");
  const annotated = isPunct(tokens2[close + 1], ":");
  return arrow || annotated;
}
function pushUnique(list, value) {
  if (value.length > 0 && list.indexOf(value) === -1) list.push(value);
}
function collectParameterNames(tokens2, openIndex, close, into) {
  let expectBinding = true;
  for (let j = openIndex + 1; j < close; j += 1) {
    const token = tokens2[j];
    if (token.kind === "punct") {
      if (token.value === ",") expectBinding = true;
      else if (token.value === ":" || token.value === "=" || token.value === ".") expectBinding = false;
      continue;
    }
    if (token.kind === "string") {
      expectBinding = false;
      continue;
    }
    if (expectBinding && !isNeutralLanguageWord(token.value)) {
      pushUnique(into, token.value);
      expectBinding = false;
    }
  }
}
function collectTypeParameterNames(tokens2, openIndex, into) {
  let depth = 0;
  let expectBinding = true;
  for (let j = openIndex; j < tokens2.length; j += 1) {
    const token = tokens2[j];
    if (token.kind === "punct") {
      if (token.value === "<") depth += 1;
      else if (token.value === ">") {
        depth -= 1;
        if (depth === 0) return;
      } else if (token.value === "," && depth === 1) expectBinding = true;
      else if (token.value === "(" || token.value === "{" || token.value === ";") return;
      continue;
    }
    if (token.kind !== "ident") continue;
    if (expectBinding && !isNeutralLanguageWord(token.value)) {
      pushUnique(into, token.value);
      expectBinding = false;
    }
  }
}
function collectImportBindings(tokens2, importIndex, into) {
  for (let j = importIndex + 1; j < tokens2.length; j += 1) {
    const token = tokens2[j];
    if (token.kind === "string") return;
    if (token.kind === "punct" && (token.value === ";" || token.value === "(")) return;
    if (token.kind !== "ident") continue;
    if (token.value === "from") return;
    if (!isNeutralLanguageWord(token.value)) pushUnique(into, token.value);
  }
}
function collectDeclaratorNames(tokens2, keywordIndex, into) {
  let depth = 0;
  let annotating = false;
  for (let j = keywordIndex + 1; j < tokens2.length; j += 1) {
    const token = tokens2[j];
    const delta = bracketDelta(token);
    if (delta < 0 && depth === 0) return;
    if (token.kind === "punct") {
      if (depth === 0 && (token.value === ";" || token.value === "=")) return;
      if (depth === 0 && token.value === ":") annotating = true;
      if (depth === 0 && token.value === ",") annotating = false;
      depth += delta;
      continue;
    }
    if (token.kind === "string") continue;
    if (token.value === "of" || token.value === "in") return;
    if (!annotating && !isNeutralLanguageWord(token.value)) pushUnique(into, token.value);
  }
}
function collectNeutralBoundNames(tokens2) {
  const bound = [];
  for (let i = 0; i < tokens2.length; i += 1) {
    const token = tokens2[i];
    if (token.kind === "punct") {
      if (token.value === "(" && isParameterList(tokens2, i)) {
        collectParameterNames(tokens2, i, matchingCloseIndex(tokens2, i), bound);
      }
      continue;
    }
    if (token.kind !== "ident") continue;
    if (isPunct(tokens2[i + 1], "=") && isPunct(tokens2[i + 2], ">") && !isNeutralLanguageWord(token.value)) {
      pushUnique(bound, token.value);
    }
    if (token.value === "import") {
      collectImportBindings(tokens2, i, bound);
      continue;
    }
    if (token.value === "function" || token.value === "class" || token.value === "interface" || token.value === "type" || token.value === "enum" || token.value === "namespace") {
      const name = tokens2[i + 1];
      if (name !== void 0 && name.kind === "ident") {
        pushUnique(bound, name.value);
        if (isPunct(tokens2[i + 2], "<")) collectTypeParameterNames(tokens2, i + 2, bound);
      }
      continue;
    }
    if (token.value === "catch" && isPunct(tokens2[i + 1], "(")) {
      const binding = tokens2[i + 2];
      if (binding !== void 0 && binding.kind === "ident") pushUnique(bound, binding.value);
      continue;
    }
    if (token.value === "const" || token.value === "let" || token.value === "var") {
      collectDeclaratorNames(tokens2, i, bound);
      continue;
    }
  }
  return bound;
}
function describeCallee(tokens2, openIndex) {
  const from = openIndex - 6 < 0 ? 0 : openIndex - 6;
  return describeTokens(tokens2.slice(from, openIndex + 1));
}
var NEUTRAL_PROTOTYPE_CHAIN_PROPERTIES = neutralFreeze([
  "constructor",
  "prototype",
  "__proto__"
]);
var NEUTRAL_REFLECTION_METHOD_NAMES = neutralFreeze([
  "getPrototypeOf",
  "setPrototypeOf",
  "getOwnPropertyDescriptor",
  "getOwnPropertyDescriptors",
  "getOwnPropertyNames",
  "getOwnPropertySymbols",
  "defineProperty",
  "bind",
  "call",
  "apply"
]);
function matchingOpenIndex(tokens2, closeIndex) {
  let depth = 0;
  for (let j = closeIndex; j >= 0; j -= 1) {
    const delta = bracketDelta(tokens2[j]);
    if (delta < 0) depth += 1;
    else if (delta > 0) {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return -1;
}
function isMemberAccessBracket(tokens2, openIndex) {
  if (isPunct(tokens2[openIndex + 1], "]")) return false;
  const previous = tokens2[openIndex - 1];
  if (previous === void 0) return false;
  if (previous.kind === "string") return true;
  if (previous.kind === "punct") {
    if (previous.value === "]" || previous.value === ")") return true;
    return previous.value === "." && isPunct(tokens2[openIndex - 2], "?");
  }
  return !isNeutralLanguageWord(previous.value);
}
function baseEndIndex(tokens2, at) {
  if (isPunct(tokens2[at - 1], ".") && isPunct(tokens2[at - 2], "?")) return at - 3;
  return at - 1;
}
function resolveBaseRoot(tokens2, endIndex, classify) {
  if (endIndex < 0) return { kind: "unresolvable", detail: "no base expression" };
  const token = tokens2[endIndex];
  if (token === void 0) return { kind: "unresolvable", detail: "no base expression" };
  if (token.kind === "string") {
    return { kind: "unresolvable", detail: "string literal base" };
  }
  if (token.kind === "ident") {
    if (isNumericToken(token)) return { kind: "unresolvable", detail: "numeric literal base" };
    if (isPunct(tokens2[endIndex - 1], ".")) {
      const objectEnd = isPunct(tokens2[endIndex - 2], "?") ? endIndex - 3 : endIndex - 2;
      return resolveBaseRoot(tokens2, objectEnd, classify);
    }
    if (isNeutralLanguageWord(token.value)) {
      return { kind: "unresolvable", detail: `keyword base ${token.value}` };
    }
    return classify(token.value);
  }
  if (token.value === "]") {
    const open = matchingOpenIndex(tokens2, endIndex);
    if (open <= 0) return { kind: "unresolvable", detail: "unbalanced bracket base" };
    if (isMemberAccessBracket(tokens2, open)) {
      return resolveBaseRoot(tokens2, baseEndIndex(tokens2, open), classify);
    }
    return { kind: "unresolvable", detail: "array literal base" };
  }
  if (token.value === ")") {
    const open = matchingOpenIndex(tokens2, endIndex);
    if (open <= 0) return { kind: "unresolvable", detail: "unbalanced parenthesis base" };
    const before = tokens2[open - 1];
    if (before !== void 0 && before.kind === "ident" && !isNumericToken(before) && NEUTRAL_NON_CALLEE_WORDS.indexOf(before.value) === -1 && !isNeutralLanguageWord(before.value)) {
      return resolveBaseRoot(tokens2, open - 1, classify);
    }
    if (before !== void 0 && before.kind === "punct" && (before.value === ")" || before.value === "]")) {
      return { kind: "unresolvable", detail: "call on an unresolvable callee" };
    }
    const first = tokens2[open + 1];
    if (first === void 0) return { kind: "unresolvable", detail: "empty group base" };
    if (first.kind === "ident" && first.value === "typeof") return { kind: "type_position" };
    if (first.kind === "ident" && first.value === "new") {
      return { kind: "unresolvable", detail: "constructed-value base" };
    }
    if (first.kind === "ident" && !isNumericToken(first) && !isNeutralLanguageWord(first.value)) {
      return classify(first.value);
    }
    return { kind: "unresolvable", detail: "literal or computed group base" };
  }
  return { kind: "unresolvable", detail: `base token ${token.value}` };
}
function usageAt(tokens2, index) {
  const next = tokens2[index + 1];
  if (next === void 0 || next.kind !== "punct") return "reference";
  if (next.value === "(") return "call";
  if (next.value === ".") return "member";
  if (next.value === "[") return "computed_member";
  if (next.value === "?" && (isPunct(tokens2[index + 2], ".") || isPunct(tokens2[index + 2], "("))) {
    return "optional_member";
  }
  return "reference";
}
function isAssignmentEquals(tokens2, index) {
  const token = tokens2[index];
  if (token === void 0 || token.kind !== "punct" || token.value !== "=") return false;
  if (isPunct(tokens2[index + 1], "=") || isPunct(tokens2[index + 1], ">")) return false;
  const previous = tokens2[index - 1];
  if (previous !== void 0 && previous.kind === "punct") {
    return "=!<>+-*/%&|^".indexOf(previous.value) === -1;
  }
  return true;
}
function findAssignmentEquals(tokens2, start) {
  let depth = 0;
  for (let j = start; j < tokens2.length; j += 1) {
    const delta = bracketDelta(tokens2[j]);
    if (delta < 0 && depth === 0) return -1;
    depth += delta;
    if (depth !== 0) continue;
    if (isPunct(tokens2[j], ";")) return -1;
    if (isAssignmentEquals(tokens2, j)) return j;
  }
  return -1;
}
function statementEnd(tokens2, start) {
  let depth = 0;
  for (let j = start; j < tokens2.length; j += 1) {
    const delta = bracketDelta(tokens2[j]);
    if (delta < 0 && depth === 0) return j;
    depth += delta;
    if (depth === 0 && isPunct(tokens2[j], ";")) return j;
  }
  return tokens2.length;
}
function findFunctionBodyOpen(tokens2, start) {
  let j = start;
  while (j < tokens2.length) {
    if (isPunct(tokens2[j], ";")) return -1;
    if (isPunct(tokens2[j], "(")) {
      const close = matchingCloseIndex(tokens2, j);
      if (close === -1) return -1;
      j = close + 1;
      break;
    }
    j += 1;
  }
  while (j < tokens2.length) {
    if (isPunct(tokens2[j], ";")) return -1;
    if (isPunct(tokens2[j], "{")) {
      const close = matchingCloseIndex(tokens2, j);
      if (close === -1) return -1;
      const after = tokens2[close + 1];
      const annotation = after !== void 0 && after.kind === "punct" && (after.value === "{" || after.value === "|" || after.value === "&");
      if (!annotation) return j;
      j = close + 1;
      continue;
    }
    j += 1;
  }
  return -1;
}
function collectBindingInitializers(tokens2) {
  const out = [];
  for (let i = 0; i < tokens2.length; i += 1) {
    const token = tokens2[i];
    if (token.kind !== "ident") continue;
    if (token.value === "const" || token.value === "let" || token.value === "var") {
      const names = [];
      collectDeclaratorNames(tokens2, i, names);
      const equals = findAssignmentEquals(tokens2, i + 1);
      if (equals !== -1 && names.length > 0) {
        out.push({ names, from: equals + 1, to: statementEnd(tokens2, equals + 1) });
      }
      continue;
    }
    if (token.value === "function") {
      const name = tokens2[i + 1];
      if (name !== void 0 && name.kind === "ident" && !isNeutralLanguageWord(name.value)) {
        const open = findFunctionBodyOpen(tokens2, i + 2);
        const close = open === -1 ? -1 : matchingCloseIndex(tokens2, open);
        if (open !== -1 && close !== -1) out.push({ names: [name.value], from: open + 1, to: close });
      }
      continue;
    }
    if (isNeutralLanguageWord(token.value) || isNumericToken(token)) continue;
    if (isPunct(tokens2[i - 1], ".")) continue;
    if (!isAssignmentEquals(tokens2, i + 1)) continue;
    out.push({ names: [token.value], from: i + 2, to: statementEnd(tokens2, i + 2) });
  }
  return out;
}
function rangeReferencesDerived(tokens2, from, to, derived) {
  for (let j = from; j < to && j < tokens2.length; j += 1) {
    const token = tokens2[j];
    if (token.kind !== "ident") continue;
    if (isPunct(tokens2[j - 1], ".")) continue;
    if (isPunct(tokens2[j + 1], ":")) continue;
    if (derived.indexOf(token.value) !== -1) return token.value;
  }
  return void 0;
}
function capabilityOrigins(tokens2, bound, classify) {
  const origins = [];
  for (let i = 0; i < tokens2.length; i += 1) {
    const token = tokens2[i];
    if (token.kind === "punct" && token.value === "(" && !isParameterList(tokens2, i)) {
      const optional = isPunct(tokens2[i - 1], ".") && isPunct(tokens2[i - 2], "?");
      const previous = optional ? tokens2[i - 3] : tokens2[i - 1];
      if (previous !== void 0) {
        const form = previous.kind === "punct" && previous.value === "]" ? "computed_member_call" : previous.kind === "punct" && previous.value === ")" ? "call_result_call" : previous.kind === "string" ? "literal_call" : "";
        if (form.length > 0) {
          origins.push({
            index: i,
            kind: "indirect",
            form,
            detail: describeCallee(tokens2, i),
            name: form,
            usage: "call"
          });
        }
      }
    }
    if (token.kind === "punct" && token.value === "[" && isMemberAccessBracket(tokens2, i)) {
      const root = resolveBaseRoot(tokens2, baseEndIndex(tokens2, i), classify);
      if (root.kind === "unresolvable") {
        origins.push({
          index: i,
          kind: "reach",
          form: "computed_member_reach",
          detail: `${describeCallee(tokens2, i)} \u2014 ${root.detail}`,
          name: root.detail,
          usage: "computed_member"
        });
      }
    }
    if (token.kind !== "ident") continue;
    if (isPunct(tokens2[i - 1], ".") && NEUTRAL_PROTOTYPE_CHAIN_PROPERTIES.indexOf(token.value) !== -1) {
      origins.push({
        index: i,
        kind: "reach",
        form: "prototype_chain_reach",
        detail: describeCallee(tokens2, i),
        name: token.value,
        usage: "member"
      });
      continue;
    }
    if (NEUTRAL_REFLECTION_METHOD_NAMES.indexOf(token.value) !== -1 && isPunct(tokens2[i + 1], "(")) {
      origins.push({
        index: i,
        kind: "reach",
        form: "reflection_call_reach",
        detail: describeCallee(tokens2, i + 1),
        name: token.value,
        usage: "call"
      });
      continue;
    }
    if (isPunct(tokens2[i - 1], ".")) continue;
    if (isPunct(tokens2[i + 1], ":")) continue;
    if (isPunct(tokens2[i + 1], "?") && isPunct(tokens2[i + 2], ":")) continue;
    if (isNumericToken(token)) continue;
    if (isNeutralLanguageWord(token.value)) continue;
    if (isTypeDeclarationHead(tokens2, i)) continue;
    if (NEUTRAL_PURE_INTRINSIC_ROOTS.indexOf(token.value) !== -1) continue;
    if (bound.indexOf(token.value) !== -1) continue;
    origins.push({
      index: i,
      kind: "ambient",
      form: "ambient_reference",
      detail: token.value,
      name: token.value,
      usage: usageAt(tokens2, i)
    });
  }
  return origins;
}
function analyzeNeutralCapabilityUse(source) {
  const tokens2 = tokenizeNeutralSource(source);
  const bound = collectNeutralBoundNames(tokens2);
  const initializers = collectBindingInitializers(tokens2);
  const derived = [];
  const classify = (name) => {
    if (derived.indexOf(name) !== -1) {
      return { kind: "unresolvable", detail: `capability-derived binding ${name}` };
    }
    if (bound.indexOf(name) !== -1) return { kind: "local", name };
    if (NEUTRAL_PURE_INTRINSIC_ROOTS.indexOf(name) !== -1) return { kind: "intrinsic", name };
    return { kind: "unresolvable", detail: `ambient binding ${name}` };
  };
  const originOf = [];
  let origins = capabilityOrigins(tokens2, bound, classify);
  for (let pass = 0; pass <= initializers.length; pass += 1) {
    let changed = false;
    for (const initializer of initializers) {
      const carried = origins.find(
        (origin) => origin.index >= initializer.from && origin.index < initializer.to
      );
      const alias = rangeReferencesDerived(tokens2, initializer.from, initializer.to, derived);
      if (carried === void 0 && alias === void 0) continue;
      const reason = carried !== void 0 ? `${carried.form}: ${carried.detail}` : `alias of ${alias ?? ""}`;
      for (const name of initializer.names) {
        if (derived.indexOf(name) !== -1) continue;
        derived.push(name);
        originOf.push(reason);
        changed = true;
      }
    }
    if (!changed) break;
    origins = capabilityOrigins(tokens2, bound, classify);
  }
  const indirect = [];
  const ambient = [];
  const reaches = [];
  const seen = [];
  for (const origin of origins) {
    const key = `${origin.kind}|${origin.form}|${origin.detail}|${origin.usage}`;
    if (seen.indexOf(key) !== -1) continue;
    seen.push(key);
    if (origin.kind === "indirect") {
      indirect.push({ form: origin.form, detail: origin.detail });
    } else if (origin.kind === "ambient") {
      ambient.push({ name: origin.name, usage: origin.usage });
    } else {
      reaches.push({ form: origin.form, detail: origin.detail });
    }
  }
  const aliases = [];
  const seenAlias = [];
  for (let i = 0; i < tokens2.length; i += 1) {
    const token = tokens2[i];
    if (token.kind !== "ident") continue;
    if (isPunct(tokens2[i - 1], ".")) continue;
    if (isPunct(tokens2[i + 1], ":")) continue;
    const at = derived.indexOf(token.value);
    if (at === -1) continue;
    const usage2 = usageAt(tokens2, i);
    if (usage2 === "reference") continue;
    const key = `${token.value}|${usage2}`;
    if (seenAlias.indexOf(key) !== -1) continue;
    seenAlias.push(key);
    aliases.push({ name: token.value, usage: usage2, origin: originOf[at] ?? "capability-derived" });
  }
  return { indirect, ambient, reaches, aliases };
}
function isIntraCoreSpecifier(specifier) {
  if (specifier.charAt(0) !== ".") return false;
  const tail = specifier.replace(/^\.\//, "");
  if (tail.indexOf("/") !== -1) return false;
  const withExtension = tail.endsWith(".ts") ? tail : `${tail}.ts`;
  return NEUTRAL_CORE_MEMBERS.indexOf(withExtension) !== -1;
}
function evaluateNeutralCoreBoundary(files) {
  const declared = NEUTRAL_CORE_MEMBERS;
  const suppliedPaths = files.map((file) => file.path);
  const missingMembers = declared.filter((member) => suppliedPaths.indexOf(member) === -1);
  const undeclaredFiles = suppliedPaths.filter((supplied) => declared.indexOf(supplied) === -1);
  const forbidden = [];
  const unclassified = [];
  const intraCore = [];
  const unresolved = [];
  const ambiguous = [];
  const indirectCallees = [];
  const ambientCapabilities = [];
  const capabilityReaches = [];
  const capabilityAliases = [];
  for (const file of files) {
    for (const ambiguity of tokenizeNeutralSourceWithDiagnostics(file.source).ambiguities) {
      ambiguous.push({
        importer: file.path,
        kind: ambiguity.kind,
        hidden_text: ambiguity.hidden_text
      });
    }
    const capability2 = analyzeNeutralCapabilityUse(file.source);
    for (const callee of capability2.indirect) {
      indirectCallees.push({ importer: file.path, form: callee.form, detail: callee.detail });
    }
    for (const reference of capability2.ambient) {
      ambientCapabilities.push({
        importer: file.path,
        name: reference.name,
        usage: reference.usage
      });
    }
    for (const reach of capability2.reaches) {
      capabilityReaches.push({ importer: file.path, form: reach.form, detail: reach.detail });
    }
    for (const alias of capability2.aliases) {
      capabilityAliases.push({
        importer: file.path,
        name: alias.name,
        usage: alias.usage,
        origin: alias.origin
      });
    }
    for (const edge of extractNeutralImportEdges(file.source)) {
      if (edge.kind === "unresolved" || edge.specifier === void 0) {
        unresolved.push({
          importer: file.path,
          form: edge.form,
          detail: edge.detail ?? "unresolved specifier"
        });
        continue;
      }
      const specifier = edge.specifier;
      const matcher = NEUTRAL_FORBIDDEN_BOUNDARY_MATCHERS.find(
        (candidate) => candidate.pattern.test(specifier)
      );
      if (matcher !== void 0) {
        forbidden.push({
          importer: file.path,
          specifier,
          matcher_id: matcher.id,
          boundary: matcher.boundary
        });
        continue;
      }
      if (isIntraCoreSpecifier(specifier)) {
        intraCore.push({ importer: file.path, specifier });
        continue;
      }
      unclassified.push({ importer: file.path, specifier });
    }
  }
  const edgeCount = forbidden.length + unclassified.length + intraCore.length + unresolved.length;
  const facts = {
    declared_members: [...declared],
    missing_members: missingMembers,
    undeclared_files: undeclaredFiles,
    node_count: suppliedPaths.length,
    edge_count: edgeCount,
    intra_core_edges: intraCore,
    forbidden_edges: forbidden,
    unclassified_edges: unclassified,
    unresolved_edges: unresolved,
    source_ambiguities: ambiguous,
    indirect_callees: indirectCallees,
    ambient_capabilities: ambientCapabilities,
    capability_reaches: capabilityReaches,
    capability_aliases: capabilityAliases,
    pure_intrinsic_roots: [...NEUTRAL_PURE_INTRINSIC_ROOTS],
    prototype_chain_properties: [...NEUTRAL_PROTOTYPE_CHAIN_PROPERTIES],
    reflection_method_names: [...NEUTRAL_REFLECTION_METHOD_NAMES]
  };
  if (missingMembers.length > 0 || undeclaredFiles.length > 0) {
    return neutralOutcome({
      type: "guild.boundary_outcome.v1",
      disposition: "failed",
      reason_code: "boundary_membership_mismatch",
      assertions: [
        "the scanned file set must equal the declared core membership",
        "a partial scan cannot prove closure"
      ],
      facts
    });
  }
  if (forbidden.length > 0) {
    return neutralOutcome({
      type: "guild.boundary_outcome.v1",
      disposition: "failed",
      reason_code: "boundary_forbidden_edge",
      assertions: [
        "no core-to-concrete dependency edge exists",
        "dynamic and re-export edges are included"
      ],
      facts
    });
  }
  if (unresolved.length > 0) {
    return neutralOutcome({
      type: "guild.boundary_outcome.v1",
      disposition: "failed",
      reason_code: "boundary_unresolved_edge",
      assertions: [
        "every dependency edge must resolve to a destination the scan can classify",
        "a runtime-computed specifier cannot be proven to stay inside the core",
        "an unresolvable edge is closure unproven, never closure proven"
      ],
      facts
    });
  }
  if (ambientCapabilities.length > 0) {
    return neutralOutcome({
      type: "guild.boundary_outcome.v1",
      disposition: "failed",
      reason_code: "boundary_ambient_capability",
      assertions: [
        "a core member may reference only what it declares, imports, or draws from the pure-intrinsic allowlist",
        "an ambient binding is a capability the closure argument never covered",
        "the allowlist is closed, so an unanticipated intrinsic fails rather than passes"
      ],
      facts
    });
  }
  if (capabilityReaches.length > 0) {
    return neutralOutcome({
      type: "guild.boundary_outcome.v1",
      disposition: "failed",
      reason_code: "boundary_capability_reach",
      assertions: [
        "a computed member access must hang off a base the scan can name as a local binding or a pure intrinsic",
        "the prototype chain is a capability: constructor, prototype, and __proto__ reach the Function evaluator from any object",
        "getPrototypeOf, getOwnPropertyDescriptor, bind, call, and apply hand back a prototype, a descriptor, or a re-bound function",
        "a capability the scan cannot name is a capability it cannot bound"
      ],
      facts
    });
  }
  if (indirectCallees.length > 0) {
    return neutralOutcome({
      type: "guild.boundary_outcome.v1",
      disposition: "failed",
      reason_code: "boundary_indirect_callee",
      assertions: [
        "every call must have a callee the scan can reduce to a named destination",
        "a computed-member, call-result, or literal callee is decided at runtime and cannot be proven to stay inside the core",
        "an unresolvable callee is closure unproven, never closure proven"
      ],
      facts
    });
  }
  if (capabilityAliases.length > 0) {
    return neutralOutcome({
      type: "guild.boundary_outcome.v1",
      disposition: "failed",
      reason_code: "boundary_capability_alias",
      assertions: [
        "a value that flowed from a capability reach stays a capability however many bindings it passes through",
        "binding a computed loader or an evaluator to a local name before calling it is not a different act",
        "provenance is followed to a fixpoint through declaration, destructuring, assignment, and local-function return"
      ],
      facts
    });
  }
  if (ambiguous.length > 0) {
    return neutralOutcome({
      type: "guild.boundary_outcome.v1",
      disposition: "failed",
      reason_code: "boundary_ambiguous_source",
      assertions: [
        "the source must lex unambiguously wherever the reading could hide an edge",
        "a regex-versus-division ambiguity spanning an import or require is not resolved by guess",
        "an escaped identifier decodes, and is still reported: escaping a name in a core member exists only to defeat a recognizer"
      ],
      facts
    });
  }
  if (unclassified.length > 0) {
    return neutralOutcome({
      type: "guild.boundary_outcome.v1",
      disposition: "failed",
      reason_code: "boundary_unclassified_edge",
      assertions: [
        "unclassified destinations fail the verdict",
        "the core is closed under import: only declared members are reachable"
      ],
      facts
    });
  }
  return neutralOutcome({
    type: "guild.boundary_outcome.v1",
    disposition: "succeeded",
    assertions: [
      "no core-to-concrete dependency edge exists",
      "dynamic and re-export edges are included",
      "every edge resolved to a declared core member",
      "no lexical ambiguity could have hidden an edge",
      "every callee reduced to a declared, imported, or pure-intrinsic root",
      "no ambient binding is reached, so no host handle, clock, or evaluator is available",
      "every computed member access hangs off a base the scan named, and no prototype chain is walked",
      "no binding carries capability provenance, so no alias of a reach exists to call",
      "the core is closed under import AND capability, so no transitive escape exists"
    ],
    facts
  });
}

// src/domains/lifecycle/neutral-conformance-assembly.ts
var OWNER_MH02 = NEUTRAL_CORE_WAVE_OWNER.key;
var OWNER_MH03 = "W2/MH-03";
var OWNER_MH06 = "W1/MH-06";
var OWNER_MH07 = "W4/MH-07";
var OWNER_MH08 = "W4/MH-08";
var OWNER_MH09 = "W5/MH-09";
var NEUTRAL_SUITE_SCENARIO_OWNERSHIP = neutralFreeze([
  { stable_id: "MHRC-LIF-001", owner_key: OWNER_MH02 },
  { stable_id: "MHRC-LIF-002", owner_key: OWNER_MH02 },
  { stable_id: "MHRC-LIF-003", owner_key: OWNER_MH02 },
  { stable_id: "MHRC-LIF-004", owner_key: OWNER_MH02 },
  { stable_id: "MHRC-EVT-001", owner_key: OWNER_MH03 },
  { stable_id: "MHRC-EVT-002", owner_key: OWNER_MH03 },
  { stable_id: "MHRC-SUP-001", owner_key: OWNER_MH09 },
  { stable_id: "MHRC-SUP-002", owner_key: OWNER_MH09 },
  { stable_id: "MHRC-SUP-003", owner_key: OWNER_MH09 },
  { stable_id: "MHRC-SUP-004", owner_key: OWNER_MH09 },
  { stable_id: "MHRC-SUP-005", owner_key: OWNER_MH09 },
  { stable_id: "MHRC-SUP-006", owner_key: OWNER_MH09 },
  { stable_id: "MHRC-UNS-001", owner_key: OWNER_MH03 },
  { stable_id: "MHRC-UNS-002", owner_key: OWNER_MH02 },
  { stable_id: "MHRC-UNS-003", owner_key: OWNER_MH03 },
  { stable_id: "MHRC-RCT-001", owner_key: OWNER_MH06 },
  { stable_id: "MHRC-RCT-002", owner_key: OWNER_MH06 },
  { stable_id: "MHRC-RCT-003", owner_key: OWNER_MH06 },
  { stable_id: "MHRC-RCT-004", owner_key: OWNER_MH06 },
  { stable_id: "MHRC-RCT-005", owner_key: OWNER_MH06 },
  { stable_id: "MHRC-MOD-001", owner_key: OWNER_MH07 },
  { stable_id: "MHRC-MOD-002", owner_key: OWNER_MH07 },
  { stable_id: "MHRC-MOD-003", owner_key: OWNER_MH07 },
  { stable_id: "MHRC-MOD-004", owner_key: OWNER_MH07 },
  { stable_id: "MHRC-STR-001", owner_key: OWNER_MH08 },
  { stable_id: "MHRC-STR-002", owner_key: OWNER_MH08 },
  { stable_id: "MHRC-STR-003", owner_key: OWNER_MH08 },
  { stable_id: "MHRC-STR-004", owner_key: OWNER_MH08 },
  { stable_id: "MHRC-VER-001", owner_key: OWNER_MH09 },
  { stable_id: "MHRC-VER-002", owner_key: OWNER_MH09 },
  { stable_id: "MHRC-VER-003", owner_key: OWNER_MH09 }
]);
var NEUTRAL_REQUIRED_SUITE_SCENARIO_COUNT = 31;
var NEUTRAL_CONFORMANCE_OWNER_KEYS = neutralFreeze([
  OWNER_MH02,
  OWNER_MH03,
  OWNER_MH06,
  OWNER_MH07,
  OWNER_MH08,
  OWNER_MH09
]);
var NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS = neutralFreeze(
  NEUTRAL_SUITE_SCENARIO_OWNERSHIP.map((registration) => registration.stable_id)
);
var OWNER_KEY_OF_SCENARIO = neutralFreeze(
  NEUTRAL_SUITE_SCENARIO_OWNERSHIP.map((registration) => registration.owner_key)
);
var ownerScenarioIds = {};
for (const ownerKey of NEUTRAL_CONFORMANCE_OWNER_KEYS) ownerScenarioIds[ownerKey] = [];
for (const registration of NEUTRAL_SUITE_SCENARIO_OWNERSHIP) {
  const bucket = ownerScenarioIds[registration.owner_key];
  if (bucket === void 0) {
    throw new Error(
      `neutral-conformance-assembly: ${registration.stable_id} names owner ${registration.owner_key}, which is not a declared owner`
    );
  }
  bucket.push(registration.stable_id);
}
var NEUTRAL_OWNER_SCENARIO_IDS = neutralFreeze(ownerScenarioIds);
var ownerScenarioCounts = {};
for (const ownerKey of NEUTRAL_CONFORMANCE_OWNER_KEYS) {
  ownerScenarioCounts[ownerKey] = ownerScenarioIds[ownerKey].length;
}
var NEUTRAL_CONFORMANCE_OWNER_SCENARIO_COUNTS = neutralFreeze(ownerScenarioCounts);
function assertSourceOwnedRegistry() {
  if (NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS.length !== NEUTRAL_REQUIRED_SUITE_SCENARIO_COUNT) {
    throw new Error(
      `neutral-conformance-assembly: the suite tuple holds ${NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS.length} ids, expected ${NEUTRAL_REQUIRED_SUITE_SCENARIO_COUNT}`
    );
  }
  const seen = [];
  for (const stableId2 of NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS) {
    if (seen.indexOf(stableId2) !== -1) {
      throw new Error(`neutral-conformance-assembly: duplicate stable id ${stableId2} in the suite tuple`);
    }
    seen.push(stableId2);
  }
  let total = 0;
  for (const ownerKey of NEUTRAL_CONFORMANCE_OWNER_KEYS) {
    total += NEUTRAL_CONFORMANCE_OWNER_SCENARIO_COUNTS[ownerKey];
  }
  if (total !== NEUTRAL_REQUIRED_SUITE_SCENARIO_COUNT) {
    throw new Error(
      `neutral-conformance-assembly: owner counts sum to ${total}, expected ${NEUTRAL_REQUIRED_SUITE_SCENARIO_COUNT}`
    );
  }
  const coreDeclared = NEUTRAL_CORE_SCENARIOS.map((scenario) => scenario.stable_id).slice().sort().join("|");
  const spineIds = NEUTRAL_OWNER_SCENARIO_IDS[OWNER_MH02];
  const spineDeclared = spineIds.slice().sort().join("|");
  if (coreDeclared !== spineDeclared) {
    throw new Error(
      `neutral-conformance-assembly: the ${OWNER_MH02} ids disagree with the core scenario registry (${spineDeclared} vs ${coreDeclared})`
    );
  }
  if (NEUTRAL_FULL_SUITE_SCENARIO_IDS.length !== NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS.length || NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS.some((id3, index) => NEUTRAL_FULL_SUITE_SCENARIO_IDS[index] !== id3)) {
    throw new Error(
      "neutral-conformance-assembly: the suite tuple disagrees with the core's full-suite decision tuple"
    );
  }
}
assertSourceOwnedRegistry();
var NEUTRAL_ASSEMBLY_PACKET_SCHEMA = "guild.conformance_owner_packet.v1";
var NEUTRAL_ASSEMBLY_REQUEST_MEMBERS = neutralFreeze(["claim", "packets"]);
var CONTROL_OWNER_MISSING = "owner_packet_missing";
var CONTROL_OWNER_DUPLICATED = "owner_packet_duplicated";
var CONTROL_OWNER_COUNT = "owner_scenario_count_mismatch";
var CONTROL_ID_DUPLICATED = "stable_id_duplicated";
var CONTROL_ID_FOREIGN = "stable_id_foreign";
var CONTROL_ID_OWNER_MISMATCH = "stable_id_owner_mismatch";
var CONTROL_RESULT_ORDER = "result_order_mismatch";
var CONTROL_SUITE_DRIFT = "suite_identity_drift";
var CONTROL_IDENTITY_MISMATCH = "evidence_identity_mismatch";
var CONTROL_CALLER_REQUIRED_SET = "caller_supplied_required_set";
var CONTROL_PACKET_SCHEMA = "packet_schema_unrecognized";
var CONTROL_IDENTITY_INCOMPLETE = "evidence_identity_incomplete";
var CONTROL_RESULT_CONTRACT = "result_contract_invalid";
var CONTROL_REQUEST_NOT_TEXT = "assembly_request_not_canonical_text";
var NEUTRAL_ASSEMBLY_REFUSAL_CONTROLS = neutralFreeze([
  CONTROL_OWNER_MISSING,
  CONTROL_OWNER_DUPLICATED,
  CONTROL_OWNER_COUNT,
  CONTROL_ID_DUPLICATED,
  CONTROL_ID_FOREIGN,
  CONTROL_ID_OWNER_MISMATCH,
  CONTROL_RESULT_ORDER,
  CONTROL_SUITE_DRIFT,
  CONTROL_IDENTITY_MISMATCH,
  CONTROL_CALLER_REQUIRED_SET,
  CONTROL_PACKET_SCHEMA,
  CONTROL_IDENTITY_INCOMPLETE,
  CONTROL_RESULT_CONTRACT,
  CONTROL_REQUEST_NOT_TEXT
]);
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
var FIELD_ABSENT = neutralFreeze({
  present: false,
  value: void 0
});
function readOwnField(value, field) {
  if (!isRecord(value)) return FIELD_ABSENT;
  const record = value;
  if (Object.keys(record).indexOf(field) === -1) return FIELD_ABSENT;
  return { present: true, value: record[field] };
}
function fieldOf(value, field) {
  return readOwnField(value, field).value;
}
var FRESHNESS_VOCABULARY = NEUTRAL_EVIDENCE_FRESHNESS_VERDICTS;
var CONTROL_IDENTITY = {
  source_commit: "7d1f0c6a4b93e28517ac6f30d5b8291e4c07ab63",
  package_hash: "sha256:3f9c1d8e2a640b57ef03c9d41a86b5720ed3f814c62a09bd57e1403f8ca92b6d",
  runtime_version: "guild-2.5.0",
  adapter_version: "guild.host_adapter.v1.0.0",
  host_id: "claude-code-cli",
  host_version: "2.5.0",
  platform: "darwin-arm64",
  contract_version: NEUTRAL_CONTRACT_VERSION,
  scenario_suite_id: NEUTRAL_SCENARIO_SUITE_ID,
  scenario_suite_version: NEUTRAL_SCENARIO_SUITE_VERSION,
  release_id: "rel-2026-08-18-a21s"
};
function controlIdentityWith(overrides) {
  const copy = {};
  for (const field of NEUTRAL_EVIDENCE_IDENTITY_FIELDS) {
    copy[field] = fieldOf(CONTROL_IDENTITY, field);
  }
  for (const key of Object.keys(overrides)) copy[key] = overrides[key];
  return copy;
}
var CONTROL_OTHER_IDENTITY = controlIdentityWith({
  source_commit: "2b840ce15fa9376d0c4e8b21af5730d96e1c48a7"
});
var CONTROL_CLAIMANT_ID = "guild.release-emitter";
var CONTROL_FORGED_OWNER_KEYS = neutralFreeze([
  "__proto__",
  "constructor"
]);
var CONTROL_CLAIM = {
  claimant_id: CONTROL_CLAIMANT_ID,
  activated_runtime: CONTROL_IDENTITY
};
function controlCommitment(sequence) {
  let hex2 = (sequence >>> 0).toString(16);
  while (hex2.length < 16) hex2 = `0${hex2}`;
  return `nec1:${hex2}`;
}
function controlResultFor(stableId2, overrides = {}) {
  const sequence = NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS.indexOf(stableId2) + 1;
  const result2 = {
    stable_id: stableId2,
    outcome_type: "guild.lifecycle_outcome.v1",
    disposition: "succeeded",
    reason_code: null,
    receipt_ref: `guild.receipt_ref.v1:a21s-control#${sequence}@${controlCommitment(sequence)}`,
    evidence_identity: CONTROL_IDENTITY,
    evidence_freshness: "fresh"
  };
  for (const key of Object.keys(overrides)) result2[key] = overrides[key];
  return result2;
}
function controlPacketFor(ownerKey, overrides = {}) {
  const declared = NEUTRAL_OWNER_SCENARIO_IDS[ownerKey];
  const ids = declared === void 0 ? [] : declared;
  const packet = {
    schema_version: NEUTRAL_ASSEMBLY_PACKET_SCHEMA,
    suite_id: NEUTRAL_SCENARIO_SUITE_ID,
    suite_version: NEUTRAL_SCENARIO_SUITE_VERSION,
    owner_key: ownerKey,
    evidence_identity: CONTROL_IDENTITY,
    stable_ids: ids.slice(),
    results: ids.map((stableId2) => controlResultFor(stableId2))
  };
  for (const key of Object.keys(overrides)) packet[key] = overrides[key];
  return packet;
}
function controlPackets() {
  return NEUTRAL_CONFORMANCE_OWNER_KEYS.map((ownerKey) => controlPacketFor(ownerKey));
}
function controlPacketsWith(ownerKey, replacement) {
  const packets = [];
  for (const key of NEUTRAL_CONFORMANCE_OWNER_KEYS) {
    if (key !== ownerKey) {
      packets.push(controlPacketFor(key));
      continue;
    }
    if (replacement !== null) packets.push(replacement);
  }
  return packets;
}
function controlIdsFor(ownerKey) {
  return NEUTRAL_OWNER_SCENARIO_IDS[ownerKey];
}
function controlPacketWithResultAt(ownerKey, position, replacement) {
  const ids = controlIdsFor(ownerKey);
  const results = ids.map((stableId2) => controlResultFor(stableId2));
  results[position] = replacement;
  return controlPacketFor(ownerKey, { results });
}
function controlThroughPrototype(value) {
  return Object.create(value);
}
function controlRequestText(packets, claim) {
  return neutralCanonicalJson({ packets, claim });
}
function refusesRawWith(implementation, request, control) {
  let result2;
  try {
    result2 = implementation(request);
  } catch {
    return false;
  }
  if (!isRecord(result2) || result2.evidence !== null) return false;
  const outcome = result2.outcome;
  if (!isRecord(outcome) || outcome.disposition !== "refused") return false;
  return fieldOf(outcome.facts, "refusal_control") === control;
}
function refusesWith(implementation, packets, claim, control) {
  let result2;
  try {
    result2 = implementation(controlRequestText(packets, claim));
  } catch {
    return false;
  }
  if (!isRecord(result2) || result2.evidence !== null) return false;
  const outcome = result2.outcome;
  if (!isRecord(outcome) || outcome.disposition !== "refused") return false;
  return fieldOf(outcome.facts, "refusal_control") === control;
}
function refusesSafely(implementation, packets, claim) {
  let result2;
  try {
    result2 = implementation(controlRequestText(packets, claim));
  } catch {
    return false;
  }
  if (!isRecord(result2) || result2.evidence !== null) return false;
  const outcome = result2.outcome;
  if (!isRecord(outcome) || outcome.disposition !== "refused") return false;
  const control = fieldOf(outcome.facts, "refusal_control");
  if (typeof control !== "string") return false;
  return NEUTRAL_ASSEMBLY_REFUSAL_CONTROLS.indexOf(control) !== -1;
}
function acceptedEvidence(implementation, packets, claim) {
  let result2;
  try {
    result2 = implementation(controlRequestText(packets, claim));
  } catch {
    return null;
  }
  if (!isRecord(result2) || !isRecord(result2.outcome)) return null;
  if (result2.outcome.disposition !== "succeeded") return null;
  return isRecord(result2.evidence) ? result2.evidence : null;
}
function sameIdList(actual, expected) {
  if (!Array.isArray(actual) || actual.length !== expected.length) return false;
  for (let index = 0; index < expected.length; index += 1) {
    if (actual[index] !== expected[index]) return false;
  }
  return true;
}
var NEUTRAL_ASSEMBLY_CONTROL_BATTERY = [
  {
    id: "A21S-C01-canonical-order",
    title: "six valid packets assemble into the 31 required ids, in contract order",
    check: (implementation) => {
      const shuffled = controlPackets().reverse();
      const evidence3 = acceptedEvidence(implementation, shuffled, CONTROL_CLAIM);
      if (evidence3 === null) return false;
      return sameIdList(
        evidence3.results.map((result2) => result2.stable_id),
        NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS
      ) && sameIdList(evidence3.required_scenario_ids, NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS);
    }
  },
  {
    id: "A21S-C02-owner-packet-missing",
    title: "an absent owner packet is refused, never treated as zero scenarios",
    check: (implementation) => refusesWith(
      implementation,
      controlPacketsWith(OWNER_MH08, null),
      CONTROL_CLAIM,
      CONTROL_OWNER_MISSING
    )
  },
  {
    id: "A21S-C03-owner-packet-duplicated",
    title: "two packets for one owner are refused",
    check: (implementation) => {
      const packets = controlPackets();
      packets.push(controlPacketFor(OWNER_MH06));
      return refusesWith(implementation, packets, CONTROL_CLAIM, CONTROL_OWNER_DUPLICATED);
    }
  },
  {
    id: "A21S-C04-owner-scenario-count",
    title: "an owner covering fewer scenarios than the closed table assigns it is refused",
    check: (implementation) => {
      const ids = controlIdsFor(OWNER_MH09);
      const short = ids.slice(0, ids.length - 1);
      const trimmed = controlPacketFor(OWNER_MH09, {
        stable_ids: short,
        results: short.map((stableId2) => controlResultFor(stableId2))
      });
      return refusesWith(
        implementation,
        controlPacketsWith(OWNER_MH09, trimmed),
        CONTROL_CLAIM,
        CONTROL_OWNER_COUNT
      );
    }
  },
  {
    id: "A21S-C05-stable-id-duplicated",
    title: "a repeated stable id is refused, not counted twice",
    check: (implementation) => {
      const ids = controlIdsFor(OWNER_MH07);
      const repeated = [ids[0], ids[0], ids[2], ids[3]];
      const duplicated = controlPacketFor(OWNER_MH07, {
        stable_ids: repeated,
        results: repeated.map((stableId2) => controlResultFor(stableId2))
      });
      return refusesWith(
        implementation,
        controlPacketsWith(OWNER_MH07, duplicated),
        CONTROL_CLAIM,
        CONTROL_ID_DUPLICATED
      );
    }
  },
  {
    id: "A21S-C06-stable-id-foreign",
    title: "an id outside the closed suite tuple is refused",
    check: (implementation) => {
      const ids = controlIdsFor(OWNER_MH03);
      const invented = [ids[0], ids[1], ids[2], "MHRC-CONTROL-FORGED-001"];
      const foreign = controlPacketFor(OWNER_MH03, {
        stable_ids: invented,
        results: invented.map((stableId2) => controlResultFor(stableId2))
      });
      return refusesWith(
        implementation,
        controlPacketsWith(OWNER_MH03, foreign),
        CONTROL_CLAIM,
        CONTROL_ID_FOREIGN
      );
    }
  },
  {
    id: "A21S-C07-stable-id-owner-mismatch",
    title: "an owner claiming another owner's id is refused",
    check: (implementation) => {
      const ids = controlIdsFor(OWNER_MH03);
      const poached = [ids[0], ids[1], ids[2], controlIdsFor(OWNER_MH06)[0]];
      const packet = controlPacketFor(OWNER_MH03, {
        stable_ids: poached,
        results: poached.map((stableId2) => controlResultFor(stableId2))
      });
      return refusesWith(
        implementation,
        controlPacketsWith(OWNER_MH03, packet),
        CONTROL_CLAIM,
        CONTROL_ID_OWNER_MISMATCH
      );
    }
  },
  {
    id: "A21S-C08-result-order-mismatch",
    title: "results not ordered against the packet's ids are refused",
    check: (implementation) => {
      const ids = controlIdsFor(OWNER_MH02);
      const misordered = [ids[1], ids[0], ...ids.slice(2)];
      const packet = controlPacketFor(OWNER_MH02, {
        results: misordered.map((stableId2) => controlResultFor(stableId2))
      });
      return refusesWith(
        implementation,
        controlPacketsWith(OWNER_MH02, packet),
        CONTROL_CLAIM,
        CONTROL_RESULT_ORDER
      );
    }
  },
  {
    id: "A21S-C09-suite-identity-drift",
    title: "a packet evaluated against another suite revision is refused",
    check: (implementation) => {
      const drifted = controlPacketFor(OWNER_MH08, { suite_version: "9.9.9" });
      return refusesWith(
        implementation,
        controlPacketsWith(OWNER_MH08, drifted),
        CONTROL_CLAIM,
        CONTROL_SUITE_DRIFT
      );
    }
  },
  {
    id: "A21S-C10-evidence-identity-mismatch",
    title: "an identity that disagrees across packets or with the claim is refused",
    check: (implementation) => {
      const other = controlPacketFor(OWNER_MH06, { evidence_identity: CONTROL_OTHER_IDENTITY });
      return refusesWith(
        implementation,
        controlPacketsWith(OWNER_MH06, other),
        CONTROL_CLAIM,
        CONTROL_IDENTITY_MISMATCH
      );
    }
  },
  {
    id: "A21S-C11-caller-required-set",
    title: "a caller that supplies its own required set is refused, even when it agrees",
    check: (implementation) => refusesWith(
      implementation,
      controlPackets(),
      {
        claimant_id: CONTROL_CLAIMANT_ID,
        activated_runtime: CONTROL_IDENTITY,
        required_scenario_ids: [...NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS]
      },
      CONTROL_CALLER_REQUIRED_SET
    )
  },
  {
    id: "A21S-C12-packet-input-order-independence",
    title: "the aggregate is byte-identical whatever order the packets arrive in",
    check: (implementation) => {
      const first = acceptedEvidence(implementation, controlPackets(), CONTROL_CLAIM);
      const rotatedPackets = controlPackets();
      rotatedPackets.push(rotatedPackets.shift());
      const rotated = acceptedEvidence(implementation, rotatedPackets, CONTROL_CLAIM);
      if (first === null || rotated === null) return false;
      return neutralCanonicalJson(first) === neutralCanonicalJson(rotated);
    }
  },
  {
    id: "A21S-C13-output-immutability",
    title: "the aggregate is deeply frozen, so no consumer can edit it after the fact",
    check: (implementation) => {
      const evidence3 = acceptedEvidence(implementation, controlPackets(), CONTROL_CLAIM);
      if (evidence3 === null) return false;
      if (!Object.isFrozen(evidence3)) return false;
      if (!Object.isFrozen(evidence3.results)) return false;
      if (!Object.isFrozen(evidence3.required_scenario_ids)) return false;
      if (!Object.isFrozen(evidence3.activated_runtime)) return false;
      for (const result2 of evidence3.results) {
        if (!Object.isFrozen(result2)) return false;
        if (!Object.isFrozen(result2.evidence_identity)) return false;
      }
      return true;
    }
  },
  {
    id: "A21S-C14-packet-schema-versioned",
    title: "a packet that does not declare the pinned packet schema is refused",
    check: (implementation) => {
      const drifted = controlPacketFor(OWNER_MH06, {
        schema_version: "guild.conformance_owner_packet.v99"
      });
      return refusesWith(
        implementation,
        controlPacketsWith(OWNER_MH06, drifted),
        CONTROL_CLAIM,
        CONTROL_PACKET_SCHEMA
      );
    }
  },
  {
    id: "A21S-C15-evidence-identity-complete",
    title: "an identity missing any field of the tuple is refused",
    check: (implementation) => {
      const incomplete = {};
      for (const field of NEUTRAL_EVIDENCE_IDENTITY_FIELDS) {
        if (field === "platform") continue;
        incomplete[field] = fieldOf(CONTROL_IDENTITY, field);
      }
      const packet = controlPacketFor(OWNER_MH09, { evidence_identity: incomplete });
      return refusesWith(
        implementation,
        controlPacketsWith(OWNER_MH09, packet),
        CONTROL_CLAIM,
        CONTROL_IDENTITY_INCOMPLETE
      );
    }
  },
  {
    id: "A21S-C16-result-contract-validated",
    title: "a result violating the runtime result contract is refused, never copied into the aggregate",
    check: (implementation) => {
      const malformed = [
        controlPacketWithResultAt(
          OWNER_MH02,
          0,
          controlResultFor(controlIdsFor(OWNER_MH02)[0], { outcome_type: "guild.invented.v9" })
        ),
        controlPacketWithResultAt(
          OWNER_MH03,
          1,
          controlResultFor(controlIdsFor(OWNER_MH03)[1], { disposition: 42 })
        ),
        controlPacketWithResultAt(
          OWNER_MH06,
          2,
          controlResultFor(controlIdsFor(OWNER_MH06)[2], {
            disposition: "refused",
            reason_code: "invented_reason"
          })
        ),
        controlPacketWithResultAt(
          OWNER_MH07,
          3,
          controlResultFor(controlIdsFor(OWNER_MH07)[3], { receipt_ref: null })
        ),
        controlPacketWithResultAt(
          OWNER_MH08,
          0,
          controlResultFor(controlIdsFor(OWNER_MH08)[0], { evidence_freshness: "invented" })
        ),
        controlPacketWithResultAt(
          OWNER_MH09,
          8,
          controlResultFor(controlIdsFor(OWNER_MH09)[8], {
            disposition: "succeeded",
            reason_code: "policy_denied"
          })
        )
      ];
      for (let index = 0; index < malformed.length; index += 1) {
        const ownerKey = NEUTRAL_CONFORMANCE_OWNER_KEYS[index];
        const packets = controlPacketsWith(ownerKey, malformed[index]);
        if (!refusesWith(implementation, packets, CONTROL_CLAIM, CONTROL_RESULT_CONTRACT)) {
          return false;
        }
      }
      for (const verdict of FRESHNESS_VOCABULARY) {
        const ids = controlIdsFor(OWNER_MH08);
        const fresh = controlPacketFor(OWNER_MH08, {
          results: ids.map((stableId2) => controlResultFor(stableId2, { evidence_freshness: verdict }))
        });
        const packets = controlPacketsWith(OWNER_MH08, fresh);
        if (acceptedEvidence(implementation, packets, CONTROL_CLAIM) === null) return false;
      }
      const failing = controlPacketWithResultAt(
        OWNER_MH03,
        0,
        controlResultFor(controlIdsFor(OWNER_MH03)[0], {
          disposition: "failed",
          reason_code: "execution_failed"
        })
      );
      const accepted = acceptedEvidence(
        implementation,
        controlPacketsWith(OWNER_MH03, failing),
        CONTROL_CLAIM
      );
      return accepted !== null;
    }
  },
  {
    id: "A21S-C17-untrusted-shape-safe-reads",
    title: "prototype-supplied object requests and prototype-named owner keys refuse, never throw or pass",
    check: (implementation) => {
      const inheritedSet = controlThroughPrototype({
        required_scenario_ids: [...NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS]
      });
      inheritedSet.claimant_id = CONTROL_CLAIMANT_ID;
      inheritedSet.activated_runtime = CONTROL_IDENTITY;
      const inheritedClaim = controlThroughPrototype(CONTROL_CLAIM);
      const inheritedPackets = controlPackets().map((packet) => controlThroughPrototype(packet));
      const objectRequests = [
        { packets: controlPackets(), claim: inheritedSet },
        { packets: controlPackets(), claim: inheritedClaim },
        { packets: inheritedPackets, claim: CONTROL_CLAIM }
      ];
      for (const objectRequest of objectRequests) {
        if (!refusesRawWith(implementation, objectRequest, CONTROL_REQUEST_NOT_TEXT)) return false;
      }
      const ownSetClaim = {
        claimant_id: CONTROL_CLAIMANT_ID,
        activated_runtime: CONTROL_IDENTITY,
        required_scenario_ids: [...NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS]
      };
      if (!refusesWith(
        implementation,
        controlPackets(),
        ownSetClaim,
        CONTROL_CALLER_REQUIRED_SET
      )) {
        return false;
      }
      for (const forgedKey of CONTROL_FORGED_OWNER_KEYS) {
        const extra = controlPackets();
        extra.push(controlPacketFor(OWNER_MH02, { owner_key: forgedKey }));
        if (!refusesWith(implementation, extra, CONTROL_CLAIM, CONTROL_OWNER_MISSING)) return false;
        const impostor = controlPacketFor(OWNER_MH07, { owner_key: forgedKey });
        const replaced = controlPacketsWith(OWNER_MH07, impostor);
        if (!refusesWith(implementation, replaced, CONTROL_CLAIM, CONTROL_OWNER_MISSING)) {
          return false;
        }
      }
      return acceptedEvidence(implementation, controlPackets(), CONTROL_CLAIM) !== null;
    }
  },
  {
    id: "A21S-C18-canonical-text-request",
    title: "the request is one canonical JSON text: a non-string request, malformed text, or non-canonical text is refused, and only the canonical form assembles",
    check: (implementation) => {
      const nonText = [
        controlPackets(),
        { packets: controlPackets(), claim: CONTROL_CLAIM },
        CONTROL_CLAIM,
        null,
        void 0,
        7,
        true
      ];
      for (const candidate of nonText) {
        if (!refusesRawWith(implementation, candidate, CONTROL_REQUEST_NOT_TEXT)) return false;
      }
      const canonical2 = controlRequestText(controlPackets(), CONTROL_CLAIM);
      const malformed = [
        "",
        "{",
        "not json at all",
        "[]",
        '"a string is valid JSON, and is not a request"',
        // Valid JSON with the right members in the WRONG order: identical once
        // decoded, different bytes, so it is not the canonical form.
        `{"packets":[],"claim":{}}`,
        // The canonical text with insignificant padding — same decode, different
        // bytes.
        ` ${canonical2}`,
        // An undeclared top-level member is a channel this contract does not have.
        neutralCanonicalJson({ packets: controlPackets(), claim: CONTROL_CLAIM, mode: "lenient" }),
        // The packet set must be a JSON array, not an object holding packets.
        neutralCanonicalJson({ packets: { first: controlPacketFor(OWNER_MH02) }, claim: CONTROL_CLAIM })
      ];
      for (const candidate of malformed) {
        if (!refusesRawWith(implementation, candidate, CONTROL_REQUEST_NOT_TEXT)) return false;
      }
      if (!refusesSafely(implementation, controlPacketsWith(OWNER_MH08, null), CONTROL_CLAIM)) {
        return false;
      }
      const evidence3 = acceptedEvidence(implementation, controlPackets(), CONTROL_CLAIM);
      if (evidence3 === null) return false;
      return sameIdList(
        evidence3.results.map((result2) => result2.stable_id),
        NEUTRAL_REQUIRED_SUITE_SCENARIO_IDS
      );
    }
  }
];
var NEUTRAL_ASSEMBLY_CONTROLS = neutralFreeze(
  NEUTRAL_ASSEMBLY_CONTROL_BATTERY.map((control) => ({ id: control.id, title: control.title }))
);

// src/domains/lifecycle/module-boundary-conformance-evaluator.ts
init_kernel();
var MH07_OWNER_KEY = "W4/MH-07";
var MH07_SCENARIO_IDS = Object.freeze([
  "MHRC-MOD-001",
  "MHRC-MOD-002",
  "MHRC-MOD-003",
  "MHRC-MOD-004"
]);
var MH07_EVIDENCE_PROFILE_ID = "E-BOUNDARY";
var MH07_GRAPH_SCOPE = Object.freeze({
  excluded_directories: Object.freeze(["resources"])
});
var MH07_ROLES = Object.freeze([
  "neutral_core",
  "substrate",
  "host_adapter",
  "execution_transport",
  "service"
]);
var MH07_DESTINATION_CLASSES = Object.freeze([
  "intra_module",
  "module_public_index",
  "module_private",
  "module_allowlisted_deep",
  "host_facing_mirror",
  "node_builtin",
  "external_package",
  "unclassified"
]);
var MH07_EDGE_FORMS = Object.freeze([
  "import",
  "import from",
  "export from",
  "import()",
  "require()"
]);
var MH07_LIFECYCLE_DECISION_SYMBOLS = Object.freeze([
  "decideLifecycleSelection",
  "advanceLifecyclePhase",
  "evaluateGatePolicy"
]);
var MH07_NATIVE_EVENT_BINDING_SYMBOLS = Object.freeze([
  "bindNativeHostEvent"
]);
var MH07_NODE_BUILTINS = Object.freeze([
  "assert",
  "buffer",
  "child_process",
  "crypto",
  "events",
  "fs",
  "http",
  "https",
  "net",
  "os",
  "path",
  "readline",
  "stream",
  "url",
  "util",
  "worker_threads",
  "zlib"
]);
var MH07_HOST_FACING_ROOTS = Object.freeze(["hooks", "scripts"]);
var MH07_HOST_FACING_CONTRACT_ROLES = Object.freeze([
  "neutral_core",
  "host_adapter",
  "execution_transport"
]);
var MH07_MODULE_ROLES = Object.freeze({
  lifecycle: "neutral_core",
  "host-runtime": "host_adapter",
  dispatch: "execution_transport",
  capability: "substrate",
  communication: "substrate",
  config: "substrate",
  context: "substrate",
  kernel: "substrate",
  loops: "substrate",
  prompting: "substrate",
  security: "substrate",
  state: "substrate",
  teams: "substrate",
  templates: "substrate",
  workspace: "substrate",
  dashboard: "service",
  distribution: "service",
  "docs-sync": "service",
  documents: "service",
  evals: "service",
  evolution: "service",
  initiatives: "service",
  intake: "service",
  knowledge: "service",
  learning: "service",
  migrations: "service",
  operations: "service",
  quality: "service",
  review: "service",
  specialists: "service",
  telemetry: "service"
});
var MH07_DOMAIN_TREE_ROLES = Object.freeze({
  "src/domains/lifecycle": "neutral_core",
  "src/adapters": "host_adapter",
  "src/runtime": "host_adapter",
  "src/domains/dispatch": "execution_transport",
  "src/domains/config": "substrate",
  "src/domains/kernel": "substrate",
  "src/domains/security": "substrate",
  "src/domains/state": "substrate",
  "src/domains/teams": "substrate",
  "src/domains/distribution": "service",
  "src/domains/evolve": "service",
  "src/domains/knowledge": "service",
  "src/domains/review": "service",
  "src/domains/telemetry": "service"
});
var MH07_DOMAIN_GRAPH_SCOPE = Object.freeze({
  excluded_directories: Object.freeze(["resources", "__tests__", "node_modules"]),
  excluded_file_suffixes: Object.freeze([".test.ts"])
});
var MH07_MODULE_FOLD_INDEX = Object.freeze({
  kernel: "src/domains/kernel/index.ts",
  state: "src/domains/state/index.ts",
  migrations: "src/domains/state/index.ts",
  workspace: "src/domains/state/index.ts",
  security: "src/domains/security/index.ts",
  config: "src/domains/config/index.ts",
  capability: "src/domains/config/index.ts",
  prompting: "src/domains/config/index.ts",
  lifecycle: "src/domains/lifecycle/index.ts",
  initiatives: "src/domains/lifecycle/index.ts",
  operations: "src/domains/lifecycle/index.ts",
  loops: "src/domains/lifecycle/index.ts",
  intake: "src/domains/lifecycle/index.ts",
  documents: "src/domains/lifecycle/index.ts",
  knowledge: "src/domains/knowledge/index.ts",
  context: "src/domains/knowledge/index.ts",
  learning: "src/domains/knowledge/index.ts",
  teams: "src/domains/teams/index.ts",
  specialists: "src/domains/teams/index.ts",
  templates: "src/domains/teams/index.ts",
  dispatch: "src/domains/dispatch/index.ts",
  communication: "src/domains/dispatch/index.ts",
  review: "src/domains/review/index.ts",
  quality: "src/domains/review/index.ts",
  evolution: "src/domains/evolve/index.ts",
  evals: "src/domains/evolve/index.ts",
  telemetry: "src/domains/telemetry/index.ts",
  dashboard: "src/domains/telemetry/index.ts",
  distribution: "src/domains/distribution/index.ts",
  "docs-sync": "src/domains/distribution/index.ts",
  "host-runtime": "src/adapters/index.ts"
});
var MH07_WAVE_OWNER = Object.freeze({
  wave_id: "W4",
  work_item_id: "MH-07",
  key: MH07_OWNER_KEY
});
var MH07_SCENARIOS = neutralFreeze([
  {
    stable_id: "MHRC-MOD-001",
    category: "module_boundary",
    title: "Host-neutral core imports no concrete host or transport implementation",
    preconditions: [
      "the complete top-level dependency graph is available",
      "core public modules are classified",
      "host adapters, hooks, wrappers, launchers, and transports are classified"
    ],
    action_event: { name: "runtime.verify", input: { boundary: "core_to_concrete" } },
    expected_typed_outcome: {
      type: "guild.boundary_outcome.v1",
      disposition: "succeeded",
      assertions: [
        "no core-to-concrete dependency edge exists",
        "dynamic and re-export edges are included",
        "unclassified destinations fail the verdict"
      ]
    },
    evidence_requirements: [
      {
        profile: MH07_EVIDENCE_PROFILE_ID,
        assertions: [
          "full graph node and edge counts are recorded",
          "the verdict is bound to the source it was produced from"
        ]
      }
    ],
    implementation_wave_owner: MH07_WAVE_OWNER
  },
  {
    stable_id: "MHRC-MOD-002",
    category: "module_boundary",
    title: "Host adapters do not own lifecycle policy",
    preconditions: [
      "adapter and lifecycle modules are classified",
      "normalized-event and capability ports are declared"
    ],
    action_event: { name: "runtime.verify", input: { boundary: "adapter_policy_ownership" } },
    expected_typed_outcome: {
      type: "guild.boundary_outcome.v1",
      disposition: "succeeded",
      assertions: [
        "adapters depend on public lifecycle ports only",
        "adapter modules contain no lifecycle decision ownership",
        "native event binding remains adapter-owned"
      ]
    },
    evidence_requirements: [
      {
        profile: MH07_EVIDENCE_PROFILE_ID,
        assertions: [
          "full graph node and edge counts are recorded",
          "the verdict is bound to the source it was produced from"
        ]
      }
    ],
    implementation_wave_owner: MH07_WAVE_OWNER
  },
  {
    stable_id: "MHRC-MOD-003",
    category: "module_boundary",
    title: "Execution transports do not decide lifecycle policy",
    preconditions: [
      "pane, tmux, remote, wrapper, and launcher transports are classified",
      "transport ports are declared"
    ],
    action_event: { name: "runtime.verify", input: { boundary: "transport_policy_ownership" } },
    expected_typed_outcome: {
      type: "guild.boundary_outcome.v1",
      disposition: "succeeded",
      assertions: [
        "transports implement execution ports only",
        "host branching is absent from core and generic launchers",
        "transport errors return typed outcomes"
      ]
    },
    evidence_requirements: [
      {
        profile: MH07_EVIDENCE_PROFILE_ID,
        assertions: [
          "full graph node and edge counts are recorded",
          "the verdict is bound to the source it was produced from"
        ]
      }
    ],
    implementation_wave_owner: MH07_WAVE_OWNER
  },
  {
    stable_id: "MHRC-MOD-004",
    category: "module_boundary",
    title: "Services and consumers use public contracts only",
    preconditions: [
      "artifact, document, knowledge, benchmark, and website consumers are classified",
      "public contract bundle exports are declared"
    ],
    action_event: { name: "runtime.verify", input: { boundary: "consumer_to_internal" } },
    expected_typed_outcome: {
      type: "guild.boundary_outcome.v1",
      disposition: "succeeded",
      assertions: [
        "services import no host internals",
        "external consumers import no plugin source",
        "consumer contract versions are explicit"
      ]
    },
    evidence_requirements: [
      {
        profile: MH07_EVIDENCE_PROFILE_ID,
        assertions: [
          "full graph node and edge counts are recorded",
          "the verdict is bound to the source it was produced from"
        ]
      }
    ],
    implementation_wave_owner: MH07_WAVE_OWNER
  }
]);
var MH07_EXPECTED_OUTCOME = Object.freeze({
  "MHRC-MOD-001": { type: "guild.boundary_outcome.v1", disposition: "succeeded", reason_code: null },
  "MHRC-MOD-002": { type: "guild.boundary_outcome.v1", disposition: "succeeded", reason_code: null },
  "MHRC-MOD-003": { type: "guild.boundary_outcome.v1", disposition: "succeeded", reason_code: null },
  "MHRC-MOD-004": { type: "guild.boundary_outcome.v1", disposition: "succeeded", reason_code: null }
});
var MH07_PRODUCTION_SCANNER = Object.freeze({
  loadModuleManifests,
  validateModuleOwnership,
  validateModuleBoundaries,
  validateModuleHealth,
  evaluateNeutralCoreBoundary,
  extractNeutralImportEdges,
  tokenizeNeutralSource
});
var MH07_REFUSAL_CONTROLS = Object.freeze({
  callerSuppliedIds: "caller_supplied_scenario_ids",
  callerSuppliedGraph: "caller_supplied_dependency_graph",
  callerSuppliedScope: "caller_supplied_module_scope",
  identityIncomplete: "evidence_identity_incomplete",
  evidenceBindingMissing: "evidence_binding_missing",
  sourceBindingIncomplete: "source_binding_incomplete"
});
var MH07_REQUIRED_CONSUMERS = Object.freeze(["benchmark", "website"]);
var MH07_CONSUMER_SCAN_EXCLUDED_DIRECTORIES = Object.freeze([
  ".astro",
  ".cache",
  ".git",
  ".next",
  "build",
  "coverage",
  "dist",
  "node_modules"
]);
var DECLARATION_HEADS = Object.freeze([
  "function",
  "const",
  "let",
  "var",
  "class",
  "async",
  "interface",
  "type",
  "enum"
]);

// src/domains/lifecycle/runs/controller/host-cutover-controller.ts
init_state();
var MH08_SCENARIO_IDS = Object.freeze([
  "MHRC-STR-001",
  "MHRC-STR-002",
  "MHRC-STR-003",
  "MHRC-STR-004"
]);
var MH08_MODES = Object.freeze(["legacy", "shadow", "current", "rollback"]);
var MH08_SCOPE_FIELDS = Object.freeze(["host_id", "capability_id", "host_version"]);
var MH08_PROVENANCE_ALLOWLIST = neutralFreeze([
  "binding.run_id",
  "binding.operation_id",
  "binding.correlation_id"
]);
var MH08_DEFAULT_SCOPE = neutralFreeze({
  host_id: "guild-runtime",
  capability_id: "cap.host-cutover",
  host_version: "0.0.0"
});

// src/domains/lifecycle/runs/record/run-state.ts
var fs21 = __toESM(require("node:fs"));
var path29 = __toESM(require("node:path"));
init_state();

// src/domains/lifecycle/runs/record/run-write.ts
var fs20 = __toESM(require("node:fs"));
var path28 = __toESM(require("node:path"));
init_state();

// src/domains/lifecycle/runs/controller/run-binding.ts
var fsReal = __toESM(require("fs"));
var path27 = __toESM(require("path"));
init_kernel();

// src/domains/lifecycle/runs/controller/run-binding-fields.ts
var path26 = __toESM(require("path"));
var LOGICAL_RUN_MANIFEST_RELPATH = path26.join("lineage", "logical-run.json");
var RUN_BINDING_V1_FIELDS = Object.freeze(["schema_version", "run_id", "binding_ref", "state"]);

// src/domains/lifecycle/runs/controller/run-binding.ts
init_state();
var BindingRejectedError = class extends Error {
  constructor(reason, run_id) {
    super(`binding_rejected (${reason}) for run ${run_id ?? "<absent>"}`);
    this.reason = reason;
    this.run_id = run_id;
    this.name = "BindingRejectedError";
  }
  reason;
  run_id;
  diagnostic = "binding_rejected";
};
var PRIVATE_BINDING_MODE = 384;
function realBindingFs() {
  return {
    mkdirp: (p) => fsReal.mkdirSync(p, { recursive: true }),
    writeFile: (p, c) => {
      fsReal.writeFileSync(p, c, { encoding: "utf8", mode: PRIVATE_BINDING_MODE });
      fsReal.chmodSync(p, PRIVATE_BINDING_MODE);
    },
    writeFileAtomicContained: (root, p, c) => {
      const result2 = writeContainedFile(root, p, Buffer.from(c, "utf8"), { policy: "physical" });
      if (!result2.written) {
        throw new Error(`run record write refused for ${path27.basename(p)} [${result2.code}]: ${result2.detail}`);
      }
    },
    writeFileExclusive: (p, c) => {
      fsReal.mkdirSync(path27.dirname(p), { recursive: true });
      try {
        fsReal.writeFileSync(p, c, { encoding: "utf8", flag: "wx", mode: PRIVATE_BINDING_MODE });
        fsReal.chmodSync(p, PRIVATE_BINDING_MODE);
        return true;
      } catch (error) {
        if (error.code === "EEXIST") return false;
        throw error;
      }
    },
    readFile: (p) => fsReal.existsSync(p) ? fsReal.readFileSync(p, "utf8") : null,
    exists: (p) => fsReal.existsSync(p)
  };
}
function runBindingPath(root, runId) {
  return path27.join(durableGuildDir(root), "runs", runId, "binding.json");
}
function withRunBindingExclusion(root, runId, fn) {
  if (!/^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/.test(runId)) {
    throw new Error(`run-binding exclusion: invalid run id ${JSON.stringify(runId)}`);
  }
  const persisted = readRunBindingRecord({ root, run_id: runId });
  if (persisted.status === "absent") throw new BindingRejectedError("binding_not_minted", runId);
  if (persisted.status === "malformed") throw new BindingRejectedError("binding_malformed", runId);
  return withStableLock(path27.join(durableGuildDir(root), "runs", runId), fn);
}
function validateRunBindingRecord(parsed, expectedRunId) {
  if (parsed === null || typeof parsed !== "object") return null;
  const o = parsed;
  if (o["schema_version"] !== "guild.run_binding.v1") return null;
  if (reservedIdentityFieldsIn(o, RUN_BINDING_V1_FIELDS).length > 0) return null;
  if (typeof o["run_id"] !== "string" || o["run_id"] !== expectedRunId) return null;
  const ref = o["binding_ref"];
  if (typeof ref !== "string" || !/^rb-[A-Za-z0-9_-]+$/.test(ref)) return null;
  if (o["state"] !== "open" && o["state"] !== "closed") return null;
  return {
    schema_version: "guild.run_binding.v1",
    run_id: o["run_id"],
    binding_ref: ref,
    state: o["state"]
  };
}
function readRunBindingRecord(opts) {
  const fs35 = opts.fs ?? realBindingFs();
  const raw = fs35.readFile(runBindingPath(opts.root, opts.run_id));
  if (raw === null) return { status: "absent" };
  const kindRaw = fs35.readFile(path27.join(path27.dirname(runBindingPath(opts.root, opts.run_id)), RUN_KIND_FILE));
  const kind = parseRunKind(kindRaw);
  if (kind !== null && kind !== "v1") return { status: "malformed" };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "malformed" };
  }
  const record = validateRunBindingRecord(parsed, opts.run_id);
  if (record === null) return { status: "malformed" };
  return { status: "ok", record };
}
function verifyRunBinding(input) {
  const reject = (reason) => ({
    ok: false,
    diagnostic: "binding_rejected",
    reason
  });
  if (!input.run_id || !input.binding_ref) return reject("binding_absent");
  if (!input.root) return reject("binding_unverifiable");
  const read = readRunBindingRecord({ root: input.root, run_id: input.run_id, fs: input.fs });
  if (read.status === "absent") return reject("binding_not_minted");
  if (read.status === "malformed") return reject("binding_malformed");
  const record = read.record;
  if (record.state === "closed") return reject("binding_closed");
  if (record.binding_ref !== input.binding_ref || record.run_id !== input.run_id) {
    return reject("binding_mismatch");
  }
  return { ok: true, binding: record };
}
function assertWritableBinding(input) {
  const verdict = verifyRunBinding(input);
  if (verdict.ok === false) throw new BindingRejectedError(verdict.reason, input.run_id);
  return verdict.binding;
}
provideRunBindingPort({ readRunBindingRecord, assertWritableBinding });

// src/domains/lifecycle/runs/record/run-write.ts
function runDirFor(root, runId) {
  return path28.join(durableGuildDir(root), "runs", runId);
}
function hasCloseRecord(root, runId) {
  return fs20.existsSync(path28.join(runDirFor(root, runId), RUN_CLOSE_RECORD_FILE));
}
function withRunWrite(auth, change, faults = {}) {
  faults.beforeLock?.();
  return withRunBindingExclusion(auth.root, auth.run_id, () => {
    const verdict = verifyRunBinding({ root: auth.root, run_id: auth.run_id, binding_ref: auth.binding_ref });
    if (verdict.ok === false) throw new BindingRejectedError(verdict.reason, auth.run_id);
    if (hasCloseRecord(auth.root, auth.run_id)) throw new RunClosedError(auth.run_id);
    return change(runDirFor(auth.root, auth.run_id));
  });
}

// src/domains/lifecycle/runs/record/run-state.ts
init_state();
init_state();
var RUN_STATE_SCHEMA_VERSION = "guild.run_state.v1";
function runStatePath(runDir4) {
  return path29.join(runDir4, "run-state.json");
}
function loadRunState(runDir4) {
  let raw;
  try {
    raw = fs21.readFileSync(runStatePath(runDir4), "utf8");
  } catch {
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed) || parsed["schema_version"] !== RUN_STATE_SCHEMA_VERSION) {
    return null;
  }
  return parsed;
}
function writeRunStateAtomic(runDir4, state) {
  const finalPath = runStatePath(runDir4);
  guardRunWrite(finalPath, () => {
    fs21.mkdirSync(runDir4, { recursive: true });
    const tmpPath = `${finalPath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    fs21.writeFileSync(tmpPath, JSON.stringify(state, null, 2) + "\n", "utf8");
    try {
      fs21.renameSync(tmpPath, finalPath);
    } catch (err) {
      try {
        fs21.unlinkSync(tmpPath);
      } catch {
      }
      throw err;
    }
  });
}
function newCheckpoint(init2, now2) {
  return {
    schema_version: RUN_STATE_SCHEMA_VERSION,
    run_id: init2.runId,
    plan_slug: init2.planSlug ?? init2.runId,
    program_id: init2.programId ?? null,
    wave_index: init2.waveIndex ?? 0,
    lanes: {},
    last_checkpoint_at: now2
  };
}
function upsertLane(runDir, init, laneId, patch) {
  if (patch.host?.independence === "strong") {
    const capability = eval("require")("../../../config");
    capability.assertPersistableIndependence(
      runDir,
      patch.host?.independence,
      `run-state lane "${laneId}"`,
      {
        lane_id: laneId,
        producer_ref: patch.host?.independence_ref?.producer_ref,
        reviewer_ref: patch.host?.independence_ref?.reviewer_ref
      }
    );
  }
  return withStableLock(runDir, () => upsertLaneHeld(runDir, init, laneId, patch));
}
function upsertLaneHeld(runDir4, init2, laneId2, patch2) {
  {
    const now2 = (/* @__PURE__ */ new Date()).toISOString();
    const state = loadRunState(runDir4) ?? newCheckpoint(init2, now2);
    const prev = state.lanes[laneId2];
    const merged = {
      status: patch2.status ?? prev?.status ?? "pending",
      attempt: patch2.attempt ?? prev?.attempt ?? 1,
      depends_on: patch2.depends_on ?? prev?.depends_on ?? [],
      receipt_ref: patch2.receipt_ref !== void 0 ? patch2.receipt_ref : prev?.receipt_ref ?? null,
      updated_at: now2
    };
    const tier = patch2.tier ?? prev?.tier;
    if (tier !== void 0) merged.tier = tier;
    const host = patch2.host ?? prev?.host;
    if (host !== void 0) merged.host = host;
    const inherited = patch2.inherited_from ?? (patch2.status === void 0 && patch2.receipt_ref === void 0 ? prev?.inherited_from : void 0);
    if (inherited !== void 0) merged.inherited_from = inherited;
    state.lanes[laneId2] = merged;
    state.last_checkpoint_at = now2;
    writeRunStateAtomic(runDir4, state);
    return state;
  }
}
function markLaneInProgress(runDir4, init2, laneId2, opts = {}) {
  return upsertLane(runDir4, init2, laneId2, {
    status: "in_progress",
    tier: opts.tier,
    attempt: opts.attempt,
    depends_on: opts.depends_on
  });
}
var LANE_RESUME_SCHEMA_VERSION = "guild.lane_resume.v1";
function laneResumeCheckpointPath(runDir4, laneId2) {
  return path29.join(runDir4, "lanes", laneId2, "resume.json");
}
function readResumeEnabled(cwd) {
  const settingsPath = path29.join(durableGuildDir(resolveGuildRoot(cwd)), "settings.json");
  try {
    const raw = fs21.readFileSync(settingsPath, "utf8");
    const parsed = JSON.parse(raw);
    const defs = parsed["defaults"];
    if (typeof defs === "object" && defs !== null && !Array.isArray(defs)) {
      const resume = defs["resume"];
      if (typeof resume === "object" && resume !== null && !Array.isArray(resume)) {
        const enabled = resume["enabled"];
        if (typeof enabled === "boolean") return enabled;
      }
    }
  } catch {
  }
  return true;
}
function loadLaneResumeCheckpoint(runDir4, laneId2) {
  try {
    const raw = fs21.readFileSync(laneResumeCheckpointPath(runDir4, laneId2), "utf8");
    const parsed = JSON.parse(raw);
    if (parsed?.schema_version !== LANE_RESUME_SCHEMA_VERSION) return null;
    return parsed;
  } catch {
    return null;
  }
}
function markLaneDead(runDir4, init2, laneId2, signal, cwd, binding_ref) {
  const root = path29.resolve(runDir4, "..", "..", "..");
  if (path29.resolve(runDir4) !== runDirFor(root, init2.runId)) {
    throw new Error(`mark-lane-dead: ${runDir4} is not the directory of run ${init2.runId}`);
  }
  const resumeEnabled = readResumeEnabled(cwd);
  return withRunWrite({ root, run_id: init2.runId, binding_ref }, () => {
    const state = upsertLaneHeld(runDir4, init2, laneId2, { status: "dead", attempt: signal.attempts });
    if (resumeEnabled) {
      const checkpoint = {
        schema_version: LANE_RESUME_SCHEMA_VERSION,
        lane_id: laneId2,
        run_id: init2.runId,
        attempts: signal.attempts,
        last_attempt_at: signal.lastAttemptAt,
        resumable_at: (/* @__PURE__ */ new Date()).toISOString(),
        ...typeof signal.lastError === "string" ? { last_error: signal.lastError } : {}
      };
      const checkpointPath = laneResumeCheckpointPath(runDir4, laneId2);
      fs21.mkdirSync(path29.dirname(checkpointPath), { recursive: true });
      const tmp = `${checkpointPath}.${process.pid}.tmp`;
      fs21.writeFileSync(tmp, JSON.stringify(checkpoint, null, 2) + "\n", "utf8");
      fs21.renameSync(tmp, checkpointPath);
    }
    return state;
  });
}

// src/domains/lifecycle/runs/record/session-run.ts
init_kernel();
init_state();

// src/domains/lifecycle/runs/record/cell-records.ts
init_state();

// src/domains/lifecycle/runs/record/close-sequence.ts
init_state();

// src/domains/lifecycle/runs/lifetime/memory-lifetime.ts
init_state();
var MEMORY_KINDS = Object.freeze(["summaries", "lessons"]);

// src/domains/lifecycle/runs/record/run-meta.ts
var fs22 = __toESM(require("node:fs"));
var path30 = __toESM(require("node:path"));
init_state();
var RUN_META_FILE = "run-meta.json";
var RUN_META_SCHEMA = "guild.run_meta.v1";
var RUN_ID2 = /^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/;
function readRunMeta(runDir4) {
  let value;
  try {
    value = JSON.parse(fs22.readFileSync(path30.join(runDir4, RUN_META_FILE), "utf8"));
  } catch {
    return null;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value;
  if (v["schema_version"] !== RUN_META_SCHEMA) return null;
  if (typeof v["protocol"] !== "number" || !Number.isInteger(v["protocol"]) || v["protocol"] < 1) return null;
  if (typeof v["run_id"] !== "string" || !RUN_ID2.test(v["run_id"])) return null;
  const continues = v["continues"];
  if (continues !== null && (typeof continues !== "string" || !RUN_ID2.test(continues))) return null;
  if (typeof v["created_at"] !== "string") return null;
  return {
    schema_version: RUN_META_SCHEMA,
    protocol: v["protocol"],
    run_id: v["run_id"],
    continues,
    created_at: v["created_at"]
  };
}
function isMarkedRun(runDir4) {
  return readRunMeta(runDir4) !== null;
}

// src/domains/lifecycle/runs/record/run-view.ts
init_state();
var RUN_EFFECTIVE_STATES = Object.freeze([
  "active",
  "stale",
  "parked",
  "abandoned",
  "continued",
  "reconciled",
  "finished",
  "archived"
]);

// src/domains/lifecycle/runs/controller/worker-claims.ts
var path31 = __toESM(require("node:path"));
init_state();
var CLAIM_LEDGER_REL = path31.join("ledger", "claims.jsonl");
var RETRIEVAL_LEDGER_REL = path31.join("ledger", "retrieval.jsonl");

// src/domains/lifecycle/runs/record/run-lifecycle.ts
var crypto7 = __toESM(require("crypto"));
init_config2();

// src/domains/lifecycle/intake/session-binding.ts
init_kernel();
init_state();
init_config2();

// src/domains/lifecycle/runs/record/run-lifecycle.ts
init_config2();
init_config2();
var fsNode = __toESM(require("fs"));
var path38 = __toESM(require("path"));
init_kernel();

// src/domains/lifecycle/intake/session-context.ts
init_config2();
init_state();

// src/domains/lifecycle/runs/record/run-lifecycle.ts
init_state();
init_security();
init_telemetry();
init_state();

// src/domains/lifecycle/runs/record/run-provenance.ts
var path37 = __toESM(require("path"));
init_kernel();
init_config2();
init_state();
init_security();
init_state();
init_state();
function runDir3(root, runId) {
  return path37.join(durableGuildDir(root), "runs", runId);
}
function runYamlPath(root, runId) {
  return path37.join(runDir3(root, runId), "run.yaml");
}
function pluginConfigSnapshotPath(root, runId) {
  return path37.join(runDir3(root, runId), "plugin-config-snapshot.json");
}

// src/domains/lifecycle/runs/record/run-lifecycle.ts
function yamlScalar(v) {
  if (v === null) return "null";
  if (typeof v === "boolean" || typeof v === "number") return String(v);
  if (v === "") return '""';
  if (/^[\w./:@+-]+$/.test(v) && !/^\d{4}-\d{2}/.test(v)) return v;
  if (/^[^\s#:][^#]*$/.test(v) && !v.includes(": ") && !/[:#]$/.test(v)) return v;
  return JSON.stringify(v);
}
var HOST_FAMILY_TO_KIND = Object.freeze({
  claude: "claude",
  codex: "codex"
});
var CANONICAL_PHASES = Object.freeze(["init", "ideate", "plan", "build", "qa", "ops"]);
function emitLifecycleEvent(emit, root, runId, hasConfigSnapshot, fields) {
  if (!emit) return;
  try {
    emit(
      makeAnalysisTraceEvent({
        run_id: runId,
        lane_id: "",
        actor_type: "system",
        actor_id: "run-lifecycle",
        ...fields,
        config_snapshot_ref: hasConfigSnapshot ? "plugin-config-snapshot.json" : void 0
      }),
      runDir3(root, runId)
    );
  } catch {
  }
}
var GATE_TOKEN = /^[a-z][a-z0-9-]{0,63}(?:\.[a-z][a-z0-9-]{0,63})?(?:@[a-z][a-z0-9_-]{0,63})?$/;
function writeGateBlock(raw, gate, rec) {
  const lines = raw.split("\n");
  const idx = lines.findIndex((l) => l.startsWith("gates:"));
  if (idx === -1) return null;
  const entryLines = [
    `    posture: ${yamlScalar(rec.posture)}`,
    `    outcome: ${yamlScalar(rec.outcome)}`,
    `    codex_review: ${yamlScalar(rec.codex_review)}`,
    ...rec.inputs !== void 0 ? [`    inputs: ${yamlScalar(rec.inputs)}`] : [],
    ...rec.checkpoint !== void 0 ? [`    checkpoint: ${yamlScalar(rec.checkpoint)}`] : []
  ];
  const gateKeyLine = `  ${gate}:`;
  if (lines[idx].slice("gates:".length).trim() === "{}") {
    lines.splice(idx, 1, "gates:", gateKeyLine, ...entryLines);
    return lines.join("\n");
  }
  let end = idx + 1;
  while (end < lines.length && /^\s/.test(lines[end]) && lines[end].trim() !== "") {
    end++;
  }
  const gateIdx = lines.findIndex((l, i) => i > idx && i < end && l === gateKeyLine);
  if (gateIdx !== -1) {
    let bodyEnd = gateIdx + 1;
    while (bodyEnd < end && /^\s{4,}/.test(lines[bodyEnd])) bodyEnd++;
    lines.splice(gateIdx, bodyEnd - gateIdx, gateKeyLine, ...entryLines);
    return lines.join("\n");
  }
  lines.splice(end, 0, gateKeyLine, ...entryLines);
  return lines.join("\n");
}
function appendGateOutcome(fs35, root, runId, gate, record, trace = {}) {
  if (!GATE_TOKEN.test(gate)) return false;
  const p = runYamlPath(root, runId);
  const raw = fs35.readFile(p);
  if (raw === null) return false;
  const next = writeGateBlock(raw, gate, record);
  if (next === null) return false;
  fs35.writeFile(p, next);
  const ts = (trace.now ?? (() => (/* @__PURE__ */ new Date()).toISOString()))();
  const emit = trace.emitAnalysisEvent === void 0 ? emitToExistingRunLog : trace.emitAnalysisEvent;
  emitLifecycleEvent(emit, root, runId, fs35.readFile(pluginConfigSnapshotPath(root, runId)) !== null, {
    ts,
    event_class: "gate_concluded",
    status: record.outcome === "pass" ? "ok" : record.outcome === "fail" ? "error" : "unknown",
    span_id: crypto7.createHash("sha256").update(`${runId}|gate|${gate}|${ts}`).digest("hex").slice(0, 16),
    signature: `gate:${gate}`
  });
  return true;
}
function emitToExistingRunLog(event, activeRunDir) {
  return fsNode.existsSync(path38.join(activeRunDir, "logs")) && emitTraceEvent(event, activeRunDir);
}

// src/domains/lifecycle/runs/record/session-run.ts
init_state();
var SESSION_FILE_RETENTION_MS = 24 * 60 * 60 * 1e3;
var WORKER_ENV_VARS = Object.freeze(["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID"]);

// src/domains/lifecycle/runs/record/mark-lane-dead.ts
init_state();

// src/domains/lifecycle/documents/plan-lanes.ts
init_state();

// src/domains/lifecycle/loops/retry-lane.ts
init_config2();

// src/domains/lifecycle/runs/record/write-run-manifest.ts
init_state();

// src/domains/lifecycle/runs/record/run-manifest-wiring.ts
var PROGRAM_STATUSES = Object.freeze(["active", "completed", "paused", "aborted"]);
var WAVE_STATUSES = Object.freeze(["pending", "active", "completed", "failed"]);
var MANIFEST_REQUIRED_KEYS = Object.freeze([
  "schema_version",
  "slug",
  "status",
  "created_at",
  "updated_at",
  "current_wave",
  "waves"
]);
var WAVE_REQUIRED_KEYS = Object.freeze([
  "wave_index",
  "status",
  "run_id",
  "started_at",
  "completed_at"
]);

// src/domains/lifecycle/runs/record/runstart-preflight.ts
init_config2();
init_config2();
init_config2();
init_config2();
init_state();

// src/domains/lifecycle/runs/record/current-run.ts
init_config2();
init_kernel();
init_state();

// src/domains/lifecycle/runs/record/run-index.ts
init_config2();
init_state();

// src/domains/lifecycle/runs/record/write-task-run.ts
init_telemetry();
init_kernel();
init_state();
init_state();

// src/domains/lifecycle/workflows/graphs/workflow-graph-overlay.ts
var WORKFLOW_CLASSES2 = Object.freeze(["product", "research", "debug", "ops", "init"]);
var WORKFLOW_EDGE_OUTCOMES = Object.freeze([
  "next",
  "skip",
  "replan",
  "harvest",
  "escalate",
  "change_class",
  "complete"
]);
var END_NODE_ID = "end";
var PROTECTED_NODE_IDS = Object.freeze(["product.qa", "d5", "d8", "ops.first-run"]);
var RELEASE_GATE = Object.freeze({
  class: "product",
  from: "build",
  gate: "product.qa",
  releaseNodes: Object.freeze(["product.release"])
});
var PROTECTED_NODE_STATIONS = Object.freeze({
  "product.qa": "runtime-qa",
  d5: "team-compose",
  d8: "initiative-close",
  "ops.first-run": "ops-runbooks"
});
var PROTECTED_NODE_ROLES = Object.freeze({
  "product.qa": Object.freeze({ station: "runtime-qa", assembler: "quality" }),
  d5: Object.freeze({ station: "team-compose", assembler: "team-compose" }),
  d8: Object.freeze({ station: "initiative-close", assembler: "initiative" })
});
var RELEASE_ROLE = Object.freeze({
  station: "ops-runbooks",
  assembler: "operations"
});
var CLASS_DEFAULT_ENTRIES = Object.freeze({
  product: "intake",
  research: "recall",
  debug: "recall",
  ops: "ops.first-run",
  init: "detect"
});
function isReleaseShaped(node) {
  if (!node) return false;
  return node.station === RELEASE_ROLE.station || node.assembler === RELEASE_ROLE.assembler;
}

// src/domains/lifecycle/workflows/components/workflow-component-compiler.ts
var crypto9 = __toESM(require("node:crypto"));
var fs27 = __toESM(require("node:fs"));
var path40 = __toESM(require("node:path"));
init_kernel();
init_state();

// src/domains/lifecycle/workflows/graphs/transition-journal.ts
var crypto8 = __toESM(require("node:crypto"));
var fs26 = __toESM(require("node:fs"));
var path39 = __toESM(require("node:path"));
init_state();
var TRANSITION_JOURNAL_FILE = "transitions.jsonl";
var TRANSITION_RECORD_SCHEMA = "guild.transition_record.v1";
function transitionJournalPath(runDir4) {
  return path39.join(runDir4, TRANSITION_JOURNAL_FILE);
}
function readTransitionJournal(runDir4) {
  let text;
  try {
    text = fs26.readFileSync(transitionJournalPath(runDir4), "utf8");
  } catch {
    return [];
  }
  const out = [];
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    try {
      const r = JSON.parse(line);
      if (r && r.schema_version === TRANSITION_RECORD_SCHEMA && (r.kind === "routing" || r.kind === "gate") && Number.isInteger(r.seq)) out.push(r);
    } catch {
    }
  }
  return out;
}
function routingOf(records) {
  return records.filter((r) => r.kind === "routing");
}
function lastRoutingRecord(runDir4) {
  const routing = routingOf(readTransitionJournal(runDir4));
  return routing.length === 0 ? null : routing[routing.length - 1];
}
function currentRoutingSeq(runDir4) {
  return lastRoutingRecord(runDir4)?.seq ?? null;
}
function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v !== null && typeof v === "object") {
    const o = v;
    return `{${Object.keys(o).filter((k) => o[k] !== void 0).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}
function workflowGraphHash(graph) {
  return `sha256:${crypto8.createHash("sha256").update(canonical(graph), "utf8").digest("hex")}`;
}
function nextSeq(records) {
  return records.reduce((m, r) => Math.max(m, r.seq), -1) + 1;
}
function append(runDir4, record) {
  const file = transitionJournalPath(runDir4);
  guardRunWrite(file, () => {
    let lead = "";
    try {
      const size = fs26.statSync(file).size;
      if (size > 0) {
        const fd = fs26.openSync(file, "r");
        try {
          const b = Buffer.alloc(1);
          fs26.readSync(fd, b, 0, 1, size - 1);
          if (b.toString("utf8") !== "\n") lead = "\n";
        } finally {
          fs26.closeSync(fd);
        }
      }
    } catch {
    }
    fs26.appendFileSync(file, lead + JSON.stringify(record) + "\n", "utf8");
  });
}
function now() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
function appendGateRecord(runDir4, input, faults) {
  return withStableLock(runDir4, () => {
    const records = readTransitionJournal(runDir4);
    const checkpoint = input.checkpoint ?? routingOf(records).at(-1)?.seq;
    if (checkpoint === void 0) throw new Error("a gate record needs a bound journal");
    const record = {
      schema_version: TRANSITION_RECORD_SCHEMA,
      kind: "gate",
      seq: nextSeq(records),
      run_id: input.run_id,
      gate: input.gate,
      outcome: input.outcome,
      checkpoint,
      ...input.digests ? { digests: input.digests } : {},
      ...input.reason ? { reason: input.reason } : {},
      ...input.inherited_from ? { inherited_from: input.inherited_from } : {},
      recorded_at: now()
    };
    append(runDir4, record);
    faults?.afterJournalAppend?.();
    return record;
  });
}

// src/domains/lifecycle/workflows/components/workflow-protected-paths.ts
init_security();
var PROTECTED_PATHS_VERSION = "guild.protected_paths.v1";
var GATE_ORDER = Object.freeze(["d5", "qa", "ops", "d8"]);
var EFFECTS = ["read", "write", "review", "gate", "privileged_operation", "release"];
var CLASS_REQUIRED_GATE_ROLES = Object.freeze({ product: ["d5", "qa", "d8"] });
var RELEASE_REQUIRED_GATE_ROLES = ["d5", "qa", "d8"];
var RELEASE_CLASS_GATE_ROLES = Object.freeze({ ops: ["ops"] });
var QA_ASSURANCE_KINDS = Object.freeze(["security", "adversarial_security", "ui", "ux"]);
var LIMITS = { nodes: 1e3, edges: 5e3, gates: 10, list: 50, obligations: 200, values: 2e5, depth: 32 };
var ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
var show = (v) => typeof v === "string" ? v.slice(0, 80) : typeof v === "number" || typeof v === "boolean" || v === null ? `${v}` : typeof v;
var Invalid = class extends Error {
};
var invalid = (why) => {
  throw new Invalid(why);
};
function snapshot(value) {
  let budget = LIMITS.values;
  const walk = (v, depth, at) => {
    if (--budget < 0) invalid(`projection holds more than ${LIMITS.values} values`);
    if (depth > LIMITS.depth) invalid(`${at} nests too deep`);
    if (v === null || typeof v === "string" || typeof v === "boolean") return v;
    if (typeof v === "number") return Number.isFinite(v) ? v : invalid(`${at} is not finite`);
    if (typeof v !== "object") return invalid(`${at} holds a ${typeof v}`);
    const isArr = Array.isArray(v);
    const proto = Object.getPrototypeOf(v);
    if (isArr ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) invalid(`${at} is not plain data`);
    const keys = Reflect.ownKeys(v);
    if (isArr && keys.length !== v.length + 1) invalid(`${at} is a sparse or decorated array`);
    const out = isArr ? [] : {};
    for (const k of keys) {
      if (typeof k === "symbol") invalid(`${at} carries a symbol key`);
      if (isArr && k === "length") continue;
      if (k === "toJSON" || k === "__proto__") invalid(`${at} carries reserved key '${show(k)}'`);
      const d = Object.getOwnPropertyDescriptor(v, k);
      if (!("value" in d) || !d.enumerable) invalid(`${at}.${show(k)} is an accessor or hidden property`);
      if (isArr && !/^(0|[1-9][0-9]*)$/.test(k)) invalid(`${at} is a decorated array`);
      out[k] = walk(d.value, depth + 1, `${at}.${show(k)}`);
    }
    return out;
  };
  return walk(value, 0, "projection");
}
var isObj2 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
var isRole = (v) => GATE_ORDER.includes(v);
function idList(v, max, at) {
  if (!Array.isArray(v) || v.length > max || !v.every((x) => typeof x === "string" && ID.test(x))) invalid(`${at} must be at most ${max} ids`);
  return v;
}
function parse2(raw) {
  const p = snapshot(raw);
  if (!isObj2(p)) return invalid("projection is not a mapping");
  if (!WORKFLOW_CLASSES2.includes(p.class)) invalid(`class '${show(p.class)}' is not one of the five classes`);
  if (!Array.isArray(p.nodes) || p.nodes.length === 0 || p.nodes.length > LIMITS.nodes) invalid(`nodes must hold 1..${LIMITS.nodes} entries`);
  const nodes = p.nodes.map((n, i) => {
    if (!isObj2(n)) return invalid(`nodes[${i}] is not a mapping`);
    if (typeof n.id !== "string" || !ID.test(n.id)) invalid(`nodes[${i}].id is not an id`);
    if (!EFFECTS.includes(n.effect)) invalid(`node ${show(n.id)} effect '${show(n.effect)}' is not a C8 effect`);
    if (n.gate_role !== null && !isRole(n.gate_role)) invalid(`node ${show(n.id)} gate_role is not a gate role`);
    if (n.within_gate !== null && !isRole(n.within_gate)) invalid(`node ${show(n.id)} within_gate is not a gate role`);
    if (typeof n.required !== "boolean") invalid(`node ${show(n.id)} required must be boolean`);
    if (typeof n.role !== "string" || !ID.test(n.role)) invalid(`node ${show(n.id)} role is not an id`);
    const outputs = n.outputs;
    if (!Array.isArray(outputs) || outputs.length > LIMITS.list || !outputs.every((o) => isObj2(o) && typeof o.type === "string")) invalid(`node ${show(n.id)} outputs must be typed ports`);
    return {
      id: n.id,
      effect: n.effect,
      gate_role: n.gate_role,
      within_gate: n.within_gate,
      required: n.required,
      role: n.role,
      capabilities: idList(n.capabilities, LIMITS.list, `node ${show(n.id)} capabilities`),
      outputTypes: outputs.map((o) => o.type)
    };
  });
  const ids = new Set(nodes.map((n) => n.id));
  if (ids.size !== nodes.length) invalid("duplicate expanded node id");
  if (!Array.isArray(p.edges) || p.edges.length > LIMITS.edges) invalid(`edges must hold at most ${LIMITS.edges} entries`);
  const edges = p.edges.map((e, i) => {
    if (!isObj2(e) || typeof e.from !== "string" || typeof e.to !== "string") return invalid(`edges[${i}] is not {from, to, on}`);
    if (!ids.has(e.from) || !ids.has(e.to)) invalid(`edge ${e.from} -> ${e.to} names an unknown node`);
    return { from: e.from, to: e.to };
  });
  if (typeof p.entry !== "string" || !ids.has(p.entry)) invalid(`entry '${show(p.entry)}' is not a node`);
  const protectedGates = idList(p.protected_gates, LIMITS.gates, "protected_gates");
  if (new Set(protectedGates).size !== protectedGates.length) invalid("protected_gates repeats an entry");
  const rawObs = p.obligations ?? [];
  if (!Array.isArray(rawObs) || rawObs.length > LIMITS.obligations) invalid(`obligations must hold at most ${LIMITS.obligations} entries`);
  const obligations = rawObs.map((o, i) => {
    if (!isObj2(o) || typeof o.id !== "string" || typeof o.kind !== "string" || typeof o.node_id !== "string" || typeof o.invocation_id !== "string") return invalid(`obligations[${i}] lacks id/kind/node_id/invocation_id`);
    return { id: o.id, kind: o.kind, node_id: o.node_id, invocation_id: o.invocation_id };
  });
  const rawInvs = p.invocations ?? [];
  if (!Array.isArray(rawInvs) || rawInvs.length > LIMITS.obligations) invalid(`invocations must hold at most ${LIMITS.obligations} entries`);
  const invocations = /* @__PURE__ */ new Map();
  for (const [i, v] of rawInvs.entries()) {
    if (!isObj2(v) || typeof v.id !== "string" || typeof v.node_id !== "string") invalid(`invocations[${i}] lacks id/node_id`);
    const inv = v;
    if (invocations.has(inv.id)) invalid(`invocation ${inv.id} is declared twice`);
    invocations.set(inv.id, inv.node_id);
  }
  return { cls: p.class, nodes, edges, entry: p.entry, protectedGates, obligations, invocations };
}
function verifyProtectedPaths(raw) {
  let g;
  try {
    g = parse2(raw);
  } catch (err) {
    if (err instanceof Invalid) return { ok: false, violations: [{ rule: "invalid-projection", detail: err.message }] };
    throw err;
  }
  const found = /* @__PURE__ */ new Map();
  const flag = (rule, detail) => found.set(`${rule}\0${detail}`, { rule, detail });
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const succ = /* @__PURE__ */ new Map();
  for (const e of g.edges) succ.set(e.from, [...succ.get(e.from) ?? [], e.to]);
  const reachFrom = (start, without) => {
    const seen = /* @__PURE__ */ new Set();
    if (start === without) return seen;
    const stack = [start];
    while (stack.length) {
      const id3 = stack.pop();
      if (seen.has(id3)) continue;
      seen.add(id3);
      for (const to of succ.get(id3) ?? []) if (to !== without && !seen.has(to)) stack.push(to);
    }
    return seen;
  };
  const reach = reachFrom(g.entry, null);
  const withoutCache = /* @__PURE__ */ new Map();
  const reachWithout = (id3) => {
    let s = withoutCache.get(id3);
    if (!s) withoutCache.set(id3, s = reachFrom(g.entry, id3));
    return s;
  };
  const dominates = (d, target) => d === target || !reachWithout(d).has(target);
  const gateOf = /* @__PURE__ */ new Map();
  for (const n of g.nodes) {
    if (n.effect === "gate" && n.gate_role === null) flag("gate-not-protected", `gate node ${n.id} has no gate_role`);
    if (n.gate_role === null) continue;
    if (n.effect !== "gate") flag("gate-not-protected", `node ${n.id} holds gate role ${n.gate_role} without a gate effect`);
    if (!n.required) flag("gate-not-protected", `gate ${n.id} cannot be made skippable (required=false)`);
    if (!g.protectedGates.includes(n.id)) flag("gate-not-protected", `gate ${n.id} (${n.gate_role}) is missing from protected_gates`);
    if (gateOf.has(n.gate_role)) flag("gate-not-protected", `gate role ${n.gate_role} is held by both ${gateOf.get(n.gate_role)} and ${n.id}`);
    else gateOf.set(n.gate_role, n.id);
  }
  for (const id3 of g.protectedGates) {
    const n = byId.get(id3);
    if (!n || n.gate_role === null) flag("gate-not-protected", `protected gate ${id3} is not a gate-role node`);
  }
  const missingClass = (CLASS_REQUIRED_GATE_ROLES[g.cls] ?? []).filter((r) => !gateOf.has(r));
  if (missingClass.length) flag("class-gate-missing", `${g.cls} requires gate roles ${missingClass.join(", ")}`);
  const releases = g.nodes.filter((n) => n.effect === "release");
  if (releases.length) {
    const missing = [...RELEASE_REQUIRED_GATE_ROLES, ...RELEASE_CLASS_GATE_ROLES[g.cls] ?? []].filter((r) => !gateOf.has(r));
    if (missing.length) flag("class-gate-missing", `release work requires gate roles ${missing.join(", ")}`);
  }
  const gateNodes = g.nodes.filter((n) => n.gate_role !== null).map((n) => n.id);
  for (const id3 of gateNodes) if (!reach.has(id3)) flag("gate-unreachable", `protected gate ${id3} is not reachable from entry ${g.entry}`);
  for (const n of g.nodes) {
    const c = classifyActionTokens([...n.capabilities, n.role, ...n.outputTypes]);
    if (c.release.length && n.effect !== "release") flag("disguised-release", `node ${n.id} carries release-like ${c.release.join(", ")} under effect '${n.effect}'`);
    if (c.privileged.length && n.effect !== "privileged_operation" && n.effect !== "release") {
      flag("disguised-privileged", `node ${n.id} carries privileged ${c.privileged.join(", ")} under effect '${n.effect}'`);
    }
  }
  for (const r of releases) {
    if (!reach.has(r.id)) {
      flag("release-unreachable", `release node ${r.id} is not reachable from entry ${g.entry}; its gating cannot be proven`);
      continue;
    }
    const skipped = gateNodes.filter((gid) => !dominates(gid, r.id));
    if (skipped.length) flag("release-bypasses-gate", `release node ${r.id} is reachable without passing ${skipped.join(", ")}`);
  }
  const rank = (r) => GATE_ORDER.indexOf(r);
  const present = [...gateOf.entries()].sort((a, b) => rank(a[0]) - rank(b[0]));
  for (let i = 0; i < present.length; i++) {
    for (let j = i + 1; j < present.length; j++) {
      const [ra, a] = present[i], [rb, b] = present[j];
      if (reach.has(b) && !dominates(a, b)) flag("gate-order", `gate ${b} (${rb}) is reachable without passing ${a} (${ra}); order is ${GATE_ORDER.join(" -> ")}`);
    }
  }
  const d5 = gateOf.get("d5");
  for (const n of g.nodes) {
    if (n.effect !== "privileged_operation") continue;
    if (!d5) flag("privileged-ungated", `privileged operation ${n.id} needs a D5 gate and the graph has none`);
    else if (!dominates(d5, n.id)) flag("privileged-ungated", `privileged operation ${n.id} is reachable without passing D5 gate ${d5}`);
  }
  for (const n of g.nodes) {
    if (n.within_gate === null) continue;
    const owner = gateOf.get(n.within_gate);
    if (n.gate_role !== null || !owner || ["release", "privileged_operation", "gate"].includes(n.effect)) {
      flag("invalid-gate-scope", `node ${n.id} cannot scope into gate role ${n.within_gate}`);
      continue;
    }
    for (const [r, gid] of present) {
      if (rank(r) < rank(n.within_gate) && !dominates(gid, n.id)) flag("assurance-outside-gate", `${n.id} (in ${n.within_gate}) can run before gate ${gid} (${r})`);
    }
    if (!reachFrom(n.id, null).has(owner) || reach.has(n.id) && dominates(owner, n.id)) {
      flag("assurance-outside-gate", `${n.id} (in ${n.within_gate}) does not run before its gate ${owner}`);
    }
    if (n.required && reach.has(owner) && !dominates(n.id, owner)) flag("assurance-outside-gate", `required ${n.id} can be skipped on a path to its gate ${owner}`);
  }
  const inQa = (id3) => {
    const n = id3 === void 0 ? void 0 : byId.get(id3);
    return !!n && (n.gate_role === "qa" || n.within_gate === "qa");
  };
  for (const o of g.obligations) {
    const invNode = g.invocations.get(o.invocation_id);
    if (!byId.has(o.node_id)) flag("assurance-unbound", `obligation ${o.id} names unknown node ${o.node_id}`);
    if (invNode === void 0) flag("assurance-unbound", `obligation ${o.id} names unknown invocation ${o.invocation_id}`);
    else if (invNode !== o.node_id) flag("assurance-unbound", `obligation ${o.id} is at ${o.node_id} but its invocation ${o.invocation_id} ran at ${invNode}`);
    if (QA_ASSURANCE_KINDS.includes(o.kind) && (!inQa(o.node_id) || invNode !== void 0 && !inQa(invNode))) {
      flag("assurance-outside-gate", `${o.kind} obligation ${o.id} is bound outside the QA gate scope`);
    }
  }
  if (!found.size) return { ok: true };
  const violations = [...found.entries()].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(([, v]) => v);
  return { ok: false, violations };
}

// src/domains/lifecycle/workflows/components/workflow-component-compiler.ts
var WORKFLOW_COMPONENT_SCHEMA_VERSION = "guild.workflow_component.v1";
var WORKFLOW_COMPILE_MANIFEST_SCHEMA_VERSION = "guild.workflow_compile_manifest.v1";
var WORKFLOW_PROJECTION_V2_SCHEMA_VERSION = "guild.stack.workflow-projection.v2";
var WORKFLOW_COMPILER_ID = "guild.workflow_compiler";
var WORKFLOW_COMPILER_VERSION = "1";
var COMPONENT_DEFINITION_SEGMENT = "components";
var COMPILER_LIMITS = Object.freeze({
  maxNodes: 1e3,
  maxEdges: 5e3,
  maxComponents: 100,
  maxProtectedGates: 10,
  maxCallDepth: 8,
  maxStepNesting: 16,
  maxSteps: 100,
  maxRepeatRounds: 10,
  maxTotalRounds: 100,
  maxPorts: 50,
  maxCapabilities: 50,
  maxConditionTerms: 8,
  maxPathStates: 1e4
});
var COMPONENT_EFFECTS = Object.freeze(["read", "write", "review", "gate", "privileged_operation", "release"]);
var COMPONENT_GATE_ROLES = Object.freeze(["d5", "qa", "ops", "d8"]);
var COMPONENT_CONDITION_KINDS = Object.freeze(["outcome", "no_unresolved_questions", "obligations_accepted", "artifact_present", "all_of", "any_of"]);
var COMPONENT_STEP_KINDS = Object.freeze(["task", "sequence", "repeat", "call"]);
var CLASS_REQUIRED_GATE_ROLES2 = Object.freeze({ product: ["d5", "qa", "d8"] });
var RELEASE_REQUIRED_GATE_ROLES2 = ["d5", "qa", "d8"];
var RELEASE_CLASS_GATE_ROLES2 = Object.freeze({ ops: ["ops"] });
var ID2 = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
var STEP_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;
var VERSION = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
var PORT_TYPE = /^[a-z][a-z0-9_.:-]{0,127}$/;
function componentExitOutcome(doc) {
  return doc.exit ?? "next";
}
function canonicalJson4(value) {
  if (value === null || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("non-finite number in canonical JSON");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson4).join(",")}]`;
  if (isPlain(value)) {
    const keys = Object.keys(value).filter((k) => value[k] !== void 0).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson4(value[k])}`).join(",")}}`;
  }
  throw new Error(`value of type ${typeof value} is not canonical JSON`);
}
function sha256Of(value) {
  return `sha256:${crypto9.createHash("sha256").update(canonicalJson4(value), "utf8").digest("hex")}`;
}
var COMPILER_HASH = sha256Of({
  id: WORKFLOW_COMPILER_ID,
  version: WORKFLOW_COMPILER_VERSION,
  limits: COMPILER_LIMITS,
  step_kinds: COMPONENT_STEP_KINDS,
  condition_kinds: COMPONENT_CONDITION_KINDS,
  edge_outcomes: ["next", "repeat"],
  protected_paths: PROTECTED_PATHS_VERSION
});
function isPlain(v) {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}
function exactKeys(v, required, optional = []) {
  for (const k of required) if (!(k in v)) return `missing '${k}'`;
  for (const k of Object.keys(v)) if (!required.includes(k) && !optional.includes(k)) return `unknown key '${k}'`;
  return null;
}
var show2 = (v) => typeof v === "string" ? v.slice(0, 80) : typeof v === "number" || typeof v === "boolean" || v === null ? `${v}` : typeof v;
var Abort = class extends Error {
  constructor(violation) {
    super(violation.detail);
    this.violation = violation;
  }
  violation;
};
function fail2(rule, detail) {
  throw new Abort({ rule, detail });
}
var DETACH_MAX_VALUES = 2e5;
var DETACH_MAX_DEPTH = 64;
function detach(value, rule, where) {
  let budget = DETACH_MAX_VALUES;
  const walk = (v, depth, at) => {
    if (--budget < 0) fail2("unbounded-expansion", `${where} holds more than ${DETACH_MAX_VALUES} values`);
    if (depth > DETACH_MAX_DEPTH) fail2(rule, `${at} nests deeper than ${DETACH_MAX_DEPTH}`);
    if (v === null || typeof v === "string" || typeof v === "boolean") return v;
    if (typeof v === "number") {
      if (!Number.isFinite(v)) fail2(rule, `${at} holds a non-finite number`);
      return v;
    }
    if (typeof v !== "object") fail2(rule, `${at} holds a ${typeof v}, which is not JSON data`);
    const isArr = Array.isArray(v);
    const proto = Object.getPrototypeOf(v);
    if (isArr ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) fail2(rule, `${at} is not a plain object or array`);
    const keys = Reflect.ownKeys(v);
    const len = isArr ? v.length : 0;
    if (isArr && keys.length !== len + 1) fail2(rule, `${at} is a sparse or decorated array`);
    const out = isArr ? new Array(len) : {};
    for (const k of keys) {
      if (typeof k === "symbol") fail2(rule, `${at} carries a symbol key`);
      if (isArr && k === "length") continue;
      if (k === "toJSON" || k === "__proto__") fail2(rule, `${at} carries a reserved key '${k}'`);
      const d = Object.getOwnPropertyDescriptor(v, k);
      if (!("value" in d) || !d.enumerable) fail2(rule, `${at}.${k} is an accessor or hidden property`);
      if (isArr && !/^(0|[1-9][0-9]*)$/.test(k)) fail2(rule, `${at} is a decorated array`);
      out[k] = walk(d.value, depth + 1, `${at}.${k}`);
    }
    return out;
  };
  return walk(value, 0, where);
}
function refKey(ref) {
  return `${ref.id}@${ref.version}`;
}
function checkPorts(v, where) {
  if (!Array.isArray(v) || v.length > COMPILER_LIMITS.maxPorts) fail2("invalid-component", `${where} must be an array of at most ${COMPILER_LIMITS.maxPorts} ports`);
  const names = /* @__PURE__ */ new Set();
  for (const p of v) {
    if (!isPlain(p) || exactKeys(p, ["name", "type"]) !== null) fail2("invalid-component", `${where} port must be exactly {name, type}`);
    if (typeof p.name !== "string" || !ID2.test(p.name)) fail2("invalid-component", `${where} port name '${show2(p.name)}' is not an id`);
    if (typeof p.type !== "string" || !PORT_TYPE.test(p.type)) fail2("invalid-component", `${where} port type '${show2(p.type)}' is not a typed artifact`);
    if (names.has(p.name)) fail2("invalid-component", `${where} declares port '${p.name}' twice`);
    names.add(p.name);
  }
}
function checkIdList(v, max, where) {
  if (!Array.isArray(v) || v.length > max) fail2("invalid-component", `${where} must be an array of at most ${max} ids`);
  if (new Set(v).size !== v.length) fail2("invalid-component", `${where} repeats an entry`);
  for (const x of v) if (typeof x !== "string" || !ID2.test(x)) fail2("invalid-component", `${where} entry '${show2(x)}' is not an id`);
}
function checkGateRole(v, where) {
  if (v !== void 0 && v !== null && !COMPONENT_GATE_ROLES.includes(v)) fail2("invalid-component", `${where} '${show2(v)}' is not a gate role`);
}
function checkCondition(c, depth, where) {
  if (!isPlain(c) || typeof c.kind !== "string") fail2("bad-condition", `${where} must be a declarative condition object, not ${typeof c}`);
  const bad = (why) => fail2("bad-condition", `${where}: ${why}`);
  switch (c.kind) {
    case "outcome":
      if (exactKeys(c, ["kind", "equals"]) !== null) bad("outcome takes exactly {kind, equals}");
      if (typeof c.equals !== "string" || !ID2.test(c.equals)) bad("outcome 'equals' must be an id");
      return;
    case "no_unresolved_questions":
    case "obligations_accepted":
      if (exactKeys(c, ["kind"]) !== null) bad(`${c.kind} takes no arguments`);
      return;
    case "artifact_present":
      if (exactKeys(c, ["kind", "name"]) !== null) bad("artifact_present takes exactly {kind, name}");
      if (typeof c.name !== "string" || !ID2.test(c.name)) bad("artifact_present 'name' must be an id");
      return;
    case "all_of":
    case "any_of": {
      if (depth > 0) bad("combinators do not nest");
      if (exactKeys(c, ["kind", "conditions"]) !== null) bad(`${c.kind} takes exactly {kind, conditions}`);
      const terms = c.conditions;
      if (!Array.isArray(terms) || terms.length === 0 || terms.length > COMPILER_LIMITS.maxConditionTerms) bad(`${c.kind} needs 1..${COMPILER_LIMITS.maxConditionTerms} terms`);
      for (const t of terms) checkCondition(t, depth + 1, where);
      return;
    }
    default:
      bad(`unknown condition kind '${c.kind}'`);
  }
}
function checkStep(s, depth, ids, where) {
  if (depth > COMPILER_LIMITS.maxStepNesting) fail2("depth-exceeded", `${where} nests steps deeper than ${COMPILER_LIMITS.maxStepNesting}`);
  if (!isPlain(s) || typeof s.kind !== "string") fail2("invalid-component", `${where} step must be an object with a kind`);
  if (s.kind === "parallel") fail2("parallel-join-unsupported", `${where}: parallel joins are excluded from the first release`);
  if (!COMPONENT_STEP_KINDS.includes(s.kind)) fail2("unknown-step-kind", `${where}: step kind '${s.kind}' is not one of ${COMPONENT_STEP_KINDS.join(", ")}`);
  if (typeof s.id !== "string" || !STEP_ID.test(s.id)) fail2("invalid-component", `${where}: step id '${show2(s.id)}' must match ${STEP_ID}`);
  if (s.id === END_NODE_ID) fail2("reserved-id", `${where}: step id '${END_NODE_ID}' is reserved for the class graph's end node`);
  if (ids.has(s.id)) fail2("duplicate-step-id", `${where}: step id '${s.id}' is declared twice in one component`);
  ids.add(s.id);
  const at = `${where}/${s.id}`;
  switch (s.kind) {
    case "task": {
      const k = exactKeys(s, ["kind", "id", "effect", "role", "capabilities", "inputs", "outputs"], ["required", "gate_role", "within_gate"]);
      if (k) fail2("invalid-component", `${at}: ${k}`);
      if (!COMPONENT_EFFECTS.includes(s.effect)) fail2("invalid-component", `${at}: effect '${show2(s.effect)}' is not one of ${COMPONENT_EFFECTS.join(", ")}`);
      if (typeof s.role !== "string" || !ID2.test(s.role)) fail2("invalid-component", `${at}: role must be an id`);
      checkIdList(s.capabilities, COMPILER_LIMITS.maxCapabilities, `${at} capabilities`);
      checkPorts(s.inputs, `${at} inputs`);
      checkPorts(s.outputs, `${at} outputs`);
      if (s.required !== void 0 && typeof s.required !== "boolean") fail2("invalid-component", `${at}: required must be boolean`);
      checkGateRole(s.gate_role, `${at} gate_role`);
      checkGateRole(s.within_gate, `${at} within_gate`);
      return;
    }
    case "sequence": {
      const k = exactKeys(s, ["kind", "id", "steps"]);
      if (k) fail2("invalid-component", `${at}: ${k}`);
      if (!Array.isArray(s.steps) || s.steps.length === 0 || s.steps.length > COMPILER_LIMITS.maxSteps) fail2("invalid-component", `${at}: sequence needs 1..${COMPILER_LIMITS.maxSteps} steps`);
      for (const c of s.steps) checkStep(c, depth + 1, ids, at);
      return;
    }
    case "repeat": {
      const k = exactKeys(s, ["kind", "id", "body"], ["max_rounds", "until"]);
      if (k) fail2("invalid-component", `${at}: ${k}`);
      const m = s.max_rounds;
      if (typeof m !== "number" || !Number.isInteger(m) || m < 1 || m > COMPILER_LIMITS.maxRepeatRounds) {
        fail2("unbounded-repeat", `${at}: max_rounds must be an integer in 1..${COMPILER_LIMITS.maxRepeatRounds}, got ${show2(m)}`);
      }
      if (s.until === void 0) fail2("bad-condition", `${at}: repeat needs an 'until' condition`);
      checkCondition(s.until, 0, `${at} until`);
      checkStep(s.body, depth + 1, ids, at);
      return;
    }
    case "call": {
      const k = exactKeys(s, ["kind", "id", "component"]);
      if (k) fail2("invalid-component", `${at}: ${k}`);
      const ref = s.component;
      if (!isPlain(ref) || exactKeys(ref, ["id", "version"]) !== null || typeof ref.id !== "string" || !ID2.test(ref.id) || typeof ref.version !== "string" || !VERSION.test(ref.version)) {
        fail2("invalid-component", `${at}: component must be a typed reference {id, version}`);
      }
      if (ref.id === END_NODE_ID) fail2("reserved-id", `${at}: a component may not target '${END_NODE_ID}'`);
      return;
    }
  }
}
function checkComponent(raw) {
  try {
    const doc = detach(raw, "invalid-component", "component");
    if (!isPlain(doc)) fail2("invalid-component", "component is not a mapping");
    const k = exactKeys(doc, ["schema_version", "id", "version", "effects", "inputs", "outputs", "body"], ["exit"]);
    if (k) fail2("invalid-component", `component: ${k}`);
    if (doc.schema_version !== WORKFLOW_COMPONENT_SCHEMA_VERSION) fail2("invalid-component", `schema_version '${show2(doc.schema_version)}' is not ${WORKFLOW_COMPONENT_SCHEMA_VERSION}`);
    if (typeof doc.id !== "string" || !ID2.test(doc.id)) fail2("invalid-component", `component id '${show2(doc.id)}' is not an id`);
    if (typeof doc.version !== "string" || !VERSION.test(doc.version)) fail2("invalid-component", `component version '${show2(doc.version)}' is invalid`);
    if (doc.id === END_NODE_ID) fail2("reserved-id", `component id '${END_NODE_ID}' is reserved for the class graph's end node`);
    const where = `${doc.id}@${doc.version}`;
    if (!Array.isArray(doc.effects) || doc.effects.length === 0 || new Set(doc.effects).size !== doc.effects.length || !doc.effects.every((e) => COMPONENT_EFFECTS.includes(e))) {
      fail2("invalid-component", `${where}: effects must be a non-empty unique subset of ${COMPONENT_EFFECTS.join(", ")}`);
    }
    checkPorts(doc.inputs, `${where} inputs`);
    checkPorts(doc.outputs, `${where} outputs`);
    checkStep(doc.body, 0, /* @__PURE__ */ new Set(), where);
    if (doc.exit !== void 0 && !WORKFLOW_EDGE_OUTCOMES.includes(doc.exit)) {
      fail2("invalid-component", `${where}: exit '${show2(doc.exit)}' is not one of ${WORKFLOW_EDGE_OUTCOMES.join(", ")}`);
    }
    if (doc.exit === "complete") fail2("reserved-id", `${where}: exit 'complete' completes the run, which only the class graph's end edge may`);
    return { doc, violations: [] };
  } catch (err) {
    if (err instanceof Abort) return { violations: [err.violation] };
    throw err;
  }
}
var REGISTRY_FACTORY = /* @__PURE__ */ Symbol("createComponentRegistry");
var REGISTRY_ENTRIES = /* @__PURE__ */ new WeakMap();
function registryEntries(registry) {
  const entries = typeof registry === "object" && registry !== null ? REGISTRY_ENTRIES.get(registry) : void 0;
  if (!entries) fail2("invalid-request", "registry must come from createComponentRegistry");
  return entries;
}
var WorkflowComponentRegistry = class {
  constructor(token, entries) {
    if (token !== REGISTRY_FACTORY) throw new TypeError("WorkflowComponentRegistry is built by createComponentRegistry, which validates every document");
    REGISTRY_ENTRIES.set(this, new Map([...entries].map(([k, e]) => [k, Object.freeze({ doc: e.doc, sha256: e.sha256 })])));
    Object.freeze(this);
  }
  /** A frozen entry: the document and the hash it was registered under cannot be separated. */
  get(ref) {
    return registryEntries(this).get(refKey(ref));
  }
  /** Sorted `id@version` keys. */
  keys() {
    return [...registryEntries(this).keys()].sort();
  }
};
function deepFreeze2(v) {
  if (v && typeof v === "object") {
    for (const x of Object.values(v)) deepFreeze2(x);
    Object.freeze(v);
  }
  return v;
}
function createComponentRegistry(docs, labels = []) {
  const violations = [];
  const entries = /* @__PURE__ */ new Map();
  docs.forEach((raw, i) => {
    const label = labels[i] ?? `component[${i}]`;
    const checked = checkComponent(raw);
    if (!checked.doc) {
      for (const v of checked.violations) violations.push({ rule: v.rule, detail: `${label}: ${v.detail}` });
      return;
    }
    const doc = deepFreeze2(checked.doc);
    const key = refKey(doc);
    if (entries.has(key)) {
      violations.push({ rule: "duplicate-component", detail: `${label}: ${key} is registered twice` });
      return;
    }
    entries.set(key, { doc, sha256: sha256Of(doc) });
  });
  if (violations.length) return { ok: false, violations };
  return { ok: true, registry: new WorkflowComponentRegistry(REGISTRY_FACTORY, entries) };
}
function readComponentDir(dir, docs, labels, violations) {
  if (!fs27.existsSync(dir)) return;
  for (const f of fs27.readdirSync(dir).filter((x) => /\.ya?ml$/.test(x)).sort()) {
    const file = path40.join(dir, f);
    try {
      docs.push(loadYamlApi().load(fs27.readFileSync(file, "utf8")));
      labels.push(file);
    } catch (err) {
      violations.push({ rule: "invalid-component", detail: `${file}: ${err.message}` });
    }
  }
}
function loadComponentRegistry(opts = {}) {
  const cwd = opts.cwd ?? process.cwd();
  const storage = opts.storage ?? createGuildStorage(cwd);
  let wsRoot = null;
  if (opts.workspaceRoot !== void 0) wsRoot = opts.workspaceRoot;
  else if (!opts.storage) {
    try {
      wsRoot = inheritanceRoot(cwd);
    } catch {
      wsRoot = null;
    }
  }
  const violations = [];
  const pDocs = [], pLabels = [];
  readComponentDir(storage.definition(COMPONENT_DEFINITION_SEGMENT), pDocs, pLabels, violations);
  const wDocs = [], wLabels = [];
  if (wsRoot !== null) {
    readComponentDir(createGuildStorage(wsRoot, { activeRoot: wsRoot, profile: "standalone" }).definition(COMPONENT_DEFINITION_SEGMENT), wDocs, wLabels, violations);
  }
  if (violations.length) return { ok: false, violations };
  const idOf = (d) => isPlain(d) && typeof d.id === "string" ? d.id : null;
  const verOf = (d) => isPlain(d) && typeof d.version === "string" ? d.version : "?";
  const projectIds = new Set(pDocs.map(idOf).filter((x) => x !== null));
  const shadowedIds = /* @__PURE__ */ new Map();
  const docs = [], labels = [];
  const levelOf = [];
  wDocs.forEach((d, i) => {
    const id3 = idOf(d);
    if (id3 !== null && projectIds.has(id3)) {
      const s = shadowedIds.get(id3) ?? { id: id3, project_versions: [], workspace_versions: [] };
      s.workspace_versions.push(verOf(d));
      shadowedIds.set(id3, s);
      return;
    }
    docs.push(d);
    labels.push(wLabels[i]);
    levelOf.push("workspace");
  });
  pDocs.forEach((d, i) => {
    const id3 = idOf(d);
    if (id3 !== null && shadowedIds.has(id3)) shadowedIds.get(id3).project_versions.push(verOf(d));
    docs.push(d);
    labels.push(pLabels[i]);
    levelOf.push("project");
  });
  const r = createComponentRegistry(docs, labels);
  if (!r.ok) return r;
  const levels = {};
  docs.forEach((d, i) => {
    if (isPlain(d) && typeof d.id === "string" && typeof d.version === "string") levels[`${d.id}@${d.version}`] = levelOf[i];
  });
  const shadowed = [...shadowedIds.values()].map((s) => ({ id: s.id, project_versions: [...s.project_versions].sort(), workspace_versions: [...s.workspace_versions].sort() })).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return { ok: true, registry: r.registry, shadowed, levels, workspace_root: wsRoot };
}
function walkSteps(s, visit) {
  visit(s);
  if (s.kind === "sequence") for (const c of s.steps) walkSteps(c, visit);
  else if (s.kind === "repeat") walkSteps(s.body, visit);
}
function normalisePolicy(policy) {
  if (!isPlain(policy) || exactKeys(policy, ["roles"]) !== null || !isPlain(policy.roles)) fail2("invalid-request", "policy must be exactly {roles: {role: [capability]}}");
  const out = /* @__PURE__ */ new Map();
  for (const role of Object.keys(policy.roles).sort()) {
    if (!ID2.test(role)) fail2("invalid-request", `policy role '${role}' is not an id`);
    const caps = policy.roles[role];
    if (!Array.isArray(caps) || caps.length > COMPILER_LIMITS.maxCapabilities || !caps.every((c) => typeof c === "string" && ID2.test(c))) {
      fail2("invalid-request", `policy role '${role}' capabilities must be ids`);
    }
    out.set(role, [...new Set(caps)].sort());
  }
  return out;
}
function resolveClosure(registry, root) {
  const entries = /* @__PURE__ */ new Map();
  const state = /* @__PURE__ */ new Map();
  const depth = /* @__PURE__ */ new Map();
  const nodes = /* @__PURE__ */ new Map();
  const rounds = /* @__PURE__ */ new Map();
  const cap = (n, max) => Math.min(n, max + 1);
  const visit = (ref, stack) => {
    const key = refKey(ref);
    if (state.get(key) === "active") {
      fail2("recursive-composition", `component cycle ${[...stack.slice(stack.indexOf(key)), key].join(" -> ")}`);
    }
    if (state.get(key) === "done") return;
    const entry = registry.get(key);
    if (!entry) fail2("unknown-component", `${stack.length ? stack[stack.length - 1] : "request"} references ${key}, which is not registered`);
    if (sha256Of(entry.doc) !== entry.sha256) fail2("invalid-component", `${key} no longer matches the hash it was registered under`);
    state.set(key, "active");
    entries.set(key, entry);
    if (entries.size > COMPILER_LIMITS.maxComponents) fail2("unbounded-expansion", `composition references more than ${COMPILER_LIMITS.maxComponents} components`);
    const measure = (s) => {
      switch (s.kind) {
        case "task":
          return { n: 1, r: 1, d: 0 };
        case "call": {
          const ck = refKey(s.component);
          visit(s.component, [...stack, key]);
          return { n: nodes.get(ck), r: rounds.get(ck), d: depth.get(ck) + 1 };
        }
        case "sequence": {
          let n = 0, r = 1, d = 0;
          for (const c of s.steps) {
            const m2 = measure(c);
            n = cap(n + m2.n, COMPILER_LIMITS.maxNodes);
            r = Math.max(r, m2.r);
            d = Math.max(d, m2.d);
          }
          return { n, r, d };
        }
        case "repeat": {
          const m2 = measure(s.body);
          return { n: m2.n, r: cap(m2.r * s.max_rounds, COMPILER_LIMITS.maxTotalRounds), d: m2.d };
        }
      }
    };
    const m = measure(entry.doc.body);
    if (m.d > COMPILER_LIMITS.maxCallDepth) fail2("depth-exceeded", `${key} nests calls ${m.d} deep; the cap is ${COMPILER_LIMITS.maxCallDepth}`);
    if (m.n > COMPILER_LIMITS.maxNodes) fail2("unbounded-expansion", `${key} expands past ${COMPILER_LIMITS.maxNodes} nodes`);
    if (m.r > COMPILER_LIMITS.maxTotalRounds) fail2("unbounded-expansion", `${key} nests repeats past ${COMPILER_LIMITS.maxTotalRounds} total rounds`);
    depth.set(key, m.d);
    nodes.set(key, m.n);
    rounds.set(key, m.r);
    state.set(key, "done");
  };
  visit(root, []);
  const order = [...entries.keys()].sort((a, b) => {
    const ea = entries.get(a).doc, eb = entries.get(b).doc;
    return ea.id < eb.id ? -1 : ea.id > eb.id ? 1 : ea.version < eb.version ? -1 : ea.version > eb.version ? 1 : 0;
  });
  return { order, entries };
}
function checkEffects(closure) {
  for (const key of closure.order) {
    const doc = closure.entries.get(key).doc;
    walkSteps(doc.body, (s) => {
      if (s.kind === "task" && !doc.effects.includes(s.effect)) fail2("undeclared-effect", `${key} task '${s.id}' has effect '${s.effect}' outside its declared effects`);
      if (s.kind === "call") {
        const callee = closure.entries.get(refKey(s.component)).doc;
        const hidden = callee.effects.filter((e) => !doc.effects.includes(e));
        if (hidden.length) fail2("undeclared-effect", `${key} calls ${refKey(s.component)}, which can ${hidden.join(", ")} outside ${key}'s declared effects`);
      }
    });
  }
}
function expand(closure, rootKey, roles) {
  const out = { nodes: [], edges: [], namespace: [], loops: [] };
  const ns = (callPath, id3) => {
    const full = [...callPath, id3].join(".");
    if (!ID2.test(full)) fail2("namespace-overflow", `namespaced id '${full}' exceeds the C8 id pattern`);
    return full;
  };
  const provide = (avail2, ports, where) => {
    for (const p of ports) {
      const prior = avail2.get(p.name);
      if (prior !== void 0 && prior !== p.type) fail2("incompatible-artifact", `${where} produces '${p.name}' as ${p.type}, already ${prior}`);
      avail2.set(p.name, p.type);
    }
  };
  const consume = (avail2, ports, where) => {
    for (const p of ports) {
      const have = avail2.get(p.name);
      if (have === void 0) fail2("unsatisfied-input", `${where} needs '${p.name}' (${p.type}), which nothing earlier produces`);
      if (have !== p.type) fail2("incompatible-artifact", `${where} needs '${p.name}' as ${p.type}, but it is ${have}`);
    }
  };
  const run = (s, key, callPath, compPath, avail2) => {
    const entry = closure.entries.get(key);
    switch (s.kind) {
      case "task": {
        const id3 = ns(callPath, s.id);
        consume(avail2, s.inputs, `node ${id3}`);
        const granted = roles.get(s.role);
        if (!granted) fail2("incompatible-role", `node ${id3} needs role '${s.role}', which the phase team does not have`);
        const missing = s.capabilities.filter((c) => !granted.includes(c));
        if (missing.length) fail2("incompatible-role", `node ${id3} needs ${missing.join(", ")} from role '${s.role}', which grants only [${granted.join(", ")}]`);
        out.nodes.push({
          id: id3,
          component_id: entry.doc.id,
          component_hash: entry.sha256,
          effect: s.effect,
          gate_role: s.gate_role ?? null,
          within_gate: s.within_gate ?? null,
          role: s.role,
          capabilities: [...s.capabilities],
          inputs: s.inputs.map((p) => ({ name: p.name, type: p.type })),
          outputs: s.outputs.map((p) => ({ name: p.name, type: p.type })),
          required: s.required ?? true
        });
        out.namespace.push({ node_id: id3, call_path: [...callPath], component_path: [...compPath], step_id: s.id });
        provide(avail2, s.outputs, `node ${id3}`);
        return { entry: id3, exit: id3 };
      }
      case "sequence": {
        let first = null;
        let prev = null;
        for (const c of s.steps) {
          const f2 = run(c, key, callPath, compPath, avail2);
          if (prev) out.edges.push({ from: prev.exit, to: f2.entry, on: "next" });
          first ??= f2;
          prev = f2;
        }
        return { entry: first.entry, exit: prev.exit };
      }
      case "repeat": {
        const f2 = run(s.body, key, callPath, compPath, avail2);
        out.edges.push({ from: f2.exit, to: f2.entry, on: "repeat" });
        out.loops.push({ id: ns(callPath, s.id), entry: f2.entry, exit: f2.exit, max_rounds: s.max_rounds, until: JSON.parse(JSON.stringify(s.until)) });
        return f2;
      }
      case "call": {
        const ck = refKey(s.component);
        const callee = closure.entries.get(ck).doc;
        const at = `call ${ns(callPath, s.id)} -> ${ck}`;
        consume(avail2, callee.inputs, at);
        const inner = new Map(callee.inputs.map((p) => [p.name, p.type]));
        const f2 = run(callee.body, ck, [...callPath, s.id], [...compPath, ck], inner);
        checkOutputs(callee, inner, ck);
        provide(avail2, callee.outputs, at);
        return f2;
      }
    }
  };
  const checkOutputs = (doc, avail2, key) => {
    for (const p of doc.outputs) {
      const have = avail2.get(p.name);
      if (have === void 0) fail2("unsatisfied-output", `${key} declares output '${p.name}' that its body never produces`);
      if (have !== p.type) fail2("incompatible-artifact", `${key} declares output '${p.name}' as ${p.type}, but its body produces ${have}`);
    }
  };
  const root = closure.entries.get(rootKey).doc;
  const avail = new Map(root.inputs.map((p) => [p.name, p.type]));
  const f = run(root.body, rootKey, [], [rootKey], avail);
  checkOutputs(root, avail, rootKey);
  const seenIds = /* @__PURE__ */ new Set();
  for (const n of out.nodes) {
    if (seenIds.has(n.id)) fail2("duplicate-step-id", `expanded node id '${n.id}' is not unique`);
    seenIds.add(n.id);
  }
  if (out.edges.length > COMPILER_LIMITS.maxEdges) fail2("unbounded-expansion", `expansion has ${out.edges.length} edges; the cap is ${COMPILER_LIMITS.maxEdges}`);
  return { ...out, entry: f.entry, exitNode: f.exit };
}
function checkGates(cls, x) {
  const roleOwner = /* @__PURE__ */ new Map();
  for (const n of x.nodes) {
    if (n.effect === "gate" && n.gate_role === null) fail2("gate-not-protected", `gate node ${n.id} has no gate_role`);
    if (n.gate_role !== null) {
      if (n.effect !== "gate") fail2("gate-not-protected", `node ${n.id} holds gate role ${n.gate_role} without a gate effect`);
      if (!n.required) fail2("gate-not-protected", `gate ${n.id} cannot be made skippable (required=false)`);
      if (roleOwner.has(n.gate_role)) fail2("gate-not-protected", `gate role ${n.gate_role} is held by both ${roleOwner.get(n.gate_role)} and ${n.id}`);
      roleOwner.set(n.gate_role, n.id);
    }
  }
  for (const n of x.nodes) {
    if (n.within_gate === null) continue;
    if (n.gate_role !== null || !roleOwner.has(n.within_gate)) fail2("invalid-gate-scope", `node ${n.id} scopes into gate role ${n.within_gate}, which no gate holds`);
    if (["release", "privileged_operation", "gate"].includes(n.effect)) fail2("invalid-gate-scope", `node ${n.id} cannot hold a ${n.effect} effect inside a gate scope`);
  }
  const protectedGates = x.nodes.filter((n) => n.gate_role !== null).map((n) => n.id);
  if (protectedGates.length > COMPILER_LIMITS.maxProtectedGates) fail2("unbounded-expansion", `more than ${COMPILER_LIMITS.maxProtectedGates} protected gates`);
  const missingClass = (CLASS_REQUIRED_GATE_ROLES2[cls] ?? []).filter((r) => !roleOwner.has(r));
  if (missingClass.length) fail2("class-gate-missing", `${cls} compositions require gate roles ${missingClass.join(", ")}`);
  if (x.nodes.some((n) => n.effect === "release")) {
    const missing = [...RELEASE_REQUIRED_GATE_ROLES2, ...RELEASE_CLASS_GATE_ROLES2[cls] ?? []].filter((r) => !roleOwner.has(r));
    if (missing.length) fail2("class-gate-missing", `release work requires gate roles ${missing.join(", ")}`);
  }
  const byId = new Map(x.nodes.map((n) => [n.id, n]));
  const out = /* @__PURE__ */ new Map();
  for (const e of x.edges) out.set(e.from, [...out.get(e.from) ?? [], e.to]);
  const gates = new Set(protectedGates);
  const pending = [[x.entry, /* @__PURE__ */ new Set()]];
  const seen = /* @__PURE__ */ new Set();
  while (pending.length) {
    const [id3, before] = pending.pop();
    const passed = new Set(before);
    if (gates.has(id3)) passed.add(id3);
    const stateKey = `${id3}|${[...passed].sort().join(",")}`;
    if (seen.has(stateKey)) continue;
    seen.add(stateKey);
    if (seen.size > COMPILER_LIMITS.maxPathStates) fail2("unbounded-expansion", "gate path proof exceeded its state budget");
    if (byId.get(id3).effect === "release") {
      const skipped = protectedGates.filter((g) => !passed.has(g));
      if (skipped.length) fail2("release-bypasses-gate", `release node ${id3} is reachable without passing ${skipped.join(", ")}`);
    }
    for (const to of out.get(id3) ?? []) pending.push([to, passed]);
  }
  return protectedGates;
}
function compileWorkflow(registry, rawRequest) {
  try {
    const entries = registryEntries(registry);
    const request = detach(rawRequest, "invalid-request", "request");
    if (!isPlain(request)) fail2("invalid-request", "request is not a mapping");
    if (!WORKFLOW_CLASSES2.includes(request.class)) fail2("unknown-class", `'${show2(request.class)}' is not one of the five classes`);
    const wf = request.workflow;
    if (!isPlain(wf) || typeof wf.source_id !== "string" || !ID2.test(wf.source_id) || typeof wf.id !== "string" || !ID2.test(wf.id)) {
      fail2("invalid-request", "workflow must be {source_id, id} ids");
    }
    const root = request.root;
    if (!isPlain(root) || exactKeys(root, ["id", "version"]) !== null || typeof root.id !== "string" || typeof root.version !== "string") {
      fail2("invalid-component", "root must be a typed reference {id, version}");
    }
    const roles = normalisePolicy(request.policy);
    const closure = resolveClosure(entries, root);
    checkEffects(closure);
    const rootKey = refKey(root);
    const x = expand(closure, rootKey, roles);
    for (const n of x.nodes) if (n.id === END_NODE_ID) fail2("reserved-id", `node '${END_NODE_ID}' is reserved for the class graph`);
    for (const e of x.edges) if (e.to === END_NODE_ID) fail2("reserved-id", `edge ${e.from} targets '${END_NODE_ID}', which only the class graph may`);
    if (x.entry === END_NODE_ID) fail2("reserved-id", `entry '${END_NODE_ID}' is reserved for the class graph`);
    const protectedGates = checkGates(request.class, x);
    const components = closure.order.map((k) => {
      const e = closure.entries.get(k);
      return { id: e.doc.id, version: e.doc.version, sha256: e.sha256 };
    });
    const definition_hash = sha256Of({ class: request.class, root: { id: root.id, version: root.version }, components });
    const policy_hash = sha256Of({ roles: Object.fromEntries(roles) });
    const expanded_hash = sha256Of({ nodes: x.nodes, edges: x.edges, entry: x.entry, protected_gates: protectedGates });
    const projection = {
      schema_version: WORKFLOW_PROJECTION_V2_SCHEMA_VERSION,
      workflow: { source_id: wf.source_id, kind: "workflow", id: wf.id, revision: definition_hash },
      class: request.class,
      definition_hash,
      compiler_hash: COMPILER_HASH,
      policy_hash,
      expanded_hash,
      components,
      nodes: x.nodes,
      edges: x.edges,
      entry: x.entry,
      protected_gates: protectedGates,
      obligations: [],
      invocations: []
    };
    const verified = verifyProtectedPaths(projection);
    if (!verified.ok) return { ok: false, violations: verified.violations };
    const manifest = {
      schema_version: WORKFLOW_COMPILE_MANIFEST_SCHEMA_VERSION,
      compiler: { id: WORKFLOW_COMPILER_ID, version: WORKFLOW_COMPILER_VERSION, hash: COMPILER_HASH },
      class: request.class,
      workflow: { source_id: wf.source_id, id: wf.id },
      root: { id: root.id, version: root.version },
      definition_hash,
      policy_hash,
      expanded_hash,
      components: components.map((c) => ({ ...c })),
      namespace_map: x.namespace,
      loops: x.loops
    };
    return { ok: true, projection, manifest };
  } catch (err) {
    if (err instanceof Abort) return { ok: false, violations: [err.violation] };
    throw err;
  }
}
var CLASS_GATE_ROLES = Object.freeze({ d5: "d5", "product.qa": "qa", "ops.first-run": "ops", d8: "d8" });
function isComponentRef(v) {
  return isPlain(v) && exactKeys(v, ["id", "version"]) === null && typeof v.id === "string" && ID2.test(v.id) && typeof v.version === "string" && VERSION.test(v.version);
}
function nodeComponentRef(node) {
  const c = node?.component;
  return isComponentRef(c) ? { id: c.id, version: c.version } : null;
}
function compileAttachedComponent(registry, rawRequest) {
  try {
    const entries = registryEntries(registry);
    if (!isPlain(rawRequest)) fail2("invalid-request", "request is not a mapping");
    const graph = detach(rawRequest.graph, "invalid-attachment", "graph");
    const request = detach({ ...rawRequest, graph: null }, "invalid-request", "request");
    if (!WORKFLOW_CLASSES2.includes(request.class)) fail2("unknown-class", `'${show2(request.class)}' is not one of the five classes`);
    const wf = request.workflow;
    if (!isPlain(wf) || typeof wf.source_id !== "string" || !ID2.test(wf.source_id) || typeof wf.id !== "string" || !ID2.test(wf.id)) fail2("invalid-request", "workflow must be {source_id, id} ids");
    if (!isPlain(graph) || graph.class !== request.class || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) fail2("invalid-attachment", `graph is not the ${show2(request.class)} class graph`);
    const nodeId = request.node_id;
    if (typeof nodeId !== "string" || nodeId === END_NODE_ID) fail2("reserved-id", `a component cannot be attached to '${END_NODE_ID}'`);
    const node = graph.nodes.find((n) => n && n.id === nodeId);
    if (!node) fail2("invalid-attachment", `node '${show2(nodeId)}' is not in the ${request.class} class graph`);
    if (PROTECTED_NODE_IDS.includes(nodeId)) fail2("attached-gate-declared", `node '${nodeId}' is a protected gate; a component cannot replace it`);
    const root = nodeComponentRef(node);
    if (!root) fail2("invalid-attachment", `node '${nodeId}' names no component {id, version}`);
    const roles = normalisePolicy(request.policy);
    const closure = resolveClosure(entries, root);
    checkEffects(closure);
    const rootKey = refKey(root);
    const rootDoc = closure.entries.get(rootKey).doc;
    const x = expand(closure, rootKey, roles);
    for (const n of x.nodes) if (n.id === END_NODE_ID) fail2("reserved-id", `node '${END_NODE_ID}' is reserved for the class graph`);
    for (const n of x.nodes) {
      if (n.gate_role !== null || n.effect === "gate") fail2("attached-gate-declared", `step ${n.id} of ${rootKey} declares a protected gate; a node-attached component uses the class graph's gates`);
    }
    const exit = componentExitOutcome(rootDoc);
    const exitEdges = graph.edges.filter((e) => e && e.from === nodeId && e.on === exit);
    if (!exitEdges.length) {
      const outs = [...new Set(graph.edges.filter((e) => e && e.from === nodeId).map((e) => e.on))].sort();
      fail2("exit-outcome-unknown", `${rootKey} exits on '${exit}', which is not an outcome of node ${nodeId}'s edges (${outs.join(", ") || "none"})`);
    }
    for (const e of exitEdges) {
      const to = typeof e.to === "string" ? e.to : e.to?.entry;
      if (to === END_NODE_ID) fail2("reserved-id", `${rootKey} exits on '${exit}', whose edge from ${nodeId} targets '${END_NODE_ID}'; only the class graph completes a run`);
    }
    const graphHash = workflowGraphHash(graph);
    const components = closure.order.map((k) => {
      const e = closure.entries.get(k);
      return { id: e.doc.id, version: e.doc.version, sha256: e.sha256 };
    });
    const definition_hash = sha256Of({ class: request.class, root: { id: root.id, version: root.version }, components });
    const policy_hash = sha256Of({ roles: Object.fromEntries(roles) });
    const expanded_hash = sha256Of({ nodes: x.nodes, edges: x.edges, entry: x.entry, protected_gates: [] });
    const execution = {
      schema_version: WORKFLOW_PROJECTION_V2_SCHEMA_VERSION,
      workflow: { source_id: wf.source_id, kind: "workflow", id: wf.id, revision: definition_hash },
      class: request.class,
      definition_hash,
      compiler_hash: COMPILER_HASH,
      policy_hash,
      expanded_hash,
      components,
      nodes: x.nodes,
      edges: x.edges,
      entry: x.entry,
      protected_gates: [],
      obligations: [],
      invocations: []
    };
    const pre = (id3) => `${nodeId}:${id3}`;
    const vNodes = [];
    for (const n of graph.nodes) {
      if (!n || typeof n.id !== "string" || n.id === END_NODE_ID || n.id === nodeId) continue;
      const gateRole = n.required === true ? CLASS_GATE_ROLES[n.id] ?? null : null;
      const effect = gateRole !== null ? "gate" : request.class === "product" && isReleaseShaped(n) ? "release" : "write";
      vNodes.push({ id: n.id, component_id: "class-graph", component_hash: graphHash, effect, gate_role: gateRole, within_gate: null, role: "class-node", capabilities: [], inputs: [], outputs: [], required: gateRole !== null || n.required === true });
    }
    for (const n of x.nodes) vNodes.push({ ...n, id: pre(n.id), inputs: n.inputs.map((p) => ({ ...p })), outputs: n.outputs.map((p) => ({ ...p })), capabilities: [...n.capabilities] });
    const vEdges = [];
    for (const e of graph.edges) {
      if (!e || typeof e.to !== "string" || e.to === END_NODE_ID || e.from === END_NODE_ID) continue;
      const from = e.from === nodeId ? pre(x.exitNode) : e.from;
      const to = e.to === nodeId ? pre(x.entry) : e.to;
      vEdges.push({ from, to, on: e.on });
    }
    for (const e of x.edges) vEdges.push({ from: pre(e.from), to: pre(e.to), on: e.on });
    const vEntry = graph.entry === nodeId ? pre(x.entry) : String(graph.entry);
    const vGates = vNodes.filter((n) => n.gate_role !== null).map((n) => n.id);
    const vDefinition = sha256Of({ definition_hash, attachment: { class: request.class, node_id: nodeId, graph_hash: graphHash } });
    const verification = {
      ...execution,
      workflow: { ...execution.workflow, revision: vDefinition },
      definition_hash: vDefinition,
      expanded_hash: sha256Of({ nodes: vNodes, edges: vEdges, entry: vEntry, protected_gates: vGates }),
      nodes: vNodes,
      edges: vEdges,
      entry: vEntry,
      protected_gates: vGates
    };
    const verified = verifyProtectedPaths(verification);
    if (!verified.ok) return { ok: false, violations: verified.violations };
    const manifest = {
      schema_version: WORKFLOW_COMPILE_MANIFEST_SCHEMA_VERSION,
      compiler: { id: WORKFLOW_COMPILER_ID, version: WORKFLOW_COMPILER_VERSION, hash: COMPILER_HASH },
      class: request.class,
      workflow: { source_id: wf.source_id, id: wf.id },
      root: { id: root.id, version: root.version },
      definition_hash,
      policy_hash,
      expanded_hash,
      components: components.map((c) => ({ ...c })),
      namespace_map: x.namespace,
      loops: x.loops
    };
    const attachment = { class: request.class, node_id: nodeId, graph_hash: graphHash, component: { id: root.id, version: root.version }, exit };
    return { ok: true, execution, verification, manifest, attachment };
  } catch (err) {
    if (err instanceof Abort) return { ok: false, violations: [err.violation] };
    throw err;
  }
}

// src/domains/lifecycle/workflows/components/phase-composition.ts
var crypto10 = __toESM(require("node:crypto"));
var fs28 = __toESM(require("node:fs"));
var path41 = __toESM(require("node:path"));
init_kernel();
init_security();
var CLASS_QUALITY_GATE = "product.qa";
var PHASE_COMPOSITION_SCHEMA_VERSION = "guild.phase_composition.v1";
var QA_POLICY_SCHEMA_VERSION = "guild.qa_policy.v1";
var PHASE_BINDING_PREFIX = "guild.phase_binding.v1:";
var QA_POLICY_KINDS = Object.freeze(["security", "adversarial_security", "ui", "ux", "quality", "project_specific"]);
var RESERVED_CAPABILITY_TOKENS = /* @__PURE__ */ new Set([
  "d5",
  "qa",
  "ops",
  "d8",
  "gate",
  "release",
  "approve",
  "approval",
  "approved",
  "approver",
  "privileged",
  "bypass",
  "override"
]);
var PHASE = /^[a-z][a-z0-9-]{0,31}$/;
var SHA_HEX = /^[0-9a-f]{64}$/;
var MAX_INPUT_FILE_BYTES = 1024 * 1024;
var DETACH_LIMITS = { depth: 32, values: 1e5 };
var Abort2 = class extends Error {
  constructor(violation) {
    super(violation.detail);
    this.violation = violation;
  }
  violation;
};
function fail3(rule, detail) {
  throw new Abort2({ rule, detail });
}
function canonicalJson5(value) {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("non-finite number in canonical JSON");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson5).join(",")}]`;
  const obj = value;
  const keys = Object.keys(obj).filter((k) => obj[k] !== void 0).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson5(obj[k])}`).join(",")}}`;
}
function sha256Of2(value) {
  return `sha256:${crypto10.createHash("sha256").update(canonicalJson5(value), "utf8").digest("hex")}`;
}
function detach2(value, label, rule) {
  let count = 0;
  const stack = /* @__PURE__ */ new Set();
  const walk = (v, at, depth) => {
    if (++count > DETACH_LIMITS.values) fail3(rule, `${label} exceeds ${DETACH_LIMITS.values} values`);
    if (depth > DETACH_LIMITS.depth) fail3(rule, `${label} nests deeper than ${DETACH_LIMITS.depth}`);
    if (v === null || typeof v === "string" || typeof v === "boolean") return v;
    if (typeof v === "number") {
      if (!Number.isFinite(v)) fail3(rule, `${at} is not a finite number`);
      return v;
    }
    if (typeof v !== "object") fail3(rule, `${at} is a ${typeof v}, not data`);
    if (stack.has(v)) fail3(rule, `${at} is cyclic`);
    const proto = Object.getPrototypeOf(v);
    const isArr = Array.isArray(v);
    if (isArr ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) fail3(rule, `${at} is not a plain value`);
    stack.add(v);
    const keys = Reflect.ownKeys(v);
    const out = isArr ? [] : {};
    for (const k of keys) {
      if (typeof k === "symbol") fail3(rule, `${at} has a symbol key`);
      if (isArr && k === "length") continue;
      const d = Object.getOwnPropertyDescriptor(v, k);
      if (!("value" in d)) fail3(rule, `${at}.${k} is an accessor`);
      if (isArr && !/^(0|[1-9][0-9]*)$/.test(k)) fail3(rule, `${at} has a non-index key '${k}'`);
      if (!isArr && isProtoPoisonKey(k)) fail3(rule, `${at} has a forbidden key '${k}'`);
      const child = walk(d.value, `${at}.${k}`, depth + 1);
      if (isArr) out[Number(k)] = child;
      else out[k] = child;
    }
    stack.delete(v);
    if (isArr && out.length !== v.length) fail3(rule, `${at} is a sparse array`);
    return out;
  };
  return walk(value, label, 0);
}
function isPlain2(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function exactKeys2(v, keys) {
  const extra = Object.keys(v).filter((k) => !keys.includes(k));
  if (extra.length) return `unknown key(s) ${extra.sort().join(", ")}`;
  const missing = keys.filter((k) => !(k in v));
  return missing.length ? `missing key(s) ${missing.join(", ")}` : null;
}
var sortStr = (xs) => [...xs].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
function show3(v) {
  if (typeof v === "string") return JSON.stringify(v.slice(0, 64));
  if (v === null || typeof v === "number" || typeof v === "boolean") return String(v);
  return Array.isArray(v) ? "a list" : `a ${typeof v}`;
}
function checkPlan(raw) {
  if (!isPlain2(raw) || exactKeys2(raw, ["path", "sha256"]) !== null) fail3("invalid-request", "plan must be exactly {path, sha256}");
  const p = raw.path;
  if (typeof p !== "string" || p.length === 0 || p.length > 4096 || p.includes("\0")) fail3("invalid-request", "plan.path must be a non-empty path");
  if (typeof raw.sha256 !== "string" || !SHA_HEX.test(raw.sha256)) fail3("invalid-request", "plan.sha256 must be 64 lowercase hex characters");
  return { path: p, sha256: raw.sha256 };
}
function checkQaPolicy(raw) {
  if (!isPlain2(raw) || exactKeys2(raw, ["schema_version", "required"]) !== null) {
    fail3("invalid-qa-policy", `QA policy must be exactly {schema_version, required}; it names assurance kinds and cannot declare gates or nodes`);
  }
  if (raw.schema_version !== QA_POLICY_SCHEMA_VERSION) fail3("invalid-qa-policy", `QA policy schema_version must be ${QA_POLICY_SCHEMA_VERSION}`);
  const req = raw.required;
  if (!Array.isArray(req) || req.length > QA_POLICY_KINDS.length) fail3("invalid-qa-policy", "QA policy required must be a list of assurance kinds");
  const seen = /* @__PURE__ */ new Set();
  for (const k of req) {
    if (typeof k !== "string" || !QA_POLICY_KINDS.includes(k)) {
      fail3("invalid-qa-policy", `${show3(k)} is not an assurance kind (${QA_POLICY_KINDS.join(", ")})`);
    }
    if (seen.has(k)) fail3("invalid-qa-policy", `assurance kind '${k}' is listed twice`);
    seen.add(k);
  }
  return { schema_version: QA_POLICY_SCHEMA_VERSION, required: sortStr(seen) };
}
function checkProposal(raw, phase) {
  let verdict;
  try {
    verdict = teamApprovalPort().validateProposal(raw);
  } catch (err) {
    fail3("invalid-team", `team proposal could not be validated: ${err.message.split("\n")[0].slice(0, 200)}`);
  }
  if (!verdict.valid) fail3("invalid-team", `team proposal is not a valid guild.team_proposal.v2: ${verdict.reasons.slice(0, 5).join("; ")}`);
  const p = raw;
  if (p.phase !== phase) fail3("team-phase-mismatch", `team was proposed for phase ${show3(p.phase)}, not '${phase}'`);
  for (const part of p.participants) {
    for (const cap of part.capability_scope ?? []) {
      const tokens2 = cap.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      const claimed = tokens2.find((t) => RESERVED_CAPABILITY_TOKENS.has(t));
      if (claimed) {
        fail3("role-claims-authority", `participant ${part.participant_id} (role ${part.role_ref}) lists capability '${cap}'; '${claimed}' is gate, release or approval authority, which no role grant carries`);
      }
    }
  }
  return p;
}
function composeInner(registry, rawInput, bindingOnly) {
  if (!isPlain2(rawInput)) fail3("invalid-request", "input is not a mapping");
  const proposal = detach2(rawInput.proposal, "proposal", "invalid-team");
  const qaRaw = detach2(rawInput.qa_policy, "qa_policy", "invalid-qa-policy");
  const attachRaw = rawInput.attachment;
  const rest = detach2({ ...rawInput, proposal: null, qa_policy: null, attachment: null }, "input", "invalid-request");
  if (attachRaw === void 0) delete rest.attachment;
  const keyErr = exactKeys2(rest, attachRaw === void 0 ? ["phase", "class", "workflow", "root", "proposal", "plan", "qa_policy"] : ["phase", "class", "workflow", "root", "proposal", "plan", "qa_policy", "attachment"]);
  if (keyErr) fail3("invalid-request", `input: ${keyErr}`);
  const phase = rest.phase;
  if (typeof phase !== "string" || !PHASE.test(phase)) fail3("invalid-request", "phase must be a lowercase phase id");
  const plan2 = checkPlan(rest.plan);
  const qaPolicy = checkQaPolicy(qaRaw);
  const team = checkProposal(proposal, phase);
  const roleCaps = /* @__PURE__ */ new Map();
  const roleMembers = /* @__PURE__ */ new Map();
  const scopeOf = /* @__PURE__ */ new Map();
  for (const part of team.participants) {
    const caps = roleCaps.get(part.role_ref) ?? /* @__PURE__ */ new Set();
    for (const c of part.capability_scope ?? []) caps.add(c);
    roleCaps.set(part.role_ref, caps);
    scopeOf.set(part.participant_id, new Set(part.capability_scope ?? []));
    roleMembers.set(part.role_ref, [...roleMembers.get(part.role_ref) ?? [], part.participant_id]);
  }
  const roles = {};
  for (const r of sortStr(roleCaps.keys())) Object.defineProperty(roles, r, { value: sortStr(roleCaps.get(r)), enumerable: true, writable: true, configurable: true });
  let projection;
  let manifest;
  let attachment;
  let verification;
  if (attachRaw !== void 0) {
    if (!isPlain2(attachRaw) || exactKeys2(attachRaw, ["graph", "node_id"]) !== null) fail3("invalid-request", "attachment must be exactly {graph, node_id}");
    const att = compileAttachedComponent(registry, {
      class: rest.class,
      workflow: rest.workflow,
      graph: attachRaw.graph,
      node_id: attachRaw.node_id,
      policy: { roles }
    });
    if (!att.ok) return { ok: false, violations: att.violations };
    const root = rest.root;
    if (!isPlain2(root) || root.id !== att.attachment.component.id || root.version !== att.attachment.component.version) {
      fail3("invalid-request", `root ${show3(isPlain2(root) ? `${String(root.id)}@${String(root.version)}` : root)} is not the component node ${att.attachment.node_id} names (${att.attachment.component.id}@${att.attachment.component.version})`);
    }
    projection = att.execution;
    manifest = att.manifest;
    attachment = att.attachment;
    verification = att.verification;
  } else {
    const compiled = compileWorkflow(registry, {
      class: rest.class,
      workflow: rest.workflow,
      root: rest.root,
      policy: { roles }
    });
    if (!compiled.ok) return { ok: false, violations: compiled.violations };
    projection = compiled.projection;
    manifest = compiled.manifest;
  }
  const pinOf = new Map(projection.components.map((c) => [`${c.id}\0${c.sha256}`, `${c.id}@${c.version}`]));
  const members = (role) => sortStr(roleMembers.get(role) ?? []);
  const eligible = /* @__PURE__ */ new Map();
  for (const n of projection.nodes) {
    const ids = members(n.role).filter((id3) => n.capabilities.every((c) => scopeOf.get(id3).has(c)));
    if (!ids.length) fail3("incompatible-role", `node ${n.id} needs [${n.capabilities.join(", ")}] from role '${n.role}', which no single participant's capability scope covers`);
    eligible.set(n.id, ids);
  }
  const roleObligations = [];
  const boundRoles = /* @__PURE__ */ new Set();
  for (const role of sortStr(roleCaps.keys())) {
    const nodes = projection.nodes.filter((n) => n.role === role);
    if (!nodes.length) continue;
    boundRoles.add(role);
    roleObligations.push({
      role,
      participants: members(role),
      granted: roles[role],
      nodes: nodes.map((n) => ({
        node_id: n.id,
        component: pinOf.get(`${n.component_id}\0${n.component_hash}`),
        component_hash: n.component_hash,
        effect: n.effect,
        gate_role: n.gate_role,
        within_gate: n.within_gate,
        capabilities: sortStr(n.capabilities),
        required: n.required,
        eligible: eligible.get(n.id)
      })).sort((a, b) => a.node_id < b.node_id ? -1 : a.node_id > b.node_id ? 1 : 0)
    });
  }
  const unbound = sortStr(team.participants.filter((p) => !boundRoles.has(p.role_ref)).map((p) => p.participant_id));
  const qaNodes = projection.nodes.filter((n) => n.within_gate === "qa" && n.effect === "review" && n.required);
  const classHasQualityGate = attachment !== void 0 && verification.nodes.some((n) => n.id === CLASS_QUALITY_GATE && n.gate_role === "qa");
  const qaObligations = qaPolicy.required.map((kind) => {
    if (attachment !== void 0) {
      const inComponent = sortStr(projection.nodes.filter((n) => n.effect === "review" && n.capabilities.includes(`assurance:${kind}`)).map((n) => n.id));
      if (classHasQualityGate) return { kind, node_ids: inComponent, status: inComponent.length ? "component" : "class-gate", gate: CLASS_QUALITY_GATE };
      return { kind, node_ids: inComponent, status: inComponent.length ? "component" : "not_applicable" };
    }
    const ids = sortStr(qaNodes.filter((n) => n.capabilities.includes(`assurance:${kind}`)).map((n) => n.id));
    if (!ids.length) fail3("qa-obligation-unserved", `QA policy requires '${kind}' assurance, but no required review node inside the QA gate carries capability assurance:${kind}`);
    return { kind, node_ids: ids };
  });
  const AUTHOR_EFFECTS = /* @__PURE__ */ new Set(["write", "privileged_operation", "release"]);
  const authors = sortStr(new Set(projection.nodes.filter((n) => AUTHOR_EFFECTS.has(n.effect)).flatMap((n) => eligible.get(n.id))));
  const independence = projection.nodes.filter((n) => n.effect === "review" || n.effect === "gate").map((n) => {
    const reviewers = eligible.get(n.id);
    return { node_id: n.id, effect: n.effect, role: n.role, reviewers, authors, independent: reviewers.length > 0 && reviewers.every((r) => !authors.includes(r)) };
  }).sort((a, b) => a.node_id < b.node_id ? -1 : a.node_id > b.node_id ? 1 : 0);
  const dependent = independence.filter((r) => !r.independent);
  if (dependent.length) {
    fail3("review-not-independent", `review/gate node(s) ${dependent.map((r) => `${r.node_id} (role ${r.role})`).join(", ")} are served only by participants who also author the work`);
  }
  const qaPolicyHash = sha256Of2(qaPolicy);
  const binding = PHASE_BINDING_PREFIX + sha256Of2({
    phase,
    class: projection.class,
    workflow: { source_id: projection.workflow.source_id, id: projection.workflow.id },
    definition_hash: projection.definition_hash,
    compiler_hash: projection.compiler_hash,
    expanded_hash: projection.expanded_hash,
    qa_policy_hash: qaPolicyHash,
    plan: plan2,
    ...attachment !== void 0 ? { attachment } : {}
  }).slice("sha256:".length);
  if (bindingOnly) return { ok: "binding", binding, plan: plan2 };
  const planRef = team.plan_ref;
  if (!planRef || planRef.path !== plan2.path || planRef.sha256 !== plan2.sha256) {
    fail3("team-not-bound", "team proposal plan_ref does not name this plan; recompose the proposal with the current plan and renew approval");
  }
  if (team.provenance !== binding) {
    fail3("team-not-bound", "team proposal provenance does not carry this phase binding (workflow, QA policy, plan); recompose the proposal and renew approval");
  }
  const proposalHash = selfReferentialHash(team, "proposal_hash");
  const participants = sortStr(team.participants.map((p) => p.participant_id));
  const body = {
    schema_version: PHASE_COMPOSITION_SCHEMA_VERSION,
    phase,
    class: projection.class,
    workflow: {
      source_id: projection.workflow.source_id,
      id: projection.workflow.id,
      root: `${manifest.root.id}@${manifest.root.version}`,
      definition_hash: projection.definition_hash,
      compiler_hash: projection.compiler_hash,
      policy_hash: projection.policy_hash,
      expanded_hash: projection.expanded_hash,
      components: [...projection.components].map((c) => ({ ...c })).sort((a, b) => canonicalJson5(a) < canonicalJson5(b) ? -1 : 1),
      entry: projection.entry,
      protected_gates: [...projection.protected_gates],
      loops: manifest.loops.map((l) => ({ id: l.id, max_rounds: l.max_rounds })).sort((a, b) => a.id < b.id ? -1 : 1)
    },
    team: { run_id: team.run_id, proposal_version: team.proposal_version, proposal_hash: proposalHash, participants },
    plan: plan2,
    binding,
    qa_policy_hash: qaPolicyHash,
    qa_obligations: qaObligations,
    role_obligations: roleObligations,
    unbound_participants: unbound,
    review_independence: independence,
    approval: { required: true, via: "guild.team_decision.v1", proposal_hash: proposalHash, participants },
    ...attachment !== void 0 ? { attachment } : {}
  };
  const composition = { ...body, composition_hash: sha256Of2(body) };
  return { ok: true, composition, projection, manifest, ...verification !== void 0 ? { verification } : {} };
}
function phaseBinding(registry, input) {
  try {
    const r = composeInner(registry, input, true);
    if (r.ok === "binding") return { ok: true, plan_ref: r.plan, provenance: r.binding };
    if (r.ok) throw new Error("phaseBinding: unreachable");
    return r;
  } catch (err) {
    if (err instanceof Abort2) return { ok: false, violations: [err.violation] };
    throw err;
  }
}
function readContained(root, rel3, label) {
  if (typeof rel3 !== "string" || rel3.length === 0 || rel3.includes("\0")) fail3("invalid-input", `${label} path must be a non-empty string`);
  const c = checkContained(root, rel3, { requireRegularFileLeaf: true });
  if (isRefused(c)) fail3("path-not-contained", `${label} ${rel3} is not a regular file inside ${root} [${c.code}]`);
  let st;
  try {
    st = fs28.lstatSync(c.realPath);
  } catch {
    fail3("invalid-input", `${label} ${rel3} does not exist`);
  }
  if (!st.isFile()) fail3("path-not-contained", `${label} ${rel3} is not a regular file`);
  if (st.size > MAX_INPUT_FILE_BYTES) fail3("invalid-input", `${label} ${rel3} exceeds ${MAX_INPUT_FILE_BYTES} bytes`);
  return { bytes: fs28.readFileSync(c.realPath), rel: path41.relative(c.realRoot, c.realPath).split(path41.sep).join("/") };
}
function parseYaml2(bytes, label) {
  try {
    return loadYamlApi().load(bytes.toString("utf8"));
  } catch (err) {
    fail3("invalid-input", `${label} is not valid YAML: ${err.message.split("\n")[0]}`);
  }
}
function loadPhaseCompositionInputs(paths2) {
  try {
    const team = readContained(paths2.root, paths2.proposal, "team proposal");
    const plan2 = readContained(paths2.root, paths2.plan, "plan");
    const qa = readContained(paths2.root, paths2.qa_policy, "QA policy");
    return {
      ok: true,
      proposal: parseYaml2(team.bytes, "team proposal"),
      plan: { path: plan2.rel, sha256: crypto10.createHash("sha256").update(plan2.bytes).digest("hex") },
      qa_policy: parseYaml2(qa.bytes, "QA policy")
    };
  } catch (err) {
    if (err instanceof Abort2) return { ok: false, violations: [err.violation] };
    throw err;
  }
}

// src/domains/lifecycle/index.ts
init_state();

// src/domains/lifecycle/loops/learning-checkpoint-5.ts
var CHECKPOINT_VERDICTS = Object.freeze([
  "decision",
  "playbook_span",
  "skill_def",
  "reflect",
  "none"
]);
var VERDICT_ROUTE = Object.freeze({
  decision: "harvest",
  playbook_span: "curator",
  skill_def: "curator",
  reflect: "human-queue",
  none: "no-op"
});

// src/domains/lifecycle/workflows/graphs/workflow-graph-load.ts
var path42 = __toESM(require("node:path"));
init_kernel();
init_state();
var PLUGIN_GRAPH_DIRS = Object.freeze([
  path42.join("src", "surfaces", "graphs"),
  "graphs"
]);

// src/domains/lifecycle/workflows/components/workflow-dispatch.ts
var fs30 = __toESM(require("node:fs"));
var path44 = __toESM(require("node:path"));
init_state();

// src/domains/lifecycle/workflows/components/workflow-invocation-state.ts
var crypto11 = __toESM(require("node:crypto"));
var fs29 = __toESM(require("node:fs"));
var path43 = __toESM(require("node:path"));
init_kernel();
init_state();
var WORKFLOW_INVOCATION_STATE_SCHEMA = "guild.workflow_invocation_state.v1";
var WORKFLOW_INVOCATION_HEAD_SCHEMA = "guild.workflow_invocation_head.v1";
var INVOCATION_STATE_FILE = "workflow-invocations.json";
var INVOCATION_HEAD_FILE = "workflow-invocations.head.json";
var INVOCATION_LOCK_FILE = "workflow-invocations.lock";
var INVOCATION_COMPONENTS_DIR = "components";
function positionDirName(pos) {
  return `${pos.node_id.replace(/:/g, "_")}@${pos.activation}`;
}
var LIMITS2 = Object.freeze({ inputNodes: 4096, fileNodes: 4 << 20, fileBytes: 4 << 20, headBytes: 4096, lockBytes: 4096, invocations: 1e3, questions: 64, evidence: 64, artifacts: 64, reason: 500, depth: 16 });
var ID3 = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
var HASH = /^sha256:[a-f0-9]{64}$/;
var Refusal = class extends Error {
  constructor(rule, detail) {
    super(`${rule}: ${detail}`);
    this.rule = rule;
    this.detail = detail;
  }
  rule;
  detail;
};
function refuse2(rule, detail) {
  throw new Refusal(rule, detail);
}
function guard(fn) {
  try {
    return { ok: true, value: fn() };
  } catch (err) {
    if (err instanceof Refusal) return { ok: false, rule: err.rule, detail: err.detail };
    throw err;
  }
}
function isPlain3(v) {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
}
function detach3(v, rule, where, depth = 0, budget = { left: LIMITS2.inputNodes }) {
  if (depth > LIMITS2.depth) refuse2(rule, `${where} nests too deeply`);
  if (--budget.left < 0) refuse2(rule, `${where}: input exceeds ${LIMITS2.inputNodes} values`);
  if (v === null || typeof v === "string" || typeof v === "boolean") return v;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) refuse2(rule, `${where} holds a non-finite number`);
    return v;
  }
  if (Array.isArray(v)) {
    if (Object.getPrototypeOf(v) !== Array.prototype) refuse2(rule, `${where} is not a plain array`);
    if (v.length > budget.left) refuse2(rule, `${where}: input exceeds ${LIMITS2.inputNodes} values`);
    const out2 = [];
    for (let i = 0; i < v.length; i++) {
      const d = Object.getOwnPropertyDescriptor(v, i);
      if (!d || !("value" in d)) refuse2(rule, `${where}[${i}] is an accessor or hole`);
      out2.push(detach3(d.value, rule, `${where}[${i}]`, depth + 1, budget));
    }
    return out2;
  }
  if (!isPlain3(v)) refuse2(rule, `${where} is not a plain object`);
  if (Object.getOwnPropertySymbols(v).length) refuse2(rule, `${where} carries symbol keys`);
  const out = {};
  for (const k of Object.keys(v)) {
    const d = Object.getOwnPropertyDescriptor(v, k);
    if (!("value" in d)) refuse2(rule, `${where}.${k} is an accessor`);
    if (d.value === void 0) continue;
    out[k] = detach3(d.value, rule, `${where}.${k}`, depth + 1, budget);
  }
  return out;
}
function exactKeys3(o, keys, rule, where) {
  const have = Object.keys(o).sort();
  const want = [...keys].sort();
  if (have.length !== want.length || have.some((k, i) => k !== want[i])) refuse2(rule, `${where} keys [${have.join(",")}] != [${want.join(",")}]`);
}
function canonicalJson6(value) {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("non-finite number in canonical JSON");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson6).join(",")}]`;
  if (isPlain3(value)) {
    const keys = Object.keys(value).filter((k) => value[k] !== void 0).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson6(value[k])}`).join(",")}}`;
  }
  throw new Error(`value of type ${typeof value} is not canonical JSON`);
}
function sha256Of3(value) {
  return `sha256:${crypto11.createHash("sha256").update(canonicalJson6(value), "utf8").digest("hex")}`;
}
function invocationStateHash(state) {
  const { state_hash: _ignored, ...rest } = state;
  return sha256Of3(rest);
}
var isId = (v) => typeof v === "string" && ID3.test(v);
var isHash = (v) => typeof v === "string" && HASH.test(v);
var isInt = (v, min) => typeof v === "number" && Number.isInteger(v) && v >= min;
function idList2(v, max, rule, where) {
  if (!Array.isArray(v) || v.length > max || !v.every(isId)) refuse2(rule, `${where} must be at most ${max} ids`);
  const sorted = [...new Set(v)].sort();
  if (sorted.length !== v.length) refuse2(rule, `${where} repeats an id`);
  return sorted;
}
function evidenceList(v, rule, where) {
  if (!Array.isArray(v) || v.length > LIMITS2.evidence) refuse2(rule, `${where} must be at most ${LIMITS2.evidence} evidence refs`);
  const out = v.map((e, i) => {
    if (!isPlain3(e)) refuse2(rule, `${where}[${i}] is not {name, sha256}`);
    exactKeys3(e, ["name", "sha256"], rule, `${where}[${i}]`);
    if (!isId(e.name) || !isHash(e.sha256)) refuse2(rule, `${where}[${i}] needs an id name and a sha256:<hex> digest`);
    return { name: e.name, sha256: e.sha256 };
  });
  const sorted = [...out].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.sha256 < b.sha256 ? -1 : a.sha256 > b.sha256 ? 1 : 0);
  if (new Set(sorted.map((e) => e.name)).size !== sorted.length) refuse2(rule, `${where} repeats an evidence name`);
  return sorted;
}
function satisfied(c, r) {
  switch (c.kind) {
    case "outcome":
      return r.outcome === c.equals;
    case "no_unresolved_questions":
      return r.unresolved_questions.length === 0;
    case "obligations_accepted":
      return r.obligations_accepted;
    case "artifact_present":
      return r.artifacts.includes(c.name);
    case "all_of":
      return c.conditions.every((x) => satisfied(x, r));
    case "any_of":
      return c.conditions.some((x) => satisfied(x, r));
    default:
      return false;
  }
}
function derive(inv, loop) {
  if (inv.cancel_reason !== null) return { state: "cancelled", escalation: null };
  const last = inv.rounds[inv.rounds.length - 1];
  if (!last || last.status === "started") return { state: "active", escalation: null };
  if (last.unresolved_questions.length === 0 && satisfied(loop.until, last)) return { state: "accepted", escalation: null };
  if (inv.rounds.length >= inv.max_rounds) {
    return { state: "blocked", escalation: { kind: "budget-exhausted", round: last.round, unresolved_questions: [...last.unresolved_questions] } };
  }
  return { state: "active", escalation: null };
}
function invocationIdFor(loopId, parent) {
  return `inv:${crypto11.createHash("sha256").update(canonicalJson6({ loop: loopId, parent }), "utf8").digest("hex").slice(0, 32)}`;
}
var STATE_KEYS = ["schema_version", "run_id", "seq", "prev_state_hash", "basis", "basis_hash", "stack", "invocations", "previous", "state_hash"];
var POSITION_KEYS = ["position", "steps", "carried_from"];
var STEP_KEYS = ["node_id", "iteration", "status", "outcome", "receipt", "carried_from"];
var ITERATION = /^[A-Za-z0-9:#/._-]{0,1024}$/;
var INV_KEYS = ["id", "loop_id", "node_id", "parent", "max_rounds", "definition_hash", "subject_hash", "state", "escalation", "cancel_reason", "rounds"];
var ROUND_KEYS = ["round", "status", "outcome", "unresolved_questions", "evidence", "obligations_accepted", "artifacts"];
var C = "state-corrupt";
function checkRound(r, n, last, where) {
  if (!isPlain3(r)) refuse2(C, `${where} is not an object`);
  exactKeys3(r, ROUND_KEYS, C, where);
  if (r.round !== n) refuse2(C, `${where} is round ${String(r.round)}, expected ${n}`);
  if (r.status !== "started" && r.status !== "completed") refuse2(C, `${where} has status ${String(r.status)}`);
  if (r.status === "started" && !last) refuse2(C, `${where} is still started but a later round exists`);
  const q = idList2(r.unresolved_questions, LIMITS2.questions, C, `${where}.unresolved_questions`);
  const ev = evidenceList(r.evidence, C, `${where}.evidence`);
  const art = idList2(r.artifacts, LIMITS2.artifacts, C, `${where}.artifacts`);
  if (typeof r.obligations_accepted !== "boolean") refuse2(C, `${where}.obligations_accepted is not boolean`);
  if (r.status === "started") {
    if (r.outcome !== null || q.length || ev.length || art.length || r.obligations_accepted) refuse2(C, `${where} is started but carries results`);
  } else if (!isId(r.outcome)) refuse2(C, `${where} has no outcome id`);
  if (canonicalJson6(q) !== canonicalJson6(r.unresolved_questions) || canonicalJson6(ev) !== canonicalJson6(r.evidence) || canonicalJson6(art) !== canonicalJson6(r.artifacts)) {
    refuse2(C, `${where} lists are not in canonical order`);
  }
  return r;
}
function checkSteps(s, position) {
  const has = POSITION_KEYS.filter((k) => k in s);
  if (position === void 0) {
    if (has.length) refuse2(C, "a run-level snapshot carries node-attached fields");
    return;
  }
  if (has.length !== POSITION_KEYS.length) refuse2(C, "a node-attached snapshot lacks its position, steps or carried_from");
  if (!isPlain3(s.position) || s.position.node_id !== position.node_id || s.position.activation !== position.activation) {
    refuse2(C, `snapshot is not for node ${position.node_id} activation ${position.activation}`);
  }
  if (s.carried_from !== null && (!isPlain3(s.carried_from) || !isId(s.carried_from.run_id) || !isInt(s.carried_from.activation, 0))) refuse2(C, "carried_from malformed");
  if (!Array.isArray(s.steps) || s.steps.length > LIMITS2.invocations) refuse2(C, "steps malformed");
  const seen = /* @__PURE__ */ new Set();
  let inFlight = 0;
  s.steps.forEach((st, i) => {
    const where = `steps[${i}]`;
    if (!isPlain3(st)) refuse2(C, `${where} is not an object`);
    exactKeys3(st, STEP_KEYS, C, where);
    if (!isId(st.node_id) || typeof st.iteration !== "string" || !ITERATION.test(st.iteration)) refuse2(C, `${where} key malformed`);
    const key = `${st.node_id}|${st.iteration}`;
    if (seen.has(key)) refuse2(C, `${where} repeats step ${key}`);
    seen.add(key);
    if (st.status === "started") {
      inFlight++;
      if (st.outcome !== null || st.receipt !== null) refuse2(C, `${where} is started but carries results`);
    } else if (st.status !== "completed" || !isId(st.outcome)) refuse2(C, `${where} status or outcome malformed`);
    if (st.receipt !== null && (!isPlain3(st.receipt) || typeof st.receipt.path !== "string" || !isHash(st.receipt.sha256))) refuse2(C, `${where} receipt malformed`);
    if (st.carried_from !== null && (!isPlain3(st.carried_from) || !isId(st.carried_from.run_id) || !isInt(st.carried_from.activation, 0))) refuse2(C, `${where} carried_from malformed`);
  });
  if (inFlight > 1) refuse2(C, "more than one step is in flight");
}
function checkState(raw, runId, position) {
  if (!isPlain3(raw)) refuse2(C, "snapshot is not an object");
  const optional = position === void 0 ? [] : POSITION_KEYS;
  exactKeys3(Object.fromEntries(Object.entries(raw).filter(([k]) => !optional.includes(k))), STATE_KEYS, C, "snapshot");
  const s = raw;
  if (s.schema_version !== WORKFLOW_INVOCATION_STATE_SCHEMA) refuse2(C, `schema ${String(s.schema_version)}`);
  if (s.run_id !== runId) refuse2(C, `snapshot belongs to run ${String(s.run_id)}`);
  if (!isInt(s.seq, 1)) refuse2(C, "seq must be a positive integer");
  if (s.prev_state_hash !== null && !isHash(s.prev_state_hash)) refuse2(C, "prev_state_hash malformed");
  checkSteps(s, position);
  if (s.seq === 1 !== (s.prev_state_hash === null)) refuse2(C, "only the first snapshot has no predecessor");
  if (!isHash(s.state_hash) || s.state_hash !== invocationStateHash(s)) refuse2(C, "self-hash does not match the snapshot");
  if (!isPlain3(s.basis) || s.basis_hash !== sha256Of3(s.basis)) refuse2(C, "basis_hash does not match the basis");
  if (!Array.isArray(s.basis.loops)) refuse2(C, "basis has no loop table");
  const loops = new Map(s.basis.loops.map((l) => [l.id, l]));
  if (s.previous !== null) {
    if (!isPlain3(s.previous)) refuse2(C, "previous is malformed");
    exactKeys3(s.previous, ["definition_hash", "basis_hash", "state_hash", "reason", "open_questions", "cancelled_invocations"], C, "previous");
  }
  if (!Array.isArray(s.invocations) || s.invocations.length > LIMITS2.invocations) refuse2(C, "invocations malformed");
  const byId = /* @__PURE__ */ new Map();
  s.invocations.forEach((inv, i) => {
    const where = `invocations[${i}]`;
    if (!isPlain3(inv)) refuse2(C, `${where} is not an object`);
    exactKeys3(inv, INV_KEYS, C, where);
    const loop = loops.get(inv.loop_id);
    if (!loop) refuse2(C, `${where} names unknown loop ${String(inv.loop_id)}`);
    if (inv.node_id !== loop.entry) refuse2(C, `${where} node is not the loop entry`);
    if (inv.max_rounds !== loop.max_rounds) refuse2(C, `${where} max_rounds ${String(inv.max_rounds)} differs from the pinned ${loop.max_rounds}`);
    if (inv.definition_hash !== s.basis.definition_hash) refuse2(C, `${where} started under another definition`);
    if (!isHash(inv.subject_hash)) refuse2(C, `${where} subject_hash malformed`);
    if (inv.parent !== null) {
      if (!isPlain3(inv.parent) || !isId(inv.parent.invocation_id) || !isInt(inv.parent.round, 1)) refuse2(C, `${where} parent malformed`);
      exactKeys3(inv.parent, ["invocation_id", "round"], C, `${where}.parent`);
    }
    if (inv.id !== invocationIdFor(inv.loop_id, inv.parent)) refuse2(C, `${where} id is not derived from its loop and parent`);
    if (byId.has(inv.id)) refuse2(C, `${where} repeats id ${inv.id}`);
    if (inv.cancel_reason !== null && (typeof inv.cancel_reason !== "string" || inv.cancel_reason.length === 0 || inv.cancel_reason.length > LIMITS2.reason)) refuse2(C, `${where} cancel_reason malformed`);
    if (!Array.isArray(inv.rounds) || inv.rounds.length > inv.max_rounds) refuse2(C, `${where} has more rounds than its bound`);
    inv.rounds.forEach((r, k) => checkRound(r, k + 1, k === inv.rounds.length - 1, `${where}.rounds[${k}]`));
    const d = derive(inv, loop);
    if (inv.state !== d.state || canonicalJson6(inv.escalation) !== canonicalJson6(d.escalation)) refuse2(C, `${where} records ${String(inv.state)} but its rounds say ${d.state}`);
    if (inv.parent === null && loop.parent !== null) refuse2(C, `${where} opens nested loop ${loop.id} without a parent`);
    if (inv.parent !== null) {
      const parent = byId.get(inv.parent.invocation_id);
      if (!parent) refuse2(C, `${where} parent ${inv.parent.invocation_id} is not an earlier invocation`);
      if (inv.parent.round > parent.rounds.length) refuse2(C, `${where} parent round was never begun`);
      if (loop.parent !== parent.loop_id) refuse2(C, `${where} loop's structural parent is ${String(loop.parent)}, not ${parent.loop_id}`);
    }
    byId.set(inv.id, inv);
  });
  if (!Array.isArray(s.stack) || !s.stack.every(isId) || new Set(s.stack).size !== s.stack.length) refuse2(C, "stack malformed");
  const open = s.invocations.filter((i) => i.state === "active" || i.state === "blocked").map((i) => i.id).sort();
  if (canonicalJson6([...s.stack].sort()) !== canonicalJson6(open)) refuse2(C, "stack does not hold exactly the open invocations");
  s.stack.forEach((id3, k) => {
    const inv = byId.get(id3);
    if (k === 0) {
      if (inv.parent !== null) refuse2(C, "stack bottom has a parent");
      return;
    }
    const below = byId.get(s.stack[k - 1]);
    const lastBelow = below.rounds[below.rounds.length - 1];
    if (inv.parent?.invocation_id !== below.id || !lastBelow || lastBelow.status !== "started" || lastBelow.round !== inv.parent.round) {
      refuse2(C, `stack entry ${id3} is not running inside the in-flight round of ${below.id}`);
    }
    if (below.state !== "active") refuse2(C, `stack entry ${id3} sits on a non-active parent`);
  });
  return s;
}
function paths(ctx) {
  if (!isPlain3(ctx) || typeof ctx.root !== "string" || typeof ctx.runDir !== "string" || !isId(ctx.run_id)) refuse2("invalid-input", "context needs root, runDir and an id run_id");
  if (!path43.isAbsolute(ctx.root) || !path43.isAbsolute(ctx.runDir)) refuse2("invalid-input", "root and runDir must be absolute");
  const runRel = path43.relative(ctx.root, ctx.runDir);
  if (runRel === "" || runRel.startsWith("..") || path43.isAbsolute(runRel)) refuse2("path-not-contained", `run dir ${ctx.runDir} is not inside ${ctx.root}`);
  const c = checkContained(ctx.root, runRel);
  if (isRefused(c)) refuse2("path-not-contained", `run dir ${ctx.runDir} [${c.code}]`);
  let rel3 = runRel;
  if (ctx.position !== void 0) {
    const pos = ctx.position;
    if (!isPlain3(pos) || !isId(pos.node_id) || !isInt(pos.activation, 0)) refuse2("invalid-input", "position needs an id node_id and a non-negative activation");
    rel3 = path43.join(runRel, INVOCATION_COMPONENTS_DIR, positionDirName(pos));
  }
  return { snap: path43.join(rel3, INVOCATION_STATE_FILE), head: path43.join(rel3, INVOCATION_HEAD_FILE), lock: path43.join(rel3, INVOCATION_LOCK_FILE) };
}
function readContained2(root, rel3, max) {
  const c = checkContained(root, rel3, { requireRegularFileLeaf: true });
  if (isRefused(c)) refuse2("path-not-contained", `${rel3} [${c.code}]`);
  let st;
  try {
    st = fs29.lstatSync(c.realPath);
  } catch {
    return null;
  }
  if (!st.isFile()) refuse2("path-not-contained", `${rel3} is not a regular file`);
  if (st.size > max) refuse2(C, `${rel3} exceeds ${max} bytes`);
  let fd;
  try {
    fd = fs29.openSync(c.realPath, fs29.constants.O_RDONLY | fs29.constants.O_NOFOLLOW);
  } catch {
    refuse2("path-not-contained", `${rel3} could not be opened without following a link`);
  }
  try {
    const fst = fs29.fstatSync(fd);
    if (!fst.isFile() || fst.ino !== st.ino || fst.dev !== st.dev) refuse2("path-not-contained", `${rel3} changed while it was read`);
    if (fst.size > max) refuse2(C, `${rel3} exceeds ${max} bytes`);
    return fs29.readFileSync(fd, "utf8");
  } finally {
    fs29.closeSync(fd);
  }
}
function parseJson(text, what) {
  try {
    return detach3(JSON.parse(text), C, what, 0, { left: LIMITS2.fileNodes });
  } catch (err) {
    if (err instanceof Refusal) throw err;
    refuse2(C, `${what} is not JSON`);
  }
}
function readState(ctx, settle = false) {
  const p = paths(ctx);
  const headText = readContained2(ctx.root, p.head, LIMITS2.headBytes);
  const snapText = readContained2(ctx.root, p.snap, LIMITS2.fileBytes);
  if (snapText === null && headText === null) return null;
  if (headText === null) refuse2("state-missing", "the head file is gone; refusing to trust an unanchored snapshot");
  const h = parseJson(headText, "head");
  if (!isPlain3(h)) refuse2(C, "head is not an object");
  exactKeys3(h, ["schema_version", "run_id", "seq", "state_hash", "prev_state_hash", "phase"], C, "head");
  if (h.phase !== "pending" && h.phase !== "committed") refuse2(C, "head phase malformed");
  if (h.schema_version !== WORKFLOW_INVOCATION_HEAD_SCHEMA || h.run_id !== ctx.run_id || !isInt(h.seq, 1) || !isHash(h.state_hash)) refuse2(C, "head malformed");
  if (h.prev_state_hash !== null && !isHash(h.prev_state_hash)) refuse2(C, "head malformed");
  if (h.seq === 1 !== (h.prev_state_hash === null)) refuse2(C, "only the first head has no predecessor");
  if (snapText === null) {
    if (h.seq === 1 && h.phase === "pending") return null;
    refuse2("state-missing", "the head names a snapshot that is gone; refusing to restart the loop budget");
  }
  const state = checkState(parseJson(snapText, "snapshot"), ctx.run_id, ctx.position);
  const exact = h.seq === state.seq && h.state_hash === state.state_hash && h.prev_state_hash === state.prev_state_hash;
  const predecessor = h.phase === "pending" && h.seq === state.seq + 1 && h.prev_state_hash === state.state_hash;
  if (exact || predecessor) {
    if (settle && h.phase === "pending") writeHead(ctx, state, "committed");
    return state;
  }
  refuse2("state-stale", `snapshot seq ${state.seq} is not the one the head (seq ${String(h.seq)}) names`);
}
function writeHead(ctx, st, phase) {
  assertLockHeld(ctx);
  const h = { schema_version: WORKFLOW_INVOCATION_HEAD_SCHEMA, run_id: ctx.run_id, seq: st.seq, state_hash: st.state_hash, prev_state_hash: st.prev_state_hash, phase };
  const w = writeContainedFile(ctx.root, paths(ctx).head, Buffer.from(JSON.stringify(h, null, 2) + "\n", "utf8"));
  if (!w.written) refuse2(w.code === "write-failed" ? "write-failed" : "path-not-contained", `head: ${w.detail ?? w.code}`);
}
var heldLock = null;
function assertLockHeld(ctx) {
  const lock = paths(ctx).lock;
  let text = null;
  try {
    text = readContained2(ctx.root, lock, LIMITS2.lockBytes);
  } catch {
    text = null;
  }
  const holder = text === null ? null : parseLockHolder(text);
  if (!heldLock || holder === null || holder.token !== heldLock.holder.token) refuse2("state-locked", `run ${ctx.run_id} lock is not held by this controller`);
}
function requirePosition(ctx) {
  if (ctx.position === void 0) refuse2("invalid-input", "step records belong to a node-attached component; the context names no position");
}
function readPositionState(ctx) {
  return guard(() => {
    requirePosition(ctx);
    return readState(ctx);
  });
}

// src/domains/lifecycle/workflows/components/workflow-dispatch.ts
var COMPONENT_ATTACHMENT_RECORD_SCHEMA = "guild.component_attachment.v1";
var ATTACHMENT_RECORD_FILE = "attachment.json";
var LANE_DELIVERY_MAX_BYTES = 6 * 1024;
function readJson2(file) {
  try {
    return JSON.parse(fs30.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}
function nodeActivations(runDir4, nodeId) {
  const prefix = `${nodeId.replace(/:/g, "_")}@`;
  let names;
  try {
    names = fs30.readdirSync(path44.join(runDir4, INVOCATION_COMPONENTS_DIR));
  } catch {
    return [];
  }
  return names.filter((n) => n.startsWith(prefix) && /^\d+$/.test(n.slice(prefix.length))).map((n) => Number(n.slice(prefix.length))).sort((a, b) => a - b);
}
function readAttachmentRecords(runDir4) {
  let names;
  try {
    names = fs30.readdirSync(path44.join(runDir4, INVOCATION_COMPONENTS_DIR)).sort();
  } catch {
    return [];
  }
  const out = [];
  for (const n of names) {
    const r = readJson2(path44.join(runDir4, INVOCATION_COMPONENTS_DIR, n, ATTACHMENT_RECORD_FILE));
    if (r && r.schema_version === COMPONENT_ATTACHMENT_RECORD_SCHEMA) out.push(r);
  }
  return out.sort((a, b) => a.position.activation - b.position.activation);
}
function latestActivationReceipts(root, runDir4, runId, nodeId) {
  const acts = nodeActivations(runDir4, nodeId);
  const last = acts[acts.length - 1];
  if (last === void 0) return [];
  const r = readPositionState({ root, runDir: runDir4, run_id: runId, position: { node_id: nodeId, activation: last } });
  if (!r.ok || r.value === null) return [];
  return (r.value.steps ?? []).filter((s) => s.status === "completed" && s.receipt !== null).map((s) => ({ node: nodeId, activation: last, step: s.node_id, iteration: s.iteration, receipt: s.receipt, carried_from: s.carried_from }));
}
function activationReceiptRefs(root, runDir4, runId) {
  const nodes = [...new Set(readAttachmentRecords(runDir4).map((r) => r.position.node_id))].sort();
  const latest = /* @__PURE__ */ new Set();
  const older = /* @__PURE__ */ new Set();
  for (const node of nodes) {
    for (const r of latestActivationReceipts(root, runDir4, runId, node)) latest.add(r.receipt.path);
    const acts = nodeActivations(runDir4, node);
    for (const a of acts.slice(0, -1)) {
      const st = readPositionState({ root, runDir: runDir4, run_id: runId, position: { node_id: node, activation: a } });
      if (!st.ok || st.value === null) continue;
      for (const s of st.value.steps ?? []) if (s.status === "completed" && s.receipt !== null) older.add(s.receipt.path);
    }
  }
  return { latest: [...latest].sort(), superseded: new Set([...older].filter((p) => !latest.has(p))) };
}

// src/domains/lifecycle/runs/queue/t0-queue.ts
init_kernel();
init_state();

// src/domains/lifecycle/phases/gate-evidence.ts
init_state();

// src/domains/lifecycle/phases/gate-evaluators.ts
var fs32 = __toESM(require("node:fs"));
var path46 = __toESM(require("node:path"));
init_kernel();
init_state();

// src/domains/lifecycle/phases/gate-verdict.ts
var REPORT_FORMATS = Object.freeze({
  review: Object.freeze({ type: "review", gate: "review", label: "Verdict", position: "last", words: Object.freeze(["pass", "fail"]) }),
  "verify-done": Object.freeze({ type: "verify-done", gate: "verify-done", label: "Overall status", position: "second", words: Object.freeze(["pass", "fail"]) }),
  quality: Object.freeze({ type: "quality", gate: "product.qa", label: "Verdict", position: "last", words: Object.freeze(["release", "block", "abort"]) })
});
var VERIFICATION_CHECKS = Object.freeze([
  Object.freeze({ name: "tests", applies: "always" }),
  Object.freeze({ name: "scope", applies: "always" }),
  Object.freeze({ name: "success-criteria", applies: "always" }),
  Object.freeze({ name: "followups", applies: "always" }),
  Object.freeze({ name: "assumptions", applies: "always" }),
  Object.freeze({ name: "taskcell-join", applies: "taskcells" }),
  Object.freeze({ name: "dispatch-integrity", applies: "always" })
]);

// src/domains/lifecycle/phases/gate-inputs.ts
var crypto12 = __toESM(require("node:crypto"));
var import_node_child_process3 = require("node:child_process");
var fs31 = __toESM(require("node:fs"));
var path45 = __toESM(require("node:path"));
init_state();
init_security();
var GATE_INPUT_ROWS = Object.freeze({
  review: Object.freeze(["spec", "plan", "receipts"]),
  "verify-done": Object.freeze(["spec", "plan", "receipts", "review-report", "assumptions", "impact", "dispatch-audit", "taskcell-records", "worktree"]),
  "product.qa": Object.freeze(["spec", "plan", "receipts", "verify-report", "worktree"]),
  // A team approval, per phase: the plan it approved, and the phase's proposal and decision.
  d5: Object.freeze(["plan", "team-decision"])
});
function gateInstanceId(gate, phase) {
  return phase === void 0 ? gate : `${gate}@${phase}`;
}
var sha = (bytes) => `sha256:${crypto12.createHash("sha256").update(bytes).digest("hex")}`;
var posix2 = (p) => p.split(path45.sep).join("/");
var runDirOf = (root, runId) => locateRunDir(root, runId)?.dir ?? liveRunDir(root, runId);
var liveRunDir = (root, runId) => path45.join(durableGuildDir(root), "runs", runId);
function refOf(root, abs) {
  const runs = posix2(path45.relative(root, path45.join(durableGuildDir(root), "runs")));
  const r = posix2(path45.relative(root, abs));
  return r.startsWith(`${runs}/_archive/`) ? `${runs}/${r.slice(runs.length + "/_archive/".length)}` : r;
}
function fileOfRef(root, ref) {
  const runs = posix2(path45.relative(root, path45.join(durableGuildDir(root), "runs")));
  if (ref.startsWith(`${runs}/`)) {
    const [id3, ...rest] = ref.slice(runs.length + 1).split("/");
    const located = id3 === void 0 ? null : locateRunDir(root, id3);
    if (located !== null) return path45.join(located.dir, ...rest);
  }
  return path45.join(root, ...ref.split("/"));
}
function inheritedReceiptRefs(runDir4) {
  const lanes = loadRunState(runDir4)?.lanes ?? {};
  return Object.values(lanes).filter((l) => l.status === "done" && l.inherited_from !== void 0 && typeof l.receipt_ref === "string").map((l) => l.receipt_ref).sort();
}
function readText2(abs) {
  try {
    return fs31.readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}
function runPlanSlug(root, runId) {
  return loadRunState(runDirOf(root, runId))?.plan_slug ?? null;
}
function git(cwd, args) {
  try {
    return (0, import_node_child_process3.execFileSync)("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}
function worktreeIdentity(root) {
  const top = git(root, ["rev-parse", "--show-toplevel"])?.trim() || root;
  let real = top;
  try {
    real = fs31.realpathSync(top);
  } catch {
  }
  const head = git(real, ["rev-parse", "--verify", "-q", "HEAD"])?.trim() || null;
  const status = git(real, ["status", "--porcelain=v1", "-z", "--untracked-files=all"]) ?? "";
  const tokens2 = status.split("\0");
  const changed = [];
  for (let i = 0; i < tokens2.length; i++) {
    const t = tokens2[i];
    if (t.length < 4) continue;
    const code = t.slice(0, 2);
    const rel3 = t.slice(3);
    if (code.includes("R") || code.includes("C")) i += 1;
    if (rel3 === GUILD_DIR_NAME || rel3.startsWith(`${GUILD_DIR_NAME}/`) || rel3.includes(`/${GUILD_DIR_NAME}/`)) continue;
    let digest = "absent";
    try {
      digest = sha(fs31.readFileSync(path45.join(real, rel3)));
    } catch {
    }
    changed.push([rel3, digest]);
  }
  changed.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  return sha(JSON.stringify({ worktree: real, head, changed }));
}
function treeDigest(dir) {
  const files = [];
  const walk = (d) => {
    let entries;
    try {
      entries = fs31.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path45.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) files.push(p);
    }
  };
  walk(dir);
  if (files.length === 0) return null;
  files.sort();
  return sha(JSON.stringify(files.map((f) => [posix2(path45.relative(dir, f)), sha(fs31.readFileSync(f))])));
}
function specRel(root, slug) {
  const plan2 = readText2(path45.join(durableGuildDir(root), "plan", `${slug}.md`));
  const named = plan2 === null ? void 0 : readFrontmatterString(plan2, "spec");
  const guild = posix2(path45.relative(root, durableGuildDir(root)));
  return typeof named === "string" && named.length > 0 ? posix2(named) : `${guild}/spec/${slug}.md`;
}
function currentGateInputs(root, runId, gate, slug) {
  const kinds = GATE_INPUT_ROWS[gate.split("@")[0]];
  if (kinds === void 0) throw new Error(`gate ${gate} declares no inputs`);
  const runDir4 = runDirOf(root, runId);
  const phase = gate.split("@")[1];
  const rel3 = (abs) => refOf(root, abs);
  const out = [];
  const file = (kind, abs) => {
    const text = readText2(abs);
    const r = rel3(abs);
    const withheld = text !== null && redactShareableFile(text, r).out !== text;
    out.push({ kind, ref: r, digest: text === null ? null : sha(text), ...withheld ? { withheld: true } : {} });
  };
  for (const kind of kinds) {
    switch (kind) {
      case "spec":
        if (slug !== null) file(kind, path45.join(root, specRel(root, slug)));
        break;
      case "plan":
        if (slug !== null) file(kind, path45.join(durableGuildDir(root), "plan", `${slug}.md`));
        break;
      case "receipts": {
        const dir = path45.join(runDir4, "handoffs");
        let names = [];
        try {
          names = fs31.readdirSync(dir).filter((n) => n.endsWith(".md")).sort();
        } catch {
        }
        const activations = activationReceiptRefs(root, runDir4, runId);
        const listed = /* @__PURE__ */ new Set();
        for (const n of names) {
          const abs = path45.join(dir, n);
          if (activations.superseded.has(rel3(abs))) continue;
          listed.add(rel3(abs));
          file(kind, abs);
        }
        for (const r of activations.latest) if (!listed.has(r)) file(kind, fileOfRef(root, r));
        for (const r of inheritedReceiptRefs(runDir4)) file(kind, fileOfRef(root, r));
        break;
      }
      case "team-decision": {
        let names = [];
        try {
          names = fs31.readdirSync(path45.join(runDir4, "team-plan")).filter((n) => phase !== void 0 && (n.startsWith(`${phase}.proposal.`) || n.startsWith(`${phase}.decision.`))).sort();
        } catch {
        }
        for (const n of names) file(kind, path45.join(runDir4, "team-plan", n));
        break;
      }
      case "review-report":
        file(kind, path45.join(runDir4, "review.md"));
        break;
      case "verify-report":
        file(kind, path45.join(runDir4, "verify.md"));
        break;
      case "assumptions":
        file(kind, path45.join(runDir4, "assumptions.md"));
        break;
      case "impact":
        file(kind, path45.join(runDir4, "diff-learn.json"));
        break;
      case "dispatch-audit":
        file(kind, path45.join(runDir4, "logs", "backend-degradation.jsonl"));
        file(kind, path45.join(runDir4, "logs", "tier-dispatch.jsonl"));
        break;
      case "taskcell-records":
        out.push({ kind, ref: rel3(path45.join(runDir4, "task-cells")), digest: treeDigest(path45.join(runDir4, "task-cells")) });
        break;
      case "worktree":
        out.push({ kind, ref: "worktree", digest: worktreeIdentity(root) });
        break;
    }
  }
  return out;
}
function renderGateManifest(m) {
  const bytes = JSON.stringify(m, null, 2) + "\n";
  return { bytes, digest: sha(bytes) };
}
function gateManifestPath(runDir4, gate, digest) {
  const hex2 = digest.startsWith("sha256:") ? digest.slice("sha256:".length) : digest;
  return path45.join(runDir4, "gates", "inputs", gate, `${hex2}.json`);
}
function buildGateManifest(root, runId, gate, opts = {}) {
  const slug = opts.slug !== void 0 ? opts.slug : runPlanSlug(root, runId);
  return {
    schema_version: "guild.gate_inputs.v1",
    run_id: runId,
    gate,
    slug,
    checkpoint: { routing_seq: opts.checkpoint ?? null },
    inputs: currentGateInputs(root, runId, gate, slug)
  };
}
function writeGateManifest(runDir4, m) {
  const { bytes, digest } = renderGateManifest(m);
  const target = gateManifestPath(runDir4, m.gate, digest);
  if (!fs31.existsSync(target)) {
    guardRunWrite(target, () => {
      fs31.mkdirSync(path45.dirname(target), { recursive: true });
      const tmp = `${target}.${process.pid}.tmp`;
      fs31.writeFileSync(tmp, bytes, "utf8");
      fs31.renameSync(tmp, target);
    });
  }
  return { path: target, digest };
}

// src/domains/lifecycle/initiatives/initiative-evidence.ts
init_state();

// src/domains/lifecycle/initiatives/initiative.ts
var DEFINITION_STATUS = Object.freeze(["incomplete", "assumed", "complete"]);
var EXECUTION_STATUS = Object.freeze(["not_started", "active", "blocked", "done"]);
var RELEASE_STATUS = Object.freeze(["not_released", "release_candidate", "released", "rollback_required"]);
var DOCUMENTATION_STATUS = Object.freeze(["not_assessed", "no_update_required", "update_required", "updated", "stale"]);
var DERIVED_STATUS = Object.freeze([
  "proposed",
  "defining",
  "ready",
  "in_progress",
  "review",
  "release_ready",
  "released",
  "docs_update_pending",
  "closed",
  "paused",
  "cancelled"
]);
var DEFINITION_CATEGORIES = Object.freeze([
  "goal",
  "outcome",
  "scope",
  "non_goal",
  "acceptance",
  "constraint",
  "risk",
  "assumption",
  "open_question"
]);
var DEFINITION_ITEM_STATUS = Object.freeze(["defined", "needs_definition", "assumed", "superseded"]);

// src/domains/lifecycle/phases/gate-evaluators.ts
var GATE_EVALUATORS = Object.freeze([
  Object.freeze({
    gate: "d5",
    kind: "team-approval",
    node: "d5",
    applies: "each phase that composed a team to dispatch work, one instance d5@<phase>",
    evidence: "the phase's guild.team_decision.v1 and its current guild.team_proposal.v2 under team-plan/",
    decision: "passed on a current approve whose proposal hash equals the recomputed hash; failed on restructure",
    invalidation: "the run, phase or proposal hash no longer match"
  }),
  Object.freeze({
    gate: "product.qa",
    kind: "protected-node",
    node: "product.qa",
    applies: "a run whose class graph has product.qa",
    evidence: "quality/<run-id>.md: the release choice, the computed recommendation, a named override",
    decision: "passed on release over RELEASE-READY, or over BLOCK with a named human override; failed on block or abort",
    invalidation: "an input in its manifest changed, or the report became missing, empty or ambiguous"
  }),
  Object.freeze({
    gate: "d8",
    kind: "protected-node",
    node: "d8",
    applies: "a run attached to an initiative whose class graph has d8",
    evidence: "the initiative manifest and this run's verification report",
    decision: "passed when the D8 close check can close",
    invalidation: "the close check no longer passes"
  }),
  Object.freeze({
    gate: "ops.first-run",
    kind: "protected-node",
    node: "ops.first-run",
    applies: "a run whose class graph has ops.first-run",
    evidence: "ops/first-run-consent.json (guild.ops_first_run_consent.v1)",
    decision: "passed when the consent record names this run and who consented",
    invalidation: "the consent record is removed or names another run"
  }),
  Object.freeze({
    gate: "review",
    kind: "report",
    node: null,
    applies: "a run that dispatched work (has receipts) or wrote a review report",
    evidence: "review.md with the strict review predicate, and its input manifest",
    decision: "the report's Verdict line",
    invalidation: "an input in its manifest changed, or the report became missing, empty or ambiguous"
  }),
  Object.freeze({
    gate: "verify-done",
    kind: "report",
    node: null,
    applies: "a run that dispatched work (has receipts) or wrote a verification report",
    evidence: "verify.md with the strict verification predicate, and its input manifest",
    decision: "the report's Overall status line with every applicable check",
    invalidation: "an input in its manifest changed, or the report became missing, empty or ambiguous"
  })
]);
var REPORT_GATES = Object.freeze({
  review: "review",
  "verify-done": "verify-done",
  "product.qa": "quality"
});
var evaluation = (gate, outcome, reason, manifest = null, manifestDigest = null) => ({
  gate,
  outcome,
  reason,
  manifest,
  manifest_digest: manifestDigest
});
function readText3(p) {
  try {
    return fs32.readFileSync(p, "utf8");
  } catch {
    return null;
  }
}
function decidingGateRecords(runDir4) {
  const out = /* @__PURE__ */ new Map();
  for (const r of readTransitionJournal(runDir4)) if (r.kind === "gate") out.set(r.gate, r);
  return out;
}
function inheritedFrom(runDir4, gate) {
  return decidingGateRecords(runDir4).get(gate)?.inherited_from?.run_id ?? null;
}
function originDir(runDir4, origin) {
  const runs = path46.dirname(runDir4);
  const base = path46.basename(runs) === "_archive" ? path46.dirname(runs) : runs;
  return runDirOf(path46.dirname(path46.dirname(base)), origin);
}
function inheritedEvaluation(origin, e) {
  return { ...e, reason: `inherited from ${origin}: ${e.reason}` };
}
function readYamlObject(p) {
  const t = readText3(p);
  if (t === null) return null;
  try {
    const v = parseYaml(t);
    return v !== null && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
function evaluateTeamApproval(runDir4, runId, phase) {
  const gate = gateInstanceId("d5", phase);
  const dir = path46.join(runDir4, "team-plan");
  let names = [];
  try {
    names = fs32.readdirSync(dir);
  } catch {
    const origin = inheritedFrom(runDir4, gate);
    return origin === null ? evaluation(gate, "missing", "no team plan") : inheritedEvaluation(origin, evaluateTeamApproval(originDir(runDir4, origin), origin, phase));
  }
  const of = (kind) => names.filter((n) => n.startsWith(`${phase}.${kind}.`)).map((n) => readYamlObject(path46.join(dir, n))).filter((o) => o !== null);
  const proposals = of("proposal").sort((a, b) => Number(a["proposal_version"] ?? 0) - Number(b["proposal_version"] ?? 0));
  const decisions = of("decision").sort((a, b) => String(a["decided_at"] ?? "").localeCompare(String(b["decided_at"] ?? "")));
  const proposal = proposals.at(-1);
  const decision = decisions.at(-1);
  if (proposal === void 0) {
    const origin = inheritedFrom(runDir4, gate);
    return origin === null ? evaluation(gate, "missing", `no team proposal for phase ${phase}`) : inheritedEvaluation(origin, evaluateTeamApproval(originDir(runDir4, origin), origin, phase));
  }
  if (decision === void 0) return evaluation(gate, "missing", `no team decision for phase ${phase}`);
  if (decision["run_id"] !== runId) return evaluation(gate, "invalidated", `the team decision names run ${String(decision["run_id"])}`);
  if (decision["decision"] === "restructure") return evaluation(gate, "failed", "the latest team decision is restructure");
  const v = teamApprovalPort().dispatchGate(proposal, decision);
  return v.allowed ? evaluation(gate, "passed", v.reason) : evaluation(gate, "invalidated", v.reason);
}
var RUN_YAML_OUTCOME = { passed: "pass", failed: "fail", invalidated: "invalidated" };
function recordGateOutcome(root, runId, e, previous) {
  const runDir4 = runDirOf(root, runId);
  const checkpoint = e.manifest?.checkpoint.routing_seq ?? previous?.checkpoint ?? currentRoutingSeq(runDir4) ?? 0;
  const digests = {};
  if (e.manifest_digest !== null) digests["manifest"] = e.manifest_digest;
  for (const i of e.manifest?.inputs ?? []) digests[i.ref] = i.digest ?? "absent";
  const record = appendGateRecord(runDir4, {
    run_id: runId,
    gate: e.gate,
    outcome: e.outcome,
    checkpoint,
    ...Object.keys(digests).length > 0 ? { digests } : {},
    reason: e.reason
  });
  appendGateOutcome(
    {
      readFile: readText3,
      writeFile: (p, c) => guardRunWrite(p, () => fs32.writeFileSync(p, c, "utf8"))
    },
    root,
    runId,
    e.gate,
    { posture: "required", outcome: RUN_YAML_OUTCOME[e.outcome], codex_review: "n/a", inputs: e.manifest_digest, checkpoint }
  );
  return record;
}
function differs(e, prev) {
  if (prev === void 0) return true;
  return prev.outcome !== e.outcome || (prev.digests?.["manifest"] ?? null) !== e.manifest_digest;
}
function proposalPlanSlug(runDir4, phase) {
  let names = [];
  try {
    names = fs32.readdirSync(path46.join(runDir4, "team-plan")).filter((n) => n.startsWith(`${phase}.proposal.`));
  } catch {
    return null;
  }
  const proposal = names.map((n) => readYamlObject(path46.join(runDir4, "team-plan", n))).filter((o) => o !== null).sort((a, b) => Number(a["proposal_version"] ?? 0) - Number(b["proposal_version"] ?? 0)).at(-1);
  const ref = proposal?.["plan_ref"];
  if (typeof ref?.path !== "string") return null;
  const base = path46.posix.basename(ref.path);
  return base.endsWith(".md") ? base.slice(0, -".md".length) : null;
}
function recordTeamApproval(root, runId, phase) {
  const runDir4 = runDirOf(root, runId);
  if (!isMarkedRun(runDir4)) return null;
  const gate = gateInstanceId("d5", phase);
  const e = evaluateTeamApproval(runDir4, runId, phase);
  if (e.outcome === "missing") return null;
  const m = buildGateManifest(root, runId, gate, { slug: runPlanSlug(root, runId) ?? proposalPlanSlug(runDir4, phase), checkpoint: currentRoutingSeq(runDir4) });
  const { digest } = writeGateManifest(runDir4, m);
  const recorded = decidingGateRecords(runDir4).get(gate);
  const settled = { ...e, manifest: m, manifest_digest: digest };
  if (differs(settled, recorded)) recordGateOutcome(root, runId, settled, recorded);
  return settled.outcome;
}

// src/domains/lifecycle/index.ts
init_telemetry();

// src/domains/lifecycle/documents/document-receipts.ts
init_kernel();

// src/domains/lifecycle/documents/document-records.ts
var DOCUMENT_SCHEMA_VERSION = "guild.document.v1";
var DOCUMENT_KINDS = Object.freeze([
  "plan",
  "spec",
  "handoff",
  "review",
  "verify"
]);
var DOCUMENT_PROVENANCE_SOURCES = Object.freeze([
  "authored",
  "imported",
  "migrated"
]);
var PLAN_STEP_STATUSES = Object.freeze([
  "pending",
  "active",
  "done",
  "blocked"
]);
var SPEC_REQUIREMENT_PRIORITIES = Object.freeze(["must", "should", "may"]);
var HANDOFF_STATUSES = Object.freeze([
  "completed",
  "partial",
  "blocked",
  "failed"
]);
var REVIEW_VERDICTS = Object.freeze(["approved", "issues", "rejected"]);
var REVIEW_SEVERITIES = Object.freeze([
  "blocking",
  "major",
  "minor",
  "note"
]);
var VERIFY_OUTCOMES = Object.freeze(["pass", "fail", "inconclusive"]);
var VERIFY_CHECK_RESULTS = Object.freeze(["pass", "fail", "skip"]);
var TOP_LEVEL_KEYS = Object.freeze([
  "schema_version",
  "kind",
  "id",
  "title",
  "provenance",
  "body"
]);
var PROVENANCE_KEYS = Object.freeze([
  "author_id",
  "author_family",
  "host_id",
  "created_at",
  "source"
]);

// src/domains/lifecycle/documents/document-projection.ts
var DOCUMENT_DISPOSITIONS = Object.freeze([
  "succeeded",
  "failed",
  "blocked",
  "in_review",
  "planned",
  "unknown"
]);
var PROJECTION_KEYS = Object.freeze([
  "schema_version",
  "record_id",
  "record_kind",
  "record_schema_version",
  "content_hash",
  "disposition",
  "signals",
  "binding"
]);

// src/domains/lifecycle/documents/document-decisions.ts
var SOURCE_KEYS = Object.freeze([
  "record",
  "projection",
  "legacy_record",
  "html",
  "markdown"
]);

// src/domains/lifecycle/documents/document-receipts.ts
var RECEIPT_PARSE_BOUNDS = Object.freeze({
  max_characters: 524288,
  max_frontmatter_lines: 200,
  max_json_blocks: 20
});
var FROZEN_RECEIPT_STATUS_MAP = Object.freeze({
  done: "completed",
  blocked: "blocked",
  escalate: "blocked"
});
var LEGACY_RECEIPT_STATUS_MAP = Object.freeze({
  complete: "completed",
  completed: "completed",
  done: "completed",
  partial: "partial",
  blocked: "blocked",
  failed: "failed"
});
var CANONICAL_RECEIPT_SECTIONS = Object.freeze([
  "changed_files",
  "opens_for",
  "assumptions",
  "evidence",
  "followups"
]);
var RECEIPT_REFUSAL_BY_ERROR_CODE = Object.freeze({
  missing_frontmatter_schema: "receipt_envelope_schema_unsupported",
  wrong_frontmatter_schema: "receipt_envelope_schema_unsupported"
});

// src/domains/lifecycle/initiatives/initiative-activity.ts
var ACTIVITY_EVENTS = Object.freeze([
  "created",
  "status_change",
  "definition_updated",
  "work_item_added",
  "work_item_closed",
  "run_attached",
  "summary_updated",
  "released",
  "closed",
  "archived",
  "note"
]);
var SET = new Set(ACTIVITY_EVENTS);

// src/domains/lifecycle/initiatives/initiative-workitems.ts
var WORK_ITEM_TYPES = Object.freeze([
  "research",
  "design",
  "implementation",
  "review",
  "validation",
  "docs",
  "release",
  "cleanup"
]);
var WORK_ITEM_STATUS = Object.freeze([
  "proposed",
  "ready",
  "in_progress",
  "blocked",
  "done",
  "deferred",
  "cancelled"
]);
var TYPES = new Set(WORK_ITEM_TYPES);
var STATUS = new Set(WORK_ITEM_STATUS);

// src/domains/lifecycle/intake/classify-intake.ts
init_kernel();
var INTAKE_SMOKE_FIXTURE = deepFreeze([
  // ── PINNED canonical AC30 bare-idea positives (standalone trigger, no co-occurrence) ──
  { prompt: "I have an idea for X", expect: "product_loop" },
  { prompt: "I have an idea for a budgeting app", expect: "product_loop" },
  { prompt: "I've got an idea for a product", expect: "product_loop" },
  // ── more positives — vague product ideation (opener × product specificity) ──
  { prompt: "I have an idea for an app that helps people track their houseplants", expect: "product_loop" },
  { prompt: "What if we built a tool that summarizes long PDFs?", expect: "product_loop" },
  { prompt: "I want to make a tool that turns voice notes into to-do lists", expect: "product_loop" },
  { prompt: "I wish there was an app that reminded me to call my parents", expect: "product_loop" },
  { prompt: "Got a startup idea: a marketplace for local farmers", expect: "product_loop" },
  { prompt: "Wouldn't it be cool if we had a service that auto-tags photos?", expect: "product_loop" },
  { prompt: "I have an idea for a marketplace where neighbors lend tools", expect: "product_loop" },
  { prompt: "What if we made an app that matches dog owners for playdates?", expect: "product_loop" },
  { prompt: "I want to build a product that helps freelancers manage their invoices", expect: "product_loop" },
  { prompt: "Wouldn't it be great to have a platform connecting tutors and students?", expect: "product_loop" },
  { prompt: "Got a startup idea: an app for busy parents to plan family meals", expect: "product_loop" },
  { prompt: "I wish there was a service that reminds me to water my plants", expect: "product_loop" },
  // ── negatives (12) — engineering / maintenance (incl. the 5 G-lane FPs) ────
  { prompt: "Fix the bug where the login button does nothing on mobile", expect: "other" },
  { prompt: "Plan this feature: add SSO to the admin dashboard", expect: "other" },
  { prompt: "Review this PR and tell me if the migration is safe", expect: "other" },
  { prompt: "Refactor the payment module to use the new client", expect: "other" },
  { prompt: "The test suite is failing after the upgrade, diagnose it", expect: "other" },
  { prompt: "Add an endpoint to export users as CSV", expect: "other" },
  // ↓ the five over-fire prompts Codex flagged on the G-lane review (MUST be other)
  { prompt: "What if we built an endpoint that creates invoices?", expect: "other" },
  { prompt: "I want to create a script that migrates users to the new table", expect: "other" },
  { prompt: "Thinking about a small script to rotate old logs", expect: "other" },
  { prompt: "What if we made a hook that validates receipts?", expect: "other" },
  { prompt: "I would like to build a tool for debugging flaky tests", expect: "other" },
  // ↓ extra: covers cli / cron / daemon / refactor vetoes
  { prompt: "Refactor the CLI so the cron daemon reads its config from disk", expect: "other" }
]);

// src/domains/lifecycle/intake/work-class.ts
var WORK_CLASSES = Object.freeze(["product", "research", "debug", "ops", "init"]);
var TYPED_VERB_CLASS = Object.freeze({
  init: "init",
  ops: "ops",
  research: "research",
  debug: "debug",
  ideate: "product",
  plan: "product",
  build: "product",
  qa: "product"
});

// src/domains/lifecycle/loops/owner-architect-loop.ts
var FINDING_SEVERITIES = Object.freeze([
  "info",
  "low",
  "medium",
  "high",
  "critical"
]);
var ESCALATION_OUTCOMES = Object.freeze([
  "force-pass",
  "extend-cap",
  "rework"
]);
var SEVERITY_SET = new Set(FINDING_SEVERITIES);
var ESCALATION_SET = new Set(ESCALATION_OUTCOMES);

// src/domains/lifecycle/phases/operations-catalog.ts
var OPERATIONS_RUNBOOK_SKILLS = Object.freeze([
  Object.freeze({ runbook: "incident", skillId: "ops-incident" }),
  Object.freeze({ runbook: "maintenance", skillId: "ops-maintenance" }),
  Object.freeze({ runbook: "monitoring", skillId: "ops-monitoring" }),
  Object.freeze({ runbook: "release", skillId: "ops-release" }),
  Object.freeze({ runbook: "rollback", skillId: "ops-rollback" })
]);

// src/domains/lifecycle/documents/handoff-v2.ts
init_kernel();
var ALLOWED_INJECTION_CLEAN_VALUES = sealSet(["clean", "flagged", "unverified"], "ALLOWED_INJECTION_CLEAN_VALUES");
var ALLOWED_TOP_LEVEL_KEYS = sealSet([
  "schema_version",
  "task_id",
  "tier",
  "status",
  "summary",
  "artifacts",
  "issues",
  "escalate_reason",
  "learnings",
  "notes",
  "injection_clean"
], "ALLOWED_TOP_LEVEL_KEYS");

// src/domains/lifecycle/runs/record/run-record-validate.ts
init_state();
init_state();
var RUN_RECORD_FINDING_CODES = Object.freeze([
  "non_canonical_name",
  "missing_run_yaml",
  "missing_provenance",
  "missing_events_log",
  "no_valid_handoff",
  "document_dump",
  "not_a_directory",
  "late_write",
  "invalid_run_meta",
  "usage"
]);

// src/domains/lifecycle/stack/stack-operations.ts
init_state();

// src/domains/lifecycle/stack/stack-scope.ts
init_kernel();
init_state();

// src/domains/lifecycle/stack/stack-operations.ts
init_config2();
init_kernel();
init_security();

// src/domains/lifecycle/stack/stack-p05.ts
init_state();
init_config2();
init_security();
init_kernel();
var P05_READS = sealSet(["initiative.list", "initiative.inspect", "initiative.close_check", "decision.list", "decision.inspect", "run.list", "run.inspect", "run.trace", "run.artifacts"], "P05_READS");
var P05_WRITES = sealSet(["initiative.create", "initiative.revise", "initiative.link", "initiative.unlink", "initiative.pause", "initiative.close", "initiative.archive", "initiative.restore", "decision.propose", "decision.approve", "decision.reject", "decision.supersede"], "P05_WRITES");

// src/domains/lifecycle/runs/controller/execution-identity.ts
var path47 = __toESM(require("node:path"));
init_kernel();
init_state();
init_config2();
init_security();
var LOGICAL_RUN_SCHEMA = "guild.logical_run.v2";
var EXECUTION_SEGMENT_SCHEMA = "guild.execution_segment.v1";
var STACK_TASK_ASSIGNMENT_SCHEMA = "guild.task_assignment.v3";
var STACK_TASK_ATTEMPT_SCHEMA = "guild.task_attempt.v1";
var RUN_BINDING_V2_SCHEMA = "guild.run_binding.v2";
var EXECUTION_LINEAGE_SCHEMA = "guild.stack.execution-lineage.v1";
var ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
var HASH_RE2 = /^sha256:[a-f0-9]{64}$/;
var TIME_RE2 = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:[Zz]|[+-](\d{2}):(\d{2}))$/;
var REL_PATH_RE2 = /^(?!\/)(?!.*(?:^|\/)\.{1,2}(?:\/|$))(?!.*[\\%\x00-\x1f])[^:]+$/u;
var KINDS = /* @__PURE__ */ new Set(["initiative", "run", "execution", "host_session", "goal", "logical_task", "task_attempt", "agent_instance", "request", "operation", "decision", "workflow", "component", "invocation", "obligation", "memory", "knowledge", "candidate", "agent", "skill", "tool", "team", "loop", "config", "evaluation", "report", "benchmark_case", "transfer", "query"]);
var own2 = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
var isObj3 = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
var fail4 = (errs, at, msg) => {
  errs.push(`${at}: ${msg}`);
};
var cpLength2 = (s) => [...s].length;
function isRfc33392(v) {
  const m = TIME_RE2.exec(v);
  if (!m) return false;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map(Number);
  const daysIn = [31, y % 4 === 0 && y % 100 !== 0 || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn[mo - 1] || h > 23 || mi > 59 || s > 59) return false;
  if (m[7] !== void 0 && (Number(m[7]) > 23 || Number(m[8]) > 59)) return false;
  return true;
}
var id2 = (v, at, e) => {
  if (typeof v !== "string" || !ID_RE.test(v)) fail4(e, at, "not an id");
};
var hash2 = (v, at, e) => {
  if (typeof v !== "string" || !HASH_RE2.test(v)) fail4(e, at, "not a sha256 hash");
};
var time2 = (v, at, e) => {
  if (typeof v !== "string" || !isRfc33392(v)) fail4(e, at, "not a date-time");
};
var str2 = (v, at, e) => {
  if (typeof v !== "string" || cpLength2(v) < 1 || cpLength2(v) > 4096) fail4(e, at, "not a bounded string");
};
var int02 = (v, at, e) => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0) fail4(e, at, "not a non-negative integer");
};
var int1 = (v, at, e) => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) fail4(e, at, "not a positive integer");
};
var num02 = (v, at, e) => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) fail4(e, at, "not a non-negative number");
};
var bool2 = (v, at, e) => {
  if (typeof v !== "boolean") fail4(e, at, "not a boolean");
};
var konst2 = (c) => (v, at, e) => {
  if (v !== c) fail4(e, at, `must equal ${c}`);
};
var oneOf2 = (...vals) => (v, at, e) => {
  if (typeof v !== "string" || !vals.includes(v)) fail4(e, at, `not one of ${vals.join("|")}`);
};
var nullable2 = (c) => (v, at, e) => {
  if (v !== null) c(v, at, e);
};
var relPath2 = (v, at, e) => {
  if (typeof v !== "string" || cpLength2(v) < 1 || cpLength2(v) > 1024 || !REL_PATH_RE2.test(v)) fail4(e, at, "not a contained relative path");
};
var array2 = (item, max) => (v, at, e) => {
  if (!Array.isArray(v)) return fail4(e, at, "not an array");
  if (v.length > max) fail4(e, at, `more than ${max} items`);
  for (let i = 0; i < v.length; i++) item(v[i], `${at}[${i}]`, e);
};
var object2 = (shape2) => (v, at, e) => {
  if (!isObj3(v)) return fail4(e, at, "not an object");
  for (const k of Object.keys(v)) if (!own2(shape2, k)) fail4(e, `${at}.${k}`, "unknown field");
  for (const k of Object.keys(shape2)) {
    if (!own2(v, k)) fail4(e, `${at}.${k}`, "required");
    else shape2[k](v[k], `${at}.${k}`, e);
  }
};
var entity = object2({ source_id: id2, kind: (v, at, e) => {
  if (typeof v !== "string" || !KINDS.has(v)) fail4(e, at, "unknown kind");
}, id: id2, revision: hash2 });
var evidence2 = object2({
  source_id: id2,
  path: relPath2,
  sha256: hash2,
  schema_version: str2,
  observed_at: time2,
  availability: oneOf2("available", "expired", "redacted", "missing", "unsupported"),
  reason: nullable2(str2)
});
var lineage2 = object2({
  source_id: id2,
  run_id: id2,
  execution_id: id2,
  host_session_id: nullable2(id2),
  initiative_id: nullable2(id2),
  goal_id: nullable2(id2),
  logical_task_id: nullable2(id2),
  attempt_id: nullable2(id2),
  agent_instance_id: nullable2(id2),
  request_id: nullable2(id2)
});
var pins2 = object2({ assignment: hash2, definition: hash2, configuration: hash2, workflow: hash2, policy: hash2 });
var stateAxes = object2({
  lifecycle: oneOf2("created", "active", "suspended", "closed", "unknown"),
  outcome: oneOf2("pending", "succeeded", "failed", "cancelled", "partial", "unknown"),
  acceptance: oneOf2("pending", "verified", "rejected", "not_required", "unknown"),
  observability: oneOf2("complete", "partial", "unavailable")
});
var interval2 = object2({
  start: time2,
  end: nullable2(time2),
  duration_ms: nullable2(num02),
  clock: object2({ domain: id2, basis: oneOf2("controller", "local_monotonic", "provider", "unknown"), comparable: bool2, skew_bound_ms: nullable2(num02) })
});
var authority = object2({
  controller_source_id: id2,
  controller_epoch: int02,
  execution_id: nullable2(id2),
  attempt_id: nullable2(id2),
  writer_scope_hash: hash2,
  source_disposition_revision: nullable2(hash2)
});
var admission = oneOf2("active", "reconcile_only", "revoked", "sealed");
var SHAPES = {
  "logical-run": object2({
    schema_version: konst2(LOGICAL_RUN_SCHEMA),
    source_id: id2,
    run_id: id2,
    initiative_id: nullable2(id2),
    parent_run: nullable2(entity),
    created_at: time2,
    phase: oneOf2("init", "ideate", "plan", "build", "qa", "ops"),
    initial_command: str2,
    initial_prompt_ref: nullable2(evidence2),
    controller: object2({ source_id: id2, host_id: id2, epoch: int02, state: oneOf2("active", "suspended"), failover: konst2("manual_new_run_only") }),
    workflow_hash: hash2,
    settings_hash: hash2,
    execution_refs: array2(entity, 1e3),
    goal_refs: array2(entity, 1e3),
    state: stateAxes
  }),
  "execution-segment": object2({
    schema_version: konst2(EXECUTION_SEGMENT_SCHEMA),
    lineage: lineage2,
    original_host_id: id2,
    host_session_id: nullable2(id2),
    issued_controller_epoch: int02,
    adapter_capability_hash: hash2,
    pins: pins2,
    admission,
    interval: interval2,
    observation_manifest: hash2,
    seal_evidence: nullable2(evidence2)
  }),
  "task-assignment": object2({
    schema_version: konst2(STACK_TASK_ASSIGNMENT_SCHEMA),
    lineage: lineage2,
    original_host_id: id2,
    issued_controller_epoch: int02,
    assignment_hash: hash2,
    pins: pins2,
    result_scope_hash: hash2,
    grant_id: id2,
    created_at: time2,
    goal_contributions: array2(entity, 100),
    input_refs: array2(evidence2, 100)
  }),
  "task-attempt": object2({
    schema_version: konst2(STACK_TASK_ATTEMPT_SCHEMA),
    lineage: lineage2,
    assignment_ref: evidence2,
    ordinal: int1,
    state: stateAxes,
    result_refs: array2(evidence2, 100),
    acceptance_subject_hash: nullable2(hash2),
    accepted_by_controller_epoch: nullable2(int02),
    receipt_loss_reconciled: bool2,
    uncertain_effects: bool2
  }),
  "run-binding": object2({
    schema_version: konst2(RUN_BINDING_V2_SCHEMA),
    source_id: id2,
    run_id: id2,
    controller_source_id: id2,
    controller_host_id: id2,
    controller_epoch: int02,
    writer_grant_id: id2,
    writer_scope_hash: hash2,
    state: oneOf2("open", "suspended", "sealed"),
    logical_run_manifest_hash: hash2
  }),
  "execution-lineage": object2({
    schema_version: konst2(EXECUTION_LINEAGE_SCHEMA),
    lineage: lineage2,
    run_schema: konst2(LOGICAL_RUN_SCHEMA),
    pins: pins2,
    requested_host: id2,
    observed_host: nullable2(id2),
    requested_model: nullable2(str2),
    observed_identity: object2({ provider: nullable2(str2), model: nullable2(str2), status: oneOf2("observed", "unavailable"), reason: nullable2(str2) }),
    adapter_capability_hash: hash2,
    authority,
    attempt_grant_ref: nullable2(id2),
    admission,
    state: stateAxes,
    interval: interval2,
    handoffs: array2(object2({ operation_id: id2, from_execution_id: id2, to_execution_id: id2, accepted_by_controller_epoch: int02, evidence: evidence2 }), 100),
    evidence: array2(evidence2, 100)
  })
};
var ATTEMPT_INDEX = path47.join("runs", "_lineage-index", "attempts");
var EXECUTION_IDENTITY_CAPABILITY = Object.freeze({
  id: "guild.execution_identity",
  version: 1,
  components: Object.freeze({
    lifecycle_binding: RUN_BINDING_V2_SCHEMA,
    session: EXECUTION_SEGMENT_SCHEMA,
    assignment: STACK_TASK_ASSIGNMENT_SCHEMA,
    attempt: STACK_TASK_ATTEMPT_SCHEMA,
    receipt: EXECUTION_LINEAGE_SCHEMA,
    adapter: "guild.adapter_capability.v1"
  })
});

// src/domains/lifecycle/runs/controller/managed-segment.ts
var MANAGED_SEGMENT_INTEGRATION = Object.freeze({
  qualified: false,
  reason: "Managed launch of a logical v2 run is not qualified; segment integration needs a real managed host launch (V01)"
});

// src/domains/lifecycle/runs/controller/managed-run.ts
init_state();
init_kernel();

// src/domains/lifecycle/runs/lifetime/lifetime-sweep.ts
init_config2();
init_state();

// src/domains/lifecycle/intake/session-intake.ts
init_state();

// src/domains/lifecycle/runs/record/run-continuation.ts
init_config2();
init_state();

// src/domains/lifecycle/runs/record/run-share.ts
init_security();
init_state();

// src/domains/lifecycle/documents/define-schema.ts
init_kernel();
var DEFINE_SCHEMA_VERSION = "guild.define.v1";
var DEFINE_V1_EXAMPLE = deepFreeze({
  schema_version: DEFINE_SCHEMA_VERSION,
  acceptance_criteria: [
    { id: "AC-1", text: "A vague product prompt reaches product-loop intake with no slash command." },
    { id: "AC-2", text: "The intake classifier never hijacks a normal build/review prompt." }
  ],
  user_stories: ["As a builder, I describe an idea in plain words and Guild scopes it."],
  non_goals: ["No live-host install proof in this wave."],
  risks: ["intake classifier over-fires on non-product prompts"],
  affected_surfaces: ["scripts/lib/ intake classifier", "using-guild no-slash entry"],
  test_implications: ["precision \u22650.9 / recall \u22650.8 trigger-accuracy eval"]
});

// src/domains/lifecycle/documents/explore-schema.ts
init_kernel();
var EXPLORE_SCHEMA_VERSION = "guild.explore.v1";
var EXPLORE_V1_EXAMPLE = deepFreeze({
  schema_version: EXPLORE_SCHEMA_VERSION,
  assumptions: ["users will accept a CLI-first workflow", "teams already use git"],
  evidence_needs: ["how many target users live in the terminal vs an IDE"],
  comparables: ["GitHub Copilot CLI", "Aider"],
  risks: ["host fragmentation increases support surface"],
  recommended_next_step: "run a 5-user concierge test on the no-slash product intake"
});

// src/domains/lifecycle/runs/record/heartbeat.ts
init_state();
init_state();
var DEFAULT_HEARTBEAT_TIMEOUT_MS = 10 * 60 * 1e3;

// src/domains/lifecycle/runs/record/run-date.ts
init_state();

// src/domains/lifecycle/runs/record/context-compliance.ts
init_state();
init_telemetry();

// src/domains/lifecycle/loops/loop-events.ts
var LOOP_EVENT_KINDS = Object.freeze([
  "harvest_event",
  "redirect_event",
  "cas_event",
  "curator_event"
]);

// src/domains/lifecycle/documents/document-service-boundary.ts
var DOCUMENTS_ALLOWED_MODULE_DEPENDENCIES = Object.freeze([
  "kernel",
  "lifecycle",
  "telemetry"
]);
var DOCUMENTS_ALLOWED_EXTERNAL_PACKAGES = Object.freeze([]);
var REGEX_PRECEDING = new Set("=(,:[!&|?{};+-*%~^<>".split(""));
var DOCUMENTS_MODULE_SOURCE_FILES = Object.freeze([
  "src/domains/lifecycle/documents/document-safe.ts",
  "src/domains/lifecycle/documents/document-records.ts",
  "src/domains/lifecycle/documents/document-hash.ts",
  "src/domains/lifecycle/documents/document-projection.ts",
  "src/domains/lifecycle/documents/document-html.ts",
  "src/domains/lifecycle/documents/document-legacy-import.ts",
  "src/domains/lifecycle/documents/document-versioning.ts",
  "src/domains/lifecycle/documents/document-decisions.ts",
  "src/domains/lifecycle/documents/document-receipts.ts",
  "src/domains/lifecycle/documents/document-service-boundary.ts"
]);

// src/domains/lifecycle/documents/document-html.ts
init_kernel();
var ALLOWED_ELEMENTS = Object.freeze(
  /* @__PURE__ */ new Set([
    "html",
    "head",
    "meta",
    "title",
    "body",
    "article",
    "section",
    "header",
    "h1",
    "h2",
    "dl",
    "dt",
    "dd",
    "ul",
    "li",
    "p",
    "span",
    "time",
    "footer"
  ])
);
var ALLOWED_ATTRIBUTES = Object.freeze(
  /* @__PURE__ */ new Set(["lang", "charset", "name", "content", "class", "id"])
);
var ENTITY_VALUES = Object.freeze({
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'"
});
var META_KEYS = deepFreeze([
  ["record_id", "guild.record_id"],
  ["record_kind", "guild.record_kind"],
  ["schema_version", "guild.schema_version"],
  ["content_hash", "guild.content_hash"],
  ["projection_binding", "guild.projection_binding"]
]);

// src/domains/lifecycle/documents/document-legacy-import.ts
init_kernel();
var LEGACY_IMPORT_BOUNDS = Object.freeze({
  max_characters: 65536,
  max_lines: 2e3,
  max_sections: 64,
  max_section_characters: 4e3
});
var KIND_HINTS = deepFreeze([
  [/\bplan\b/i, "plan"],
  [/\bspec(?:ification)?\b/i, "spec"],
  [/\b(?:handoff|receipt)\b/i, "handoff"],
  [/\breview\b/i, "review"],
  [/\bverif(?:y|ication)\b/i, "verify"]
]);

// src/domains/lifecycle/documents/document-versioning.ts
var SUPPORTED_DOCUMENT_SCHEMA_VERSIONS = Object.freeze([
  DOCUMENT_SCHEMA_VERSION
]);
var MIGRATABLE_DOCUMENT_SCHEMA_VERSIONS = Object.freeze([
  "guild.document.v0"
]);

// src/domains/teams/compose/team-file.ts
init_state();
init_state();

// src/domains/teams/compose/team-proposal.ts
init_kernel();
var TEAM_PROPOSAL_SCHEMA = "guild.team_proposal.v2";
var PROPOSAL_HASH_ALGORITHM = "sha256";
var PROPOSAL_HASH_SCOPE = "canonical_yaml_with_proposal_hash_field_omitted";
var PARTICIPATION_KINDS = Object.freeze([
  "worker",
  "advisor",
  "challenger",
  "reviewer_local",
  "reviewer_cross_host"
]);
var PROPOSAL_TIERS = Object.freeze(["cheap", "mid", "powerful"]);
var PARTICIPANT_PURPOSES = Object.freeze([
  "general",
  "implementation",
  "planning",
  "research",
  "advisory",
  "adversarial",
  "security",
  "adversarial-security"
]);
var OBLIGATION_SOURCES = Object.freeze([
  "success_criterion",
  "plan_item",
  "ownership_boundary",
  "risk",
  "implied_rule",
  "review_gate"
]);
var TOP_LEVEL_KEYS2 = /* @__PURE__ */ new Set([
  "schema_version",
  "run_id",
  "phase",
  "spec_ref",
  "plan_ref",
  "proposal_version",
  "parent_proposal_hash",
  "proposal_hash_algorithm",
  "proposal_hash_scope",
  "proposal_hash",
  "participants",
  "obligations",
  "excluded_roles",
  "backend_capacity_evidence",
  "proposed_schedule",
  "provenance"
]);
var PARTICIPANT_KEYS = /* @__PURE__ */ new Set([
  "participant_id",
  "participation_kind",
  "role_ref",
  "necessity_rationale",
  "owned_obligations",
  "depends_on",
  "tier",
  "purpose",
  "capability_scope",
  "backend"
]);
var OBLIGATION_KEYS = /* @__PURE__ */ new Set([
  "obligation_id",
  "source",
  "text",
  "disposition"
]);
var isNonEmptyStr = (v) => typeof v === "string" && v.trim().length > 0;
var isStrArray = (v) => Array.isArray(v) && v.every((x) => typeof x === "string" && x.length > 0);
function validateProposal(obj) {
  const reasons = [];
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    return { valid: false, reasons: ["proposal must be a plain object"] };
  }
  const o = obj;
  for (const key of Object.keys(o)) {
    if (!TOP_LEVEL_KEYS2.has(key)) {
      reasons.push(
        `unknown key "${key}" \u2014 guild.team_proposal.v2 is a closed schema (truncation/override keys are structurally rejected)`
      );
    }
  }
  if (o["schema_version"] !== TEAM_PROPOSAL_SCHEMA) {
    reasons.push(`schema_version must be ${TEAM_PROPOSAL_SCHEMA}`);
  }
  if (!isNonEmptyStr(o["run_id"])) reasons.push("run_id must be a non-empty string");
  if (!isNonEmptyStr(o["phase"])) reasons.push("phase must be a non-empty string");
  const version = o["proposal_version"];
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    reasons.push("proposal_version is required and must be a positive integer");
  }
  if (!("parent_proposal_hash" in o)) {
    reasons.push("parent_proposal_hash is required (null for version 1, the parent's sha256 for a restructure)");
  } else if (o["parent_proposal_hash"] === null) {
    if (typeof version === "number" && version > 1) {
      reasons.push("parent_proposal_hash must be the parent proposal's sha256 when proposal_version > 1 (restructure chain)");
    }
  } else if (!isSha256Hex(o["parent_proposal_hash"])) {
    reasons.push("parent_proposal_hash must be null or a sha256 hex string");
  } else if (version === 1) {
    reasons.push("parent_proposal_hash must be null for proposal_version 1 (no restructure parent exists)");
  }
  if (!isSha256Hex(o["proposal_hash"])) {
    reasons.push("proposal_hash is required and must be a sha256 hex string (\xA71 self-referential hash)");
  }
  if (o["proposal_hash_scope"] !== PROPOSAL_HASH_SCOPE) {
    reasons.push(`proposal_hash_scope is required and must be exactly "${PROPOSAL_HASH_SCOPE}"`);
  }
  if (o["proposal_hash_algorithm"] !== PROPOSAL_HASH_ALGORITHM) {
    reasons.push(`proposal_hash_algorithm is required and must be "${PROPOSAL_HASH_ALGORITHM}"`);
  }
  for (const refKey2 of ["spec_ref", "plan_ref"]) {
    const ref = o[refKey2];
    if (ref === void 0) continue;
    if (ref === null || typeof ref !== "object" || Array.isArray(ref) || !isNonEmptyStr(ref["path"]) || !isSha256Hex(ref["sha256"]) || Object.keys(ref).some((k) => k !== "path" && k !== "sha256")) {
      reasons.push(`${refKey2} must be {path: non-empty string, sha256: sha256 hex} (closed shape)`);
    }
  }
  if (o["provenance"] !== void 0 && !isNonEmptyStr(o["provenance"])) {
    reasons.push("provenance, when present, must be a non-empty string");
  }
  const ids = /* @__PURE__ */ new Set();
  if (!Array.isArray(o["participants"])) {
    reasons.push("participants must be an array");
  } else {
    for (const [i, raw] of o["participants"].entries()) {
      if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
        reasons.push(`participants[${i}] must be an object`);
        continue;
      }
      const p = raw;
      for (const key of Object.keys(p)) {
        if (!PARTICIPANT_KEYS.has(key)) {
          reasons.push(`participants[${i}] unknown key "${key}" (closed schema)`);
        }
      }
      if (!isNonEmptyStr(p["participant_id"])) {
        reasons.push(`participants[${i}].participant_id must be a non-empty string`);
      } else if (ids.has(p["participant_id"])) {
        reasons.push(`duplicate participant_id "${p["participant_id"]}"`);
      } else {
        ids.add(p["participant_id"]);
      }
      if (!PARTICIPATION_KINDS.includes(p["participation_kind"])) {
        reasons.push(`participants[${i}].participation_kind must be one of ${PARTICIPATION_KINDS.join("|")}`);
      }
      if (!isNonEmptyStr(p["role_ref"])) {
        reasons.push(`participants[${i}].role_ref must be a non-empty string`);
      }
      if (!isNonEmptyStr(p["necessity_rationale"])) {
        reasons.push(`participants[${i}].necessity_rationale is required and must be non-empty`);
      }
      if (!isStrArray(p["owned_obligations"])) {
        reasons.push(`participants[${i}].owned_obligations must be a string array`);
      }
      if (!isStrArray(p["depends_on"])) {
        reasons.push(`participants[${i}].depends_on must be a string array`);
      }
      if (!PROPOSAL_TIERS.includes(p["tier"])) {
        reasons.push(`participants[${i}].tier must be one of ${PROPOSAL_TIERS.join("|")}`);
      }
      if (!PARTICIPANT_PURPOSES.includes(p["purpose"])) {
        reasons.push(`participants[${i}].purpose must be a model_policy \xA72 purpose`);
      }
      if (!(p["capability_scope"] === null || isStrArray(p["capability_scope"]))) {
        reasons.push(`participants[${i}].capability_scope must be null or a string array`);
      }
      if (!isNonEmptyStr(p["backend"])) {
        reasons.push(`participants[${i}].backend must be a non-empty string`);
      }
    }
  }
  if (Array.isArray(o["participants"]) && reasons.length === 0) {
    const participants = o["participants"];
    for (const p of participants) {
      for (const dep of p.depends_on) {
        if (!ids.has(dep)) {
          reasons.push(`participant "${p.participant_id}" depends_on unresolvable id "${dep}"`);
        }
        if (dep === p.participant_id) {
          reasons.push(`participant "${p.participant_id}" depends on itself`);
        }
      }
    }
    if (reasons.length === 0) {
      const placed = /* @__PURE__ */ new Set();
      let progressed = true;
      while (progressed && placed.size < participants.length) {
        progressed = false;
        for (const p of participants) {
          if (placed.has(p.participant_id)) continue;
          if (p.depends_on.every((d) => placed.has(d))) {
            placed.add(p.participant_id);
            progressed = true;
          }
        }
      }
      if (placed.size < participants.length) {
        reasons.push("depends_on must form a DAG \u2014 a dependency cycle was detected");
      }
    }
  }
  if (!Array.isArray(o["obligations"])) {
    reasons.push("obligations must be an array");
  } else {
    const obligationIds = /* @__PURE__ */ new Set();
    for (const [i, raw] of o["obligations"].entries()) {
      if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
        reasons.push(`obligations[${i}] must be an object`);
        continue;
      }
      const ob = raw;
      for (const key of Object.keys(ob)) {
        if (!OBLIGATION_KEYS.has(key)) {
          reasons.push(`obligations[${i}] unknown key "${key}" (closed schema)`);
        }
      }
      if (!isNonEmptyStr(ob["obligation_id"])) {
        reasons.push(`obligations[${i}].obligation_id must be a non-empty string`);
      } else if (obligationIds.has(ob["obligation_id"])) {
        reasons.push(`duplicate obligation_id "${ob["obligation_id"]}"`);
      } else {
        obligationIds.add(ob["obligation_id"]);
      }
      if (!OBLIGATION_SOURCES.includes(ob["source"])) {
        reasons.push(`obligations[${i}].source must be one of ${OBLIGATION_SOURCES.join("|")}`);
      }
      if (!isNonEmptyStr(ob["text"])) {
        reasons.push(`obligations[${i}].text must be non-empty`);
      }
      const disp = ob["disposition"];
      if (disp === null || typeof disp !== "object" || Array.isArray(disp)) {
        reasons.push(`obligations[${i}].disposition must be an object`);
        continue;
      }
      const d = disp;
      const owners = d["owners"];
      const exclusion = d["exclusion"];
      if (owners !== void 0 && !isStrArray(owners)) {
        reasons.push(`obligations[${i}].disposition.owners must be a string array`);
        continue;
      }
      const ownedByPresent = Array.isArray(owners) && owners.some((owner) => ids.has(owner));
      if (!ownedByPresent) {
        if (exclusion === void 0) {
          reasons.push(
            `unowned obligation "${String(ob["obligation_id"])}" \u2014 every obligation maps to \u22651 present participant or an explicit exclusion; an unowned obligation invalidates the proposal`
          );
        } else if (exclusion === null || typeof exclusion !== "object" || !isNonEmptyStr(exclusion["rationale"]) || typeof exclusion["user_accepted"] !== "boolean") {
          reasons.push(
            `obligations[${i}].disposition.exclusion must carry a rationale and a user_accepted boolean`
          );
        } else if (exclusion["user_accepted"] !== true) {
          reasons.push(
            `obligation "${String(ob["obligation_id"])}" exclusion is not user-accepted \u2014 user acceptance is required`
          );
        }
      }
    }
  }
  if (!Array.isArray(o["excluded_roles"])) {
    reasons.push("excluded_roles must be an array");
  } else {
    for (const [i, raw] of o["excluded_roles"].entries()) {
      if (raw === null || typeof raw !== "object" || !isNonEmptyStr(raw["role_ref"]) || !isNonEmptyStr(raw["why_unnecessary"])) {
        reasons.push(`excluded_roles[${i}] must carry role_ref and why_unnecessary`);
      }
    }
  }
  if (o["backend_capacity_evidence"] !== void 0) {
    const e = o["backend_capacity_evidence"];
    if (e === null || typeof e !== "object" || !isNonEmptyStr(e["backend"]) || typeof e["verified_capacity"] !== "number" || !isNonEmptyStr(e["method"]) || !isNonEmptyStr(e["as_of"])) {
      reasons.push("backend_capacity_evidence must carry backend/verified_capacity/method/as_of");
    }
  }
  if (o["proposed_schedule"] !== void 0) {
    const s = o["proposed_schedule"];
    const waves = s?.["waves"];
    if (s === null || typeof s !== "object" || !Array.isArray(waves) || !waves.every((w) => isStrArray(w))) {
      reasons.push("proposed_schedule.waves must be an array of participant-id arrays");
    }
  }
  if (reasons.length === 0 && isSha256Hex(o["proposal_hash"])) {
    const recomputed = selfReferentialHash(o, "proposal_hash");
    if (recomputed !== o["proposal_hash"]) {
      reasons.push("proposal_hash mismatch \u2014 recomputed \xA71 hash differs from the embedded value");
    }
  }
  return { valid: reasons.length === 0, reasons };
}
function writeProposal(cwd, proposal, opts = {}) {
  const verdict = validateProposal(proposal);
  if (!verdict.valid) {
    throw new Error(
      `writeProposal: refusing to persist an invalid proposal \u2014 ${verdict.reasons.join("; ")}`
    );
  }
  const version = proposal.proposal_version ?? 1;
  const filename = `${proposal.phase}.proposal.v${version}.yaml`;
  return writeRunArtifact(cwd, proposal.run_id, "team-plan", filename, canonicalYaml(proposal), {
    guildDir: opts.guildDir,
    immutable: true
  });
}

// src/domains/teams/compose/team-decision.ts
init_kernel();
var TEAM_DECISION_SCHEMA = "guild.team_decision.v1";
var DECISION_HASH_ALGORITHM = "sha256";
var DECISION_HASH_SCOPE = "canonical_yaml_with_decision_hash_field_omitted";
function proposalHashOf(proposal) {
  return selfReferentialHash(proposal, "proposal_hash");
}
var DECISION_ACTOR_KINDS = Object.freeze(["user", "operator"]);
var DECISION_CHANNELS = Object.freeze([
  "interactive_prompt",
  "terminal_prompt",
  "file_gate"
]);
var ACTOR_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
var ACTOR_KIND_SET = new Set(DECISION_ACTOR_KINDS);
var CHANNEL_SET = new Set(DECISION_CHANNELS);
function validateDecisionActor(actor) {
  const reasons = [];
  if (actor === null || typeof actor !== "object" || Array.isArray(actor)) {
    return {
      valid: false,
      reasons: [
        'decided_by must be a typed actor object {kind: "user" | "operator", id?} \u2014 bare identity strings are rejected (\xA74 user-actor allowlist)'
      ]
    };
  }
  const a = actor;
  for (const key of Object.keys(a)) {
    if (key !== "kind" && key !== "id") {
      reasons.push(`unknown actor key "${key}" \u2014 the \xA74 actor shape is closed`);
    }
  }
  if (typeof a["kind"] !== "string" || !ACTOR_KIND_SET.has(a["kind"])) {
    reasons.push(
      `actor kind must be one of {${DECISION_ACTOR_KINDS.join(", ")}} \u2014 any other kind (including every agent-side identity) is rejected`
    );
  }
  if (a["id"] !== void 0 && (typeof a["id"] !== "string" || !ACTOR_ID_RE.test(a["id"]))) {
    reasons.push("actor id, when present, must match /^[a-z0-9][a-z0-9._-]{0,63}$/");
  }
  return { valid: reasons.length === 0, reasons };
}
function formatDecidedBy(actor, channel) {
  return `${actor.kind}${actor.id !== void 0 ? `:${actor.id}` : ""}@${channel}`;
}
function parseDecidedBy(value) {
  if (typeof value !== "string") return null;
  const at = value.split("@");
  if (at.length !== 2) return null;
  const [actorPart, channel] = at;
  if (!CHANNEL_SET.has(channel)) return null;
  const colon = actorPart.split(":");
  if (colon.length > 2) return null;
  const [kind, id3] = colon;
  if (!ACTOR_KIND_SET.has(kind)) return null;
  if (id3 !== void 0 && !ACTOR_ID_RE.test(id3)) return null;
  return {
    kind,
    id: id3 ?? null,
    channel
  };
}
var RFC3339_RE = /^\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})$/;
var DECISION_KEYS = /* @__PURE__ */ new Set([
  "schema_version",
  "run_id",
  "phase",
  "proposal_hash",
  "decision",
  "decided_by",
  "decided_at",
  "restructure_edits",
  "resulting_proposal",
  "decision_hash_algorithm",
  "decision_hash_scope",
  "decision_hash"
]);
function validateDecision(obj) {
  const reasons = [];
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    return { valid: false, reasons: ["decision must be a plain object"] };
  }
  const d = obj;
  for (const key of Object.keys(d)) {
    if (!DECISION_KEYS.has(key)) {
      reasons.push(`unknown key "${key}" \u2014 guild.team_decision.v1 is a closed schema`);
    }
  }
  if (d["schema_version"] !== TEAM_DECISION_SCHEMA) {
    reasons.push(`schema_version must be ${TEAM_DECISION_SCHEMA}`);
  }
  if (typeof d["run_id"] !== "string" || d["run_id"].trim() === "") {
    reasons.push("run_id must be a non-empty string");
  }
  if (typeof d["phase"] !== "string" || d["phase"].trim() === "") {
    reasons.push("phase must be a non-empty string");
  }
  if (!isSha256Hex(d["proposal_hash"])) {
    reasons.push("proposal_hash must be a sha256 hex string (the \xA71 binding to the proposal)");
  }
  if (d["decision"] !== "approve" && d["decision"] !== "restructure") {
    reasons.push('decision must be "approve" or "restructure"');
  }
  if (parseDecidedBy(d["decided_by"]) === null) {
    reasons.push(
      `decided_by must be the canonical serialization of an allowed user/operator actor (<kind>[:<id>]@<channel>, kind \u2208 {user, operator}, channel \u2208 {${DECISION_CHANNELS.join(", ")}}) \u2014 an agent identity can never approve a team (\xA74 user-actor allowlist; nothing outside the grammar validates)`
    );
  }
  if (typeof d["decided_at"] !== "string" || !RFC3339_RE.test(d["decided_at"])) {
    reasons.push("decided_at must be an RFC3339 timestamp");
  }
  if (d["decision"] === "restructure") {
    if (!Array.isArray(d["restructure_edits"]) || d["restructure_edits"].length === 0) {
      reasons.push("a restructure decision requires a non-empty restructure_edits array");
    }
  } else if (d["restructure_edits"] !== void 0) {
    reasons.push("restructure_edits is present iff decision=restructure");
  }
  const rp = d["resulting_proposal"];
  if (rp !== null) {
    if (rp === void 0 || typeof rp !== "object" || Array.isArray(rp) || typeof rp["version"] !== "number" || !isSha256Hex(rp["hash"])) {
      reasons.push("resulting_proposal must be null or {version: number, hash: sha256}");
    }
  }
  if (d["decision_hash_algorithm"] !== DECISION_HASH_ALGORITHM) {
    reasons.push(`decision_hash_algorithm is required and must be "${DECISION_HASH_ALGORITHM}"`);
  }
  if (d["decision_hash_scope"] !== DECISION_HASH_SCOPE) {
    reasons.push(`decision_hash_scope is required and must be exactly "${DECISION_HASH_SCOPE}"`);
  }
  if (!isSha256Hex(d["decision_hash"])) {
    reasons.push("decision_hash is required and must be a sha256 hex string");
  } else if (reasons.length === 0) {
    const recomputed = selfReferentialHash(d, "decision_hash");
    if (recomputed !== d["decision_hash"]) {
      reasons.push("decision_hash mismatch \u2014 the decision artifact was altered after recording; fails closed");
    }
  }
  return { valid: reasons.length === 0, reasons };
}
function recordDecision2(proposal, input) {
  const proposalVerdict = validateProposal(proposal);
  if (!proposalVerdict.valid) {
    throw new Error(
      `recordDecision: refusing to record a decision over an invalid guild.team_proposal.v2 \u2014 ${proposalVerdict.reasons.join("; ")}`
    );
  }
  const actorVerdict = validateDecisionActor(input.decided_by);
  if (!actorVerdict.valid) {
    throw new Error(
      `recordDecision: decided_by ${JSON.stringify(input.decided_by)} is not an allowed user/operator actor \u2014 ${actorVerdict.reasons.join("; ")} (\xA74 user-actor allowlist: approval is a USER act; an agent identity can never decide)`
    );
  }
  if (typeof input.decision_channel !== "string" || !CHANNEL_SET.has(input.decision_channel)) {
    throw new Error(
      `recordDecision: decision_channel is required and must be one of {${DECISION_CHANNELS.join(", ")}} \u2014 a decision without user-confirmation provenance is never recorded (\xA74 user-actor allowlist)`
    );
  }
  if (input.decision !== "approve" && input.decision !== "restructure") {
    throw new Error('recordDecision: decision must be "approve" or "restructure"');
  }
  if (input.decision === "restructure" && !input.restructure_edits?.length) {
    throw new Error("recordDecision: a restructure decision requires restructure_edits");
  }
  if (input.decided_at !== void 0 && !RFC3339_RE.test(input.decided_at)) {
    throw new Error("recordDecision: decided_at must be an RFC3339 timestamp");
  }
  const p = proposal;
  const decision = {
    schema_version: TEAM_DECISION_SCHEMA,
    run_id: typeof p.run_id === "string" ? p.run_id : "",
    phase: typeof p.phase === "string" ? p.phase : "",
    proposal_hash: proposalHashOf(proposal),
    decision: input.decision,
    decided_by: formatDecidedBy(input.decided_by, input.decision_channel),
    decided_at: input.decided_at ?? (/* @__PURE__ */ new Date()).toISOString(),
    ...input.decision === "restructure" ? { restructure_edits: cloneArtifact(input.restructure_edits ?? []) } : {},
    resulting_proposal: null,
    decision_hash_algorithm: DECISION_HASH_ALGORITHM,
    decision_hash_scope: DECISION_HASH_SCOPE
  };
  const full = {
    ...decision,
    decision_hash: selfReferentialHash(
      decision,
      "decision_hash"
    )
  };
  return full;
}
function dispatchGate(proposal, decision) {
  const proposalVerdict = validateProposal(proposal);
  if (!proposalVerdict.valid) {
    return {
      allowed: false,
      reason: `proposal is not a valid guild.team_proposal.v2 \u2014 dispatch refused (fails closed): ${proposalVerdict.reasons.join("; ")}`
    };
  }
  if (decision === null || decision === void 0) {
    return {
      allowed: false,
      reason: "no user decision recorded for this proposal \u2014 dispatch refused (Guild never auto-approves; approval requires user confirmation)"
    };
  }
  const decisionVerdict = validateDecision(decision);
  if (!decisionVerdict.valid) {
    return {
      allowed: false,
      reason: `decision is not a valid guild.team_decision.v1 \u2014 dispatch refused (fails closed): ${decisionVerdict.reasons.join("; ")}`
    };
  }
  if (decision.decision !== "approve") {
    return {
      allowed: false,
      reason: `decision is "${decision.decision}", not an approve \u2014 dispatch requires a current approve decision`
    };
  }
  const p = proposal;
  if (decision.run_id !== p.run_id || decision.phase !== p.phase) {
    return {
      allowed: false,
      reason: "decision run_id/phase do not bind this proposal's run_id/phase \u2014 a decision for another run or phase never authorizes dispatch"
    };
  }
  const recomputedProposalHash = proposalHashOf(proposal);
  if (recomputedProposalHash !== decision.proposal_hash) {
    return {
      allowed: false,
      reason: "proposal hash mismatch \u2014 the proposal's recomputed \xA71 hash differs from the approved hash; the prior approval is invalidated and renewed user approval is required"
    };
  }
  return { allowed: true, reason: "current approve decision matches the recomputed proposal hash" };
}
function applyRestructure(proposal, input) {
  if (input.decision !== "restructure") {
    throw new Error('applyRestructure: input.decision must be "restructure"');
  }
  const edits = input.restructure_edits ?? [];
  if (edits.length === 0) {
    throw new Error("applyRestructure: restructure requires at least one edit");
  }
  const original = proposal;
  const parentHash = proposalHashOf(proposal);
  const restructure_decision = recordDecision2(proposal, input);
  const next = cloneArtifact(original);
  for (const edit of edits) {
    if ("add" in edit) {
      next.participants.push(cloneArtifact(edit.add.participant));
    } else if ("remove" in edit) {
      next.participants = next.participants.filter(
        (p) => p.participant_id !== edit.remove.participant_id
      );
    } else if ("substitute" in edit) {
      next.participants = next.participants.map(
        (p) => p.participant_id === edit.substitute.participant_id ? cloneArtifact(edit.substitute.participant) : p
      );
    } else if ("edit_dependencies" in edit) {
      next.participants = next.participants.map(
        (p) => p.participant_id === edit.edit_dependencies.participant_id ? { ...p, depends_on: [...edit.edit_dependencies.depends_on] } : p
      );
    } else {
      throw new Error("applyRestructure: unknown restructure edit shape");
    }
  }
  next.proposal_version = (original.proposal_version ?? 1) + 1;
  next.parent_proposal_hash = parentHash;
  const nextIds = new Set(next.participants.map((p) => p.participant_id));
  if (next.proposed_schedule) {
    const seen = /* @__PURE__ */ new Set();
    next.proposed_schedule.waves = next.proposed_schedule.waves.map((w) => w.filter((id3) => nextIds.has(id3) && !seen.has(id3) && (seen.add(id3), true))).filter((w) => w.length > 0);
    for (const p of next.participants) {
      if (!seen.has(p.participant_id)) next.proposed_schedule.waves.push([p.participant_id]);
    }
  }
  delete next.proposal_hash;
  next.proposal_hash = selfReferentialHash(
    next,
    "proposal_hash"
  );
  const lost_obligations = [];
  for (const ob of next.obligations ?? []) {
    const owners = ob.disposition?.owners ?? [];
    const stillOwned = owners.some((o) => nextIds.has(o));
    const excluded = ob.disposition?.exclusion !== void 0;
    if (!stillOwned && !excluded) lost_obligations.push(ob.obligation_id);
  }
  const verdict = validateProposal(next);
  restructure_decision.resulting_proposal = {
    version: next.proposal_version,
    hash: next.proposal_hash
  };
  const restamped = { ...restructure_decision };
  delete restamped["decision_hash"];
  restructure_decision.decision_hash = selfReferentialHash(restamped, "decision_hash");
  return {
    new_proposal: next,
    restructure_decision,
    new_decision_state: "pending",
    lost_obligations,
    coverage_reasons: verdict.reasons
  };
}
function writeDecision(cwd, decision, opts = {}) {
  const verdict = validateDecision(decision);
  if (!verdict.valid) {
    throw new Error(
      `writeDecision: refusing to persist an invalid guild.team_decision.v1 \u2014 ${verdict.reasons.join("; ")}`
    );
  }
  const filename = `${decision.phase}.decision.${decision.decision_hash.slice(0, 12)}.yaml`;
  return writeRunArtifact(cwd, decision.run_id, "team-plan", filename, canonicalYaml(decision), {
    guildDir: opts.guildDir,
    immutable: true
  });
}
provideTeamApprovalPort({ validateProposal, dispatchGate: (proposal, decision) => dispatchGate(proposal, decision) });

// src/domains/teams/compose/team-decision-surface.ts
var fs33 = __toESM(require("fs"));
var path48 = __toESM(require("path"));
init_state();
init_kernel();

// src/domains/teams/compose/team-schedule.ts
init_kernel();
var TEAM_SCHEDULE_SCHEMA = "guild.team_schedule.v1";
function validateScheduleSets(proposal, schedule, decision) {
  const errors = [];
  const p = proposal;
  const proposalVerdict = validateProposal(proposal);
  if (!proposalVerdict.valid) {
    return {
      valid: false,
      reason: `proposal is not a valid guild.team_proposal.v2 \u2014 ${proposalVerdict.reasons.join("; ")}`
    };
  }
  if (schedule === null || typeof schedule !== "object" || Array.isArray(schedule)) {
    return { valid: false, reason: "schedule must be a plain object" };
  }
  if (schedule.schema_version !== TEAM_SCHEDULE_SCHEMA) {
    return { valid: false, reason: `schedule schema_version must be ${TEAM_SCHEDULE_SCHEMA}` };
  }
  if (schedule.run_id !== p.run_id || schedule.phase !== p.phase) {
    return {
      valid: false,
      reason: "schedule run_id/phase do not bind the proposal's run_id/phase \u2014 fails closed"
    };
  }
  const recomputedProposalHash = proposalHashOf(proposal);
  if (!isSha256Hex(schedule.proposal_hash) || schedule.proposal_hash !== recomputedProposalHash) {
    return {
      valid: false,
      reason: "schedule.proposal_hash does not equal the \xA71 hash recomputed from the proposal \u2014 the schedule is not bound to this approved proposal; fails closed"
    };
  }
  const decisionVerdict = validateDecision(decision);
  if (!decisionVerdict.valid) {
    return {
      valid: false,
      reason: `decision is not a valid guild.team_decision.v1 \u2014 ${decisionVerdict.reasons.join("; ")}`
    };
  }
  if (decision.decision !== "approve") {
    return { valid: false, reason: "the bound decision is not an approve \u2014 fails closed" };
  }
  if (decision.run_id !== p.run_id || decision.phase !== p.phase || decision.proposal_hash !== recomputedProposalHash) {
    return {
      valid: false,
      reason: "the decision does not bind this proposal (run/phase/proposal_hash mismatch) \u2014 fails closed"
    };
  }
  if (!isSha256Hex(schedule.decision_hash) || schedule.decision_hash !== decision.decision_hash) {
    return {
      valid: false,
      reason: "schedule.decision_hash does not equal the verified approve decision's decision_hash \u2014 the schedule is not approval-bound; fails closed"
    };
  }
  const approved = new Set((p.participants ?? []).map((x) => x.participant_id));
  const terminalIds = schedule.terminal_outcomes.map((t) => t.participant_id);
  if (new Set(terminalIds).size !== terminalIds.length) {
    errors.push(
      "exactly-one violated: a participant id carries more than one terminal outcome (a retry is a new attempt on the same id, never a duplicate outcome)"
    );
  }
  const terminalKey = [...new Set(terminalIds)].sort().join();
  const approvedKey = [...approved].sort().join();
  if (terminalKey !== approvedKey) {
    errors.push(
      "terminal-outcome id set != approved participant set (omission is never removal; every approved id must reach exactly one terminal outcome)"
    );
  }
  const removed = /* @__PURE__ */ new Set();
  for (const t of schedule.terminal_outcomes) {
    if (t.outcome === "explicitly_removed_by_new_decision") {
      if (!/^[0-9a-f]{64}$/.test(t.via_decision_hash ?? "")) {
        errors.push(
          `removal of "${t.participant_id}" without citing the new decision hash \u2014 user-approved removal exists only via a new proposal+decision cycle`
        );
      }
      removed.add(t.participant_id);
    }
  }
  const expectedKey = [...approved].filter((id3) => !removed.has(id3)).sort().join();
  const waveUnion = schedule.base_waves.flat();
  if (new Set(waveUnion).size !== waveUnion.length) {
    errors.push("a participant id appears in more than one base wave (each approved id exactly once)");
  }
  if ([...new Set(waveUnion)].sort().join() !== expectedKey) {
    errors.push(
      "base-wave union != approved participant set (an unapproved or omitted id breaks \xA75 set equality)"
    );
  }
  const receiptKey = [...new Set(schedule.dispatch_receipts.map((r) => r.participant_id))].sort().join();
  if (receiptKey !== expectedKey) {
    errors.push(
      "dispatch-receipt id set != approved participant set (an unapproved or omitted id breaks \xA75 set equality)"
    );
  }
  return { valid: errors.length === 0, reason: errors.length ? errors.join("; ") : null };
}

// src/domains/teams/compose/team-decision-surface.ts
var DECISION_VOCABULARY = Object.freeze([
  "approve",
  "add",
  "remove",
  "substitute",
  "edit_dependencies",
  "restructure"
]);
function realTrailFs() {
  return {
    readdir: (dir) => fs33.existsSync(dir) ? fs33.readdirSync(dir).sort() : [],
    readFile: (p) => fs33.existsSync(p) ? fs33.readFileSync(p, "utf8") : null
  };
}
function teamPlanDir(cwd, runId, guildDir = GUILD_DIR_NAME) {
  return path48.join(cwd, guildDir, "runs", runId, "team-plan");
}
function loadPersistedDecisions(cwd, runId, phase, opts = {}) {
  const f = opts.fs ?? realTrailFs();
  const dir = teamPlanDir(cwd, runId, opts.guildDir ?? GUILD_DIR_NAME);
  const prefix = phase + ".decision.";
  const out = [];
  for (const name of f.readdir(dir)) {
    if (!name.startsWith(prefix) || !name.endsWith(".yaml")) continue;
    const p = path48.join(dir, name);
    const raw = f.readFile(p);
    if (raw === null) continue;
    let parsed;
    try {
      parsed = parseYaml(raw);
    } catch (err) {
      out.push({
        source_path: p,
        decision: null,
        valid: false,
        reasons: ["unparseable YAML: " + err.message]
      });
      continue;
    }
    const verdict = validateDecision(parsed);
    out.push({
      source_path: p,
      decision: parsed,
      valid: verdict.valid,
      reasons: verdict.reasons
    });
  }
  return out;
}
function kindCoverage(participants) {
  const KNOWN = /* @__PURE__ */ new Set([
    "worker",
    "advisor",
    "challenger",
    "reviewer_local",
    "reviewer_cross_host"
  ]);
  const counts = /* @__PURE__ */ new Map();
  for (const p of participants) {
    const k = String(p?.participation_kind ?? "unknown");
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(([participation_kind, participants2]) => ({
    participation_kind,
    participants: participants2,
    gated: KNOWN.has(participation_kind)
  }));
}
function preDispatchGate(proposal, decisions) {
  const considered = [];
  const proposalVerdict = validateProposal(proposal);
  if (!proposalVerdict.valid) {
    return {
      allowed: false,
      refusal: "invalid_proposal",
      reason: "proposal is not a valid guild.team_proposal.v2 - dispatch refused (fails closed): " + proposalVerdict.reasons.join("; "),
      approved_by: null,
      considered,
      kind_coverage: []
    };
  }
  const p = proposal;
  const kind_coverage = kindCoverage(p.participants ?? []);
  const gap = kind_coverage.find((k) => !k.gated);
  if (gap) {
    return {
      allowed: false,
      refusal: "kind_coverage_gap",
      reason: 'participation_kind "' + gap.participation_kind + '" is outside the frozen \xA73 enum (' + gap.participants + " participant(s)) - advisors, challengers and reviewer slots pass through the same approval gate and an unrecognized kind is never exempt; fails closed",
      approved_by: null,
      considered,
      kind_coverage
    };
  }
  if (decisions.length === 0) {
    return {
      allowed: false,
      refusal: "no_persisted_decision",
      reason: "no persisted guild.team_decision.v1 for this run/phase - dispatch refused. Guild never auto-approves: present the proposal and record the user's answer first.",
      approved_by: null,
      considered,
      kind_coverage
    };
  }
  const currentHash = proposalHashOf(proposal);
  const invalid2 = [];
  const current = [];
  let sawNonApprove = false;
  let sawMismatch = false;
  for (const candidate of decisions) {
    if (!candidate.valid) {
      invalid2.push(candidate);
      considered.push({
        source_path: candidate.source_path,
        verdict: "INVALID artifact - " + candidate.reasons.join("; ")
      });
      continue;
    }
    if (candidate.decision?.proposal_hash === currentHash) {
      current.push(candidate);
      considered.push({
        source_path: candidate.source_path,
        verdict: 'binds the current proposal hash as a "' + candidate.decision.decision + '" decision'
      });
    } else {
      considered.push({
        source_path: candidate.source_path,
        verdict: "binds a DIFFERENT proposal hash (earlier version in this trail) - authorizes nothing"
      });
    }
    if (candidate.decision?.decision !== "approve") sawNonApprove = true;
    else sawMismatch = true;
  }
  if (invalid2.length > 0) {
    return {
      allowed: false,
      refusal: "invalid_decision_artifact",
      reason: invalid2.length + " artifact(s) in this run/phase decision trail are invalid (" + invalid2.map((c) => c.source_path).join(", ") + ") - the WHOLE trail fails closed. A valid approve elsewhere in the trail does not excuse a corrupt or tampered decision file; repair or remove it and re-approve.",
      approved_by: null,
      considered,
      kind_coverage
    };
  }
  if (current.length > 1) {
    return {
      allowed: false,
      refusal: "conflicting_decisions",
      reason: current.length + " decisions bind the same proposal hash (" + current.map((c) => c.decision.decision).join(", ") + ") - \xA71 permits exactly ONE decision per proposal hash. A trail this ambiguous never authorizes dispatch; the user must resolve it and re-approve.",
      approved_by: null,
      considered,
      kind_coverage
    };
  }
  if (current.length === 1) {
    const sole = current[0];
    const gate = dispatchGate(proposal, sole.decision);
    if (gate.allowed) {
      return {
        allowed: true,
        refusal: null,
        reason: gate.reason,
        approved_by: {
          source_path: sole.source_path,
          decision_hash: sole.decision.decision_hash
        },
        considered,
        kind_coverage
      };
    }
    return {
      allowed: false,
      refusal: sole.decision.decision === "approve" ? "stale_or_hash_mismatch" : "not_an_approve",
      reason: "the sole decision bound to this proposal does not authorize dispatch - " + gate.reason,
      approved_by: null,
      considered,
      kind_coverage
    };
  }
  const refusal = sawMismatch ? "stale_or_hash_mismatch" : sawNonApprove ? "not_an_approve" : "no_persisted_decision";
  return {
    allowed: false,
    refusal,
    reason: "no persisted decision binds this proposal's recomputed hash - dispatch refused (fails closed). A stale or hash-mismatched decision requires renewed user approval.",
    approved_by: null,
    considered,
    kind_coverage
  };
}
var CAP_KEYS = [
  "cap",
  "capped",
  "dropped_roles",
  "max_participants",
  "max_team_size",
  "team_size",
  "size_limit",
  "truncated"
];
function scanCapReintroduction(value, trail = [], out = []) {
  if (Array.isArray(value)) {
    value.forEach((v, i) => scanCapReintroduction(v, [...trail, String(i)], out));
    return out;
  }
  if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (CAP_KEYS.includes(k)) out.push([...trail, k].join("."));
      scanCapReintroduction(v, [...trail, k], out);
    }
  }
  return out;
}
function idsOf(p) {
  return new Set((p.participants ?? []).map((x) => x.participant_id));
}
function citedIds(edits) {
  const added = /* @__PURE__ */ new Set();
  const removed = /* @__PURE__ */ new Set();
  for (const e of edits) {
    const edit = e;
    if (edit["add"]) added.add(String(edit["add"].participant?.participant_id));
    else if (edit["remove"]) removed.add(String(edit["remove"].participant_id));
    else if (edit["substitute"]) {
      removed.add(String(edit["substitute"].participant_id));
      added.add(String(edit["substitute"].participant?.participant_id));
    }
  }
  return { added, removed };
}
function planRestructure(proposal, input) {
  const edits = input.restructure_edits ?? [];
  const parent = proposal;
  const parentIds = idsOf(parent);
  const no_op_edits = [];
  edits.forEach((e, i) => {
    const edit = e;
    if (edit["add"] && parentIds.has(String(edit["add"].participant?.participant_id))) {
      no_op_edits.push(
        "edits[" + i + "] add " + edit["add"].participant?.participant_id + ": already present"
      );
    } else if (edit["remove"] && !parentIds.has(String(edit["remove"].participant_id))) {
      no_op_edits.push(
        "edits[" + i + "] remove " + edit["remove"].participant_id + ": not in the roster"
      );
    } else if (edit["substitute"] && !parentIds.has(String(edit["substitute"].participant_id))) {
      no_op_edits.push(
        "edits[" + i + "] substitute " + edit["substitute"].participant_id + ": not in the roster"
      );
    } else if (edit["edit_dependencies"] && !parentIds.has(String(edit["edit_dependencies"].participant_id))) {
      no_op_edits.push(
        "edits[" + i + "] edit_dependencies " + edit["edit_dependencies"].participant_id + ": not in the roster"
      );
    }
  });
  if (edits.length === 0) {
    return convergedPlan(parent, ["no edits supplied - nothing to apply"]);
  }
  const result2 = applyRestructure(proposal, input);
  if (contentEquivalent(parent, result2.new_proposal)) {
    return convergedPlan(
      parent,
      no_op_edits.length > 0 ? no_op_edits : ["all edits were already satisfied by the parent proposal"]
    );
  }
  const nextIds = idsOf(result2.new_proposal);
  const cited = citedIds(edits);
  const uncited_roster_delta = [];
  for (const id3 of parentIds) {
    if (!nextIds.has(id3) && !cited.removed.has(id3)) {
      uncited_roster_delta.push('removed "' + id3 + '" without a citing remove/substitute edit');
    }
  }
  for (const id3 of nextIds) {
    if (!parentIds.has(id3) && !cited.added.has(id3)) {
      uncited_roster_delta.push('added "' + id3 + '" without a citing add/substitute edit');
    }
  }
  const cap_reintroduction = scanCapReintroduction(result2.new_proposal);
  return {
    result: result2,
    converged: false,
    proposal: result2.new_proposal,
    no_op_edits,
    uncited_roster_delta,
    cap_reintroduction,
    valid: uncited_roster_delta.length === 0 && result2.coverage_reasons.length === 0 && cap_reintroduction.length === 0,
    reasons: result2.coverage_reasons
  };
}
var ITERATION_FIELDS = ["proposal_version", "parent_proposal_hash", "proposal_hash"];
function contentEquivalent(a, b) {
  const strip = (p) => {
    const copy = JSON.parse(JSON.stringify(p));
    for (const f of ITERATION_FIELDS) delete copy[f];
    return canonicalYaml(copy);
  };
  return strip(a) === strip(b);
}
function convergedPlan(parent, no_op_edits) {
  const cap_reintroduction = scanCapReintroduction(parent);
  return {
    result: null,
    converged: true,
    proposal: parent,
    no_op_edits,
    uncited_roster_delta: [],
    cap_reintroduction,
    // The parent is whatever it already was; this iteration introduced no
    // finding of its own. A cap already present in the parent still fails.
    valid: cap_reintroduction.length === 0,
    reasons: []
  };
}
function shortHash(h) {
  return typeof h === "string" && h.length >= 12 ? h.slice(0, 12) : "unknown";
}
function scopeLabel(scope) {
  return scope === null || scope === void 0 ? "unscoped" : scope.join(",") || "unscoped";
}
function buildProposalReview(input) {
  const p = input.proposal;
  const participants = p.participants ?? [];
  const obligations = p.obligations ?? [];
  const ids = new Set(participants.map((x) => x.participant_id));
  const unowned = [];
  let owned = 0;
  let excludedAccepted = 0;
  for (const ob of obligations) {
    const owners = ob.disposition?.owners ?? [];
    const hasOwner = owners.some((o) => ids.has(o));
    const exclusion = ob.disposition?.exclusion;
    if (hasOwner) owned++;
    else if (exclusion && exclusion.user_accepted === true) excludedAccepted++;
    else unowned.push(ob.obligation_id);
  }
  let edits = null;
  if (input.previous) {
    const prevIds = new Set((input.previous.participants ?? []).map((x) => x.participant_id));
    const prevById = new Map(
      (input.previous.participants ?? []).map((x) => [x.participant_id, x])
    );
    const added = [...ids].filter((id3) => !prevIds.has(id3)).sort();
    const removed = [...prevIds].filter((id3) => !ids.has(id3)).sort();
    const changed = participants.filter((x) => {
      const before = prevById.get(x.participant_id);
      return before !== void 0 && JSON.stringify(before) !== JSON.stringify(x);
    }).map((x) => x.participant_id).sort();
    edits = {
      parent_version: input.previous.proposal_version ?? 1,
      parent_hash_short: shortHash(input.previous.proposal_hash),
      added,
      removed,
      changed,
      obligations_lost: [...input.lost_obligations ?? []].sort()
    };
  }
  const gate = input.gate ?? null;
  const state = gate?.allowed ? "approved" : input.decision?.decision === "restructure" ? "restructured" : gate === null ? "pending" : "refused";
  let schedule = null;
  if (input.schedule) {
    const s = input.schedule;
    let invariants = "not checked (no approve decision supplied)";
    if (input.decision) {
      const verdict = validateScheduleSets(p, s, input.decision);
      invariants = verdict.valid ? "approved set = wave union = receipt ids = terminal ids (set equality holds)" : "VIOLATION - " + (verdict.reason ?? "unspecified");
    }
    schedule = {
      backend: s.backend,
      verified_backend_capacity: s.concurrency.verified_backend_capacity,
      selected_hint: s.concurrency.selected_hint,
      effective: s.concurrency.effective,
      clamp_diagnostic: s.concurrency.clamp_diagnostic,
      waves: s.base_waves.map((w) => [...w]),
      set_invariants: invariants
    };
  }
  return {
    schema_version: "guild.team_decision_view.v1",
    run_id: p.run_id,
    phase: p.phase,
    proposal: {
      version: p.proposal_version ?? 1,
      hash_short: shortHash(p.proposal_hash),
      parent_hash_short: p.parent_proposal_hash ? shortHash(p.parent_proposal_hash) : null,
      participant_count: participants.length,
      participants: participants.map((x) => ({
        participant_id: x.participant_id,
        participation_kind: x.participation_kind,
        role_ref: x.role_ref,
        tier: x.tier,
        purpose: x.purpose,
        backend: x.backend,
        capability_scope: scopeLabel(x.capability_scope),
        depends_on: [...x.depends_on ?? []],
        owned_obligations: [...x.owned_obligations ?? []],
        necessity_rationale: x.necessity_rationale
      })),
      excluded_roles: (p.excluded_roles ?? []).map((e) => ({ ...e }))
    },
    coverage: {
      obligations: obligations.length,
      owned,
      excluded_with_acceptance: excludedAccepted,
      unowned
    },
    edits,
    decision: {
      state,
      vocabulary: DECISION_VOCABULARY,
      approved_hash_short: gate?.approved_by ? shortHash(gate.approved_by.decision_hash) : null,
      gate_reason: gate?.reason ?? "no gate evaluated yet - the decision is pending"
    },
    schedule,
    kind_coverage: gate?.kind_coverage ?? kindCoverage(participants)
  };
}
function table(rows) {
  if (rows.length === 0) return [];
  const widths = rows[0].map((_, c) => Math.max(...rows.map((r) => (r[c] ?? "").length)));
  return rows.map((r) => r.map((cell, c) => (cell ?? "").padEnd(widths[c])).join("  ").trimEnd());
}
function renderProposalReview(view) {
  const L = [];
  L.push("guild team decision - run " + view.run_id + " | phase " + view.phase);
  L.push(
    "proposal v" + view.proposal.version + " (" + view.proposal.hash_short + ")" + (view.proposal.parent_hash_short ? " | parent " + view.proposal.parent_hash_short : "") + " | " + view.proposal.participant_count + " participants (UNCAPPED - task-derived)"
  );
  L.push("");
  L.push("PROPOSED TEAM");
  L.push(
    ...table([
      ["id", "kind", "role", "tier", "purpose", "backend", "scope", "depends_on"],
      ...view.proposal.participants.map((p) => [
        p.participant_id,
        p.participation_kind,
        p.role_ref,
        p.tier,
        p.purpose,
        p.backend,
        p.capability_scope,
        p.depends_on.join(",") || "-"
      ])
    ]).map((l) => "  " + l)
  );
  L.push("");
  L.push("NECESSITY");
  for (const p of view.proposal.participants) {
    L.push("  " + p.participant_id + ": " + p.necessity_rationale);
  }
  if (view.proposal.excluded_roles.length > 0) {
    L.push("");
    L.push("EXCLUDED ROLES");
    for (const e of view.proposal.excluded_roles) {
      L.push("  " + e.role_ref + ": " + e.why_unnecessary);
    }
  }
  L.push("");
  L.push(
    "COVERAGE  obligations=" + view.coverage.obligations + " owned=" + view.coverage.owned + " excluded-with-user-acceptance=" + view.coverage.excluded_with_acceptance + " unowned=" + view.coverage.unowned.length
  );
  if (view.coverage.unowned.length > 0) {
    L.push("  UNOWNED (invalidates the proposal): " + view.coverage.unowned.join(", "));
  }
  if (view.edits) {
    L.push("");
    L.push(
      "YOUR EDITS (vs v" + view.edits.parent_version + " " + view.edits.parent_hash_short + ")"
    );
    L.push("  added:   " + (view.edits.added.join(", ") || "-"));
    L.push("  removed: " + (view.edits.removed.join(", ") || "-"));
    L.push("  changed: " + (view.edits.changed.join(", ") || "-"));
    L.push(
      "  COVERAGE IMPACT: " + (view.edits.obligations_lost.length === 0 ? "no obligation lost its owner" : "obligations left unowned - " + view.edits.obligations_lost.join(", "))
    );
  }
  L.push("");
  L.push("GATE COVERAGE (no kind is exempt)");
  L.push(
    ...table([
      ["participation_kind", "participants", "gated"],
      ...view.kind_coverage.map((k) => [
        k.participation_kind,
        String(k.participants),
        k.gated ? "yes" : "NO"
      ])
    ]).map((l) => "  " + l)
  );
  if (view.schedule) {
    L.push("");
    L.push(
      "BACKEND SCHEDULE  backend=" + view.schedule.backend + " verified_capacity=" + view.schedule.verified_backend_capacity + " hint=" + (view.schedule.selected_hint === null ? "none" : view.schedule.selected_hint) + " effective=" + view.schedule.effective
    );
    if (view.schedule.clamp_diagnostic) L.push("  clamp: " + view.schedule.clamp_diagnostic);
    view.schedule.waves.forEach((w, i) => L.push("  wave " + (i + 1) + ": " + w.join(", ")));
    L.push("  invariants: " + view.schedule.set_invariants);
    L.push("  (capacity shapes WAVES, never the roster - Guild never drops a specialist)");
  }
  L.push("");
  L.push("DECISION  state=" + view.decision.state);
  L.push("  gate: " + view.decision.gate_reason);
  if (view.decision.approved_hash_short) {
    L.push("  authorized by decision " + view.decision.approved_hash_short);
  }
  L.push("  your options: " + view.decision.vocabulary.join(" | "));
  L.push(
    "  approve is a USER act - Guild never auto-approves, and an agent identity can never decide."
  );
  return L.join("\n") + "\n";
}
function renderRestructurePlan(plan2) {
  const L = [];
  if (plan2.result === null) {
    L.push(
      "restructure CONVERGED - proposal v" + (plan2.proposal.proposal_version ?? 1) + " (" + shortHash(plan2.proposal.proposal_hash) + ") is UNCHANGED; no new version, hash or decision was minted"
    );
    L.push("  idempotence: every edit was already satisfied by the current proposal -");
    for (const n of plan2.no_op_edits) L.push("    " + n);
    if (plan2.cap_reintroduction.length > 0) {
      L.push("  CAP PRESENT IN THE CURRENT PROPOSAL (fails closed): " + plan2.cap_reintroduction.join(", "));
    }
    L.push("  decision state: unchanged (the current proposal keeps whatever decision it had)");
    return L.join("\n") + "\n";
  }
  const np = plan2.result.new_proposal;
  L.push(
    "restructure -> proposal v" + np.proposal_version + " (" + shortHash(np.proposal_hash) + ") parent " + shortHash(np.parent_proposal_hash)
  );
  L.push("  decision state: " + plan2.result.new_decision_state + " (a NEW user decision is required)");
  if (plan2.no_op_edits.length > 0) {
    L.push("  idempotence: these edits were already satisfied by the parent -");
    for (const n of plan2.no_op_edits) L.push("    " + n);
  }
  L.push(
    "  coverage impact: " + (plan2.result.lost_obligations.length === 0 ? "no obligation lost its owner" : "LOST OWNERS - " + plan2.result.lost_obligations.join(", "))
  );
  if (plan2.uncited_roster_delta.length > 0) {
    L.push("  ROSTER INTEGRITY VIOLATION (fails closed):");
    for (const d of plan2.uncited_roster_delta) L.push("    " + d);
  }
  if (plan2.cap_reintroduction.length > 0) {
    L.push("  CAP REINTRODUCED (fails closed): " + plan2.cap_reintroduction.join(", "));
  }
  if (plan2.reasons.length > 0) {
    L.push("  structural findings: " + plan2.reasons.join("; "));
  }
  return L.join("\n") + "\n";
}

// src/domains/teams/compose/dispatch-approval.ts
init_state();

// src/domains/teams/templates/template-schema.ts
init_kernel();
var TEMPLATE_SCHEMA_VERSION = "guild.template.v1";
var TEMPLATE_V1_EXAMPLE = deepFreeze({
  schema_version: TEMPLATE_SCHEMA_VERSION,
  id: "cli-tool",
  specialists: ["architect", "backend", "qa", "doc-writer"],
  context_questions: [
    "What is the primary command the tool exposes?",
    "Who runs it \u2014 humans at a terminal, CI, or both?"
  ],
  artifact_skeletons: {
    explore: {
      assumptions: ["users live in the terminal", "the tool ships as a single binary"],
      evidence_needs: ["how many target users prefer a CLI over a GUI"],
      comparables: ["ripgrep", "fd", "gh"],
      risks: ["discoverability is lower than a GUI"],
      recommended_next_step: "draft the command surface and run a 5-user dry-run"
    },
    define: {
      acceptance_criteria: [
        { id: "AC-1", text: "The tool runs the primary command with zero config." },
        { id: "AC-2", text: "`--help` documents every flag." }
      ],
      user_stories: ["As an operator, I run one command and get the result on stdout."],
      non_goals: ["No GUI in the first release."],
      risks: ["flag surface grows unbounded"],
      affected_surfaces: ["the CLI entrypoint", "argument parsing"],
      test_implications: ["a golden-output test per subcommand"]
    }
  },
  default_checks: ["unit tests green", "`--help` snapshot matches"],
  docs_expectations: ["a README with a quickstart", "a man-page / `--help` reference"],
  release_gates: ["all tests pass", "changelog entry written"]
});

// src/runtime/cli/team-decide.ts
init_state();
init_kernel();
init_state();
var USAGE = [
  "usage: team-decide.ts <review|restructure|gate|persist|record|bind> [flags]",
  "  review      --proposal <f> [--previous <f>] [--schedule <f>] [--decision <f>] [--json]",
  "  restructure --proposal <f> --edits <f.json> --decided-by <actor> --channel <c> [--json]",
  "  gate        --proposal <f> --cwd <root> [--run-id <id>] [--phase <p>] [--json]",
  "  persist     --proposal <f> --cwd <root> [--json]",
  "  record      --proposal <f> --cwd <root> --decision <approve|reject> --decided-by <actor>",
  "              --channel <c> [--decided-at <rfc3339>] [--json]",
  "  bind        --cwd <root> --phase <p> --class <c> --source-id <id> --workflow-id <id>",
  "              --component <id>@<version> --proposal <rel> --plan <rel> --qa-policy <rel>"
].join("\n");
function parseFlags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) return { error: "unexpected positional argument: " + a };
    const eq = a.indexOf("=");
    const key = (eq === -1 ? a.slice(2) : a.slice(2, eq)).replace(/-/g, "_");
    if (eq !== -1) out[key] = a.slice(eq + 1);
    else if (a === "--json") out[key] = true;
    else if (argv[i + 1] !== void 0 && !argv[i + 1].startsWith("--")) out[key] = argv[++i];
    else out[key] = true;
  }
  return out;
}
function readArtifact(p) {
  if (typeof p !== "string" || p.length === 0) throw new Error("missing file argument");
  const abs = path49.resolve(p);
  const raw = fs34.readFileSync(abs, "utf8");
  return abs.endsWith(".json") ? JSON.parse(raw) : parseYaml(raw);
}
function main(argv = process.argv.slice(2)) {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const verb = argv[0];
  const parsed = parseFlags(argv.slice(1));
  if ("error" in parsed) {
    process.stderr.write(parsed.error + "\n" + USAGE + "\n");
    return 1;
  }
  const f = parsed;
  const json = f["json"] === true;
  try {
    if (verb === "review") {
      const proposal = readArtifact(f["proposal"]);
      const previous = f["previous"] ? readArtifact(f["previous"]) : null;
      const schedule = f["schedule"] ? readArtifact(f["schedule"]) : null;
      const decision = f["decision"] ? readArtifact(f["decision"]) : null;
      const view = buildProposalReview({ proposal, previous, schedule, decision });
      process.stdout.write(json ? JSON.stringify(view, null, 2) + "\n" : renderProposalReview(view));
      return 0;
    }
    if (verb === "restructure") {
      const proposal = readArtifact(f["proposal"]);
      const edits = readArtifact(f["edits"]);
      if (!Array.isArray(edits)) {
        process.stderr.write("--edits must be a JSON array of restructure edits\n");
        return 1;
      }
      const decidedBy = f["decided_by"];
      const channel = f["channel"];
      if (typeof decidedBy !== "string" || typeof channel !== "string") {
        process.stderr.write(
          "--decided-by and --channel are required: a restructure is a USER act and is recorded with its confirmation provenance\n"
        );
        return 1;
      }
      const [actorKind, actorId] = decidedBy.split(":");
      const actor = actorId === void 0 ? { kind: actorKind } : { kind: actorKind, id: actorId };
      const plan2 = planRestructure(proposal, {
        decision: "restructure",
        restructure_edits: edits,
        decided_by: actor,
        decision_channel: channel
      });
      process.stdout.write(
        json ? JSON.stringify(
          {
            converged: plan2.converged,
            proposal: plan2.proposal,
            new_proposal: plan2.result?.new_proposal ?? null,
            restructure_decision: plan2.result?.restructure_decision ?? null,
            new_decision_state: plan2.result?.new_decision_state ?? null,
            lost_obligations: plan2.result?.lost_obligations ?? [],
            no_op_edits: plan2.no_op_edits,
            uncited_roster_delta: plan2.uncited_roster_delta,
            cap_reintroduction: plan2.cap_reintroduction,
            valid: plan2.valid
          },
          null,
          2
        ) + "\n" : renderRestructurePlan(plan2) + renderProposalReview(
          buildProposalReview({
            proposal: plan2.proposal,
            previous: plan2.converged ? null : proposal,
            lost_obligations: plan2.result?.lost_obligations ?? []
          })
        )
      );
      return plan2.valid ? 0 : 3;
    }
    if (verb === "gate") {
      const proposal = readArtifact(f["proposal"]);
      const cwd = typeof f["cwd"] === "string" ? path49.resolve(f["cwd"]) : process.cwd();
      const runId = typeof f["run_id"] === "string" ? f["run_id"] : proposal.run_id;
      const phase = typeof f["phase"] === "string" ? f["phase"] : proposal.phase;
      const decisions = loadPersistedDecisions(cwd, runId, phase);
      const verdict = preDispatchGate(proposal, decisions);
      const view = buildProposalReview({ proposal, gate: verdict });
      process.stdout.write(
        json ? JSON.stringify({ verdict, view }, null, 2) + "\n" : renderProposalReview(view) + "\nTRAIL (" + decisions.length + " persisted decision artifact(s) considered)\n" + verdict.considered.map((c) => "  " + c.source_path + ": " + c.verdict).join("\n") + "\n"
      );
      if (!verdict.allowed) {
        process.stderr.write(
          "DISPATCH BLOCKED (" + verdict.refusal + "): " + verdict.reason + "\n"
        );
        return 3;
      }
      return 0;
    }
    if (verb === "persist") {
      const proposal = readArtifact(f["proposal"]);
      const cwd = typeof f["cwd"] === "string" ? path49.resolve(f["cwd"]) : process.cwd();
      const written = writeProposal(cwd, proposal);
      process.stdout.write(
        json ? JSON.stringify({ proposal_path: written, proposal_hash: proposal.proposal_hash }, null, 2) + "\n" : "persisted proposal: " + written + "\n"
      );
      return 0;
    }
    if (verb === "record") {
      const proposal = readArtifact(f["proposal"]);
      const cwd = typeof f["cwd"] === "string" ? path49.resolve(f["cwd"]) : process.cwd();
      const decision = f["decision"];
      const decidedBy = f["decided_by"];
      const channel = f["channel"];
      if (typeof decision !== "string" || typeof decidedBy !== "string" || typeof channel !== "string") {
        process.stderr.write(
          "--decision, --decided-by and --channel are required: a team decision is a USER act and is recorded with its confirmation provenance\n"
        );
        return 1;
      }
      const [actorKind, actorId] = decidedBy.split(":");
      const actor = actorId === void 0 ? { kind: actorKind } : { kind: actorKind, id: actorId };
      const built = recordDecision2(proposal, {
        decision,
        decided_by: actor,
        decision_channel: channel,
        ...typeof f["decided_at"] === "string" ? { decided_at: f["decided_at"] } : {}
      });
      const written = writeDecision(cwd, built);
      let gate = null;
      try {
        gate = recordTeamApproval(cwd, built.run_id, built.phase);
      } catch (err) {
        process.stderr.write(`warn: d5@${built.phase} not recorded: ${err instanceof Error ? err.message : String(err)}
`);
      }
      process.stdout.write(
        json ? JSON.stringify({ decision_path: written, decision: built, gate }, null, 2) + "\n" : "recorded " + built.decision + " by " + built.decided_by + "\npersisted decision: " + written + "\n"
      );
      return 0;
    }
    if (verb === "bind") {
      const need = ["phase", "class", "source_id", "workflow_id", "component", "proposal", "plan", "qa_policy"];
      const missing = need.filter((k) => typeof f[k] !== "string");
      const ref = typeof f["component"] === "string" ? /^([^@]+)@([^@]+)$/.exec(f["component"]) : null;
      if (missing.length || !ref) {
        process.stderr.write(
          (missing.length ? "missing --" + missing.join(", --").replace(/_/g, "-") : "--component must be <id>@<version>") + "\n" + USAGE + "\n"
        );
        return 1;
      }
      const cwd = typeof f["cwd"] === "string" ? path49.resolve(f["cwd"]) : process.cwd();
      const refused = (violations) => {
        process.stderr.write("BIND REFUSED:\n" + violations.map((v) => "  " + v.rule + ": " + v.detail).join("\n") + "\n");
        return 3;
      };
      const loaded = loadPhaseCompositionInputs({ root: cwd, proposal: f["proposal"], plan: f["plan"], qa_policy: f["qa_policy"] });
      if (!loaded.ok) return refused(loaded.violations);
      const storage = createGuildStorage(cwd, { activeRoot: cwd, profile: "standalone" });
      const compDir = storage.definition(COMPONENT_DEFINITION_SEGMENT);
      const escapes2 = [];
      const relDir = path49.relative(cwd, compDir);
      const dirCheck = checkContained(cwd, relDir);
      if (isRefused(dirCheck)) escapes2.push({ rule: "path-not-contained", detail: `${relDir} [${dirCheck.code}]` });
      else if (fs34.existsSync(compDir)) {
        for (const name of fs34.readdirSync(compDir).filter((n) => /\.ya?ml$/.test(n))) {
          const c = checkContained(cwd, path49.join(relDir, name), { policy: "physical", requireRegularFileLeaf: true });
          if (isRefused(c)) escapes2.push({ rule: "path-not-contained", detail: `${path49.join(relDir, name)} [${c.code}]` });
        }
      }
      if (escapes2.length) return refused(escapes2);
      const reg = loadComponentRegistry({ cwd, storage });
      if (!reg.ok) return refused(reg.violations);
      const b = phaseBinding(reg.registry, {
        phase: f["phase"],
        class: f["class"],
        workflow: { source_id: f["source_id"], id: f["workflow_id"] },
        root: { id: ref[1], version: ref[2] },
        proposal: loaded.proposal,
        plan: loaded.plan,
        qa_policy: loaded.qa_policy
      });
      if (!b.ok) return refused(b.violations);
      const stamped = { ...loaded.proposal, plan_ref: b.plan_ref, provenance: b.provenance };
      stamped.proposal_hash = proposalHashOf(stamped);
      process.stdout.write(JSON.stringify({ plan_ref: b.plan_ref, provenance: b.provenance, proposal: stamped }, null, 2) + "\n");
      return 0;
    }
    process.stderr.write("unknown sub-verb: " + String(verb) + "\n" + USAGE + "\n");
    return 1;
  } catch (err) {
    process.stderr.write(String(err instanceof Error ? err.message : err) + "\n");
    return 2;
  }
}
if (require.main === module) {
  process.exit(main());
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  main
});
