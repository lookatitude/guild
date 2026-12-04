/**
 * src/runtime/installer/guild-installer.ts — process entry for the installer.
 * Compiled to installer/dist/guild-installer.js; install.sh and install.ps1 run it
 * under Bun, or Node 22.13 or later.
 *
 * Usage: node installer/dist/guild-installer.js [--dry-run] [--host H | --hosts A,B] [--yes]
 *        [--project] [--channel stable|beta] [--update | --uninstall] [--dist DIR]
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { runInstaller } from "./core";

function readLine(): string {
  const buf = Buffer.alloc(1);
  let line = "";
  for (;;) {
    let n = 0;
    try {
      n = fs.readSync(0, buf, 0, 1, null);
    } catch {
      break;
    }
    if (n === 0) break;
    const c = buf.toString("utf8");
    if (c === "\n") break;
    line += c;
  }
  return line;
}

process.exitCode = runInstaller({
  argv: process.argv.slice(2),
  env: process.env,
  cwd: process.cwd(),
  sourceRoot: path.resolve(__dirname, "..", ".."),
  io: {
    out: (s) => process.stdout.write(s),
    err: (s) => process.stderr.write(s),
    isTTY: !!process.stdin.isTTY,
    readLine,
  },
});
