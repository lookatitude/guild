/**
 * src/runtime/installer/receipts.ts — install receipt version 2.
 *
 * A receipt is keyed by host, scope and canonical install root. It lists every
 * entry Guild created or modified, with its before and after value and a hash,
 * and the hook and MCP registrations the installed package carries. User-scope
 * receipts live under the user's Guild folder; project-scope receipts live
 * inside the project.
 *
 * Version 1 receipts (one file per host, no entry list) are migrated as a
 * native plugin install with no direct writes and an unknown registration set.
 *
 * The package-local copy (guild-install-receipt.json) stays version 1: it is
 * what guild-run self-update and the update-check hook read inside a package.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { canonicalizeRealPath } from "../../domains/kernel";
import { durableGuildDir } from "../../domains/state";
import { homeDir, type Env } from "./platform";
import { sha256 } from "./shared-config";

export const RECEIPT_V1 = "guild.install_receipt.v1";
export const RECEIPT_V2 = "guild.install_receipt.v2";
export const PACKAGE_RECEIPT_BASENAME = "guild-install-receipt.json";

export type Scope = "user" | "project";
export type HostStatus = "installed" | "failed_rolled_back" | "failed_left_for_retry";

export interface ReceiptEntry {
  /** host-plugin: a plugin the host manages; package-dir: a folder Guild copied; owned-file / json-key: direct writes. */
  kind: "host-plugin" | "package-dir" | "owned-file" | "json-key";
  target: string;
  file?: string;
  keyPath?: string[];
  before: unknown;
  after: unknown;
  hash: string | null;
}

export interface ReceiptV2 {
  schema_version: typeof RECEIPT_V2;
  host: string;
  scope: Scope;
  install_root: string;
  channel: "stable" | "beta";
  ref: string;
  commit: string | null;
  version: string;
  installed_at: string;
  status: HostStatus;
  method: string;
  package_dir: string | null;
  entries: ReceiptEntry[];
  /** "hook:<Event>" / "mcp:<name>"; null when unknown (a migrated version 1 receipt). */
  registrations: string[] | null;
  migrated_from?: typeof RECEIPT_V1;
}

export function userReceiptsDir(env: Env): string {
  return env["GUILD_RECEIPTS_DIR"] || path.join(durableGuildDir(homeDir(env)), "receipts");
}

export function projectReceiptsDir(projectRoot: string): string {
  return path.join(durableGuildDir(projectRoot), "receipts");
}

export function installRoot(scope: Scope, env: Env, projectRoot: string): string {
  return canonicalizeRealPath(scope === "user" ? homeDir(env) : projectRoot);
}

export function receiptsDirFor(scope: Scope, env: Env, projectRoot: string): string {
  return scope === "user" ? userReceiptsDir(env) : projectReceiptsDir(projectRoot);
}

export function receiptFileName(host: string, scope: Scope, root: string): string {
  return `${host}.${scope}.${sha256(root).slice(7, 19)}.json`;
}

export function writeReceipt(dir: string, r: ReceiptV2): string {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, receiptFileName(r.host, r.scope, r.install_root));
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(r, null, 2) + "\n");
  fs.renameSync(tmp, file);
  return file;
}

export function removeReceipt(dir: string, r: ReceiptV2): void {
  fs.rmSync(path.join(dir, receiptFileName(r.host, r.scope, r.install_root)), { force: true });
}

interface ReceiptV1 {
  schema_version: typeof RECEIPT_V1;
  host: string;
  channel?: string;
  ref?: string;
  commit?: string | null;
  version?: string;
  installed_at?: string;
}

export function migrateV1(v1: ReceiptV1, root: string): ReceiptV2 {
  return {
    schema_version: RECEIPT_V2,
    host: v1.host,
    scope: "user",
    install_root: root,
    channel: v1.channel === "beta" ? "beta" : "stable",
    ref: v1.ref ?? (v1.channel === "beta" ? "next" : "main"),
    commit: v1.commit ?? null,
    version: v1.version ?? "unknown",
    installed_at: v1.installed_at ?? "unknown",
    status: "installed",
    method: "native plugin install, no direct writes",
    package_dir: null,
    entries: [],
    registrations: null,
    migrated_from: RECEIPT_V1,
  };
}

export interface LoadedReceipt {
  receipt: ReceiptV2;
  /** The version 1 file this came from, when it still needs rewriting. */
  v1File: string | null;
}

/** Every receipt in a folder. Version 1 files are migrated in memory; `persistMigration` rewrites them. */
export function loadReceipts(dir: string, scope: Scope, root: string): LoadedReceipt[] {
  let names: string[];
  try {
    names = fs.readdirSync(dir).filter((n) => n.endsWith(".json")).sort();
  } catch {
    return [];
  }
  const out: LoadedReceipt[] = [];
  for (const name of names) {
    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
    } catch {
      continue;
    }
    const r = raw as { schema_version?: string; host?: string; scope?: string; install_root?: string };
    if (typeof r.host !== "string") continue;
    if (r.schema_version === RECEIPT_V2 && r.scope === scope) {
      out.push({ receipt: raw as ReceiptV2, v1File: null });
    } else if (r.schema_version === RECEIPT_V1 && scope === "user") {
      out.push({ receipt: migrateV1(raw as ReceiptV1, root), v1File: path.join(dir, name) });
    }
  }
  return out;
}

export function persistMigration(dir: string, loaded: LoadedReceipt): void {
  if (!loaded.v1File) return;
  writeReceipt(dir, loaded.receipt);
  fs.rmSync(loaded.v1File, { force: true });
  loaded.v1File = null;
}

/** The package-local version 1 marker self-update reads. */
export function writePackageReceipt(pkgDir: string, r: ReceiptV2): string {
  const file = path.join(pkgDir, PACKAGE_RECEIPT_BASENAME);
  const v1 = {
    schema_version: RECEIPT_V1,
    host: r.host,
    channel: r.channel,
    ref: r.ref,
    commit: r.commit,
    version: r.version,
    installed_at: r.installed_at,
  };
  fs.writeFileSync(file, JSON.stringify(v1, null, 2) + "\n");
  return file;
}
