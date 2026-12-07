#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/classify-intake.ts — the classify-intake CLI entry.
 * The pure classifier lives in src/domains/lifecycle/intake/classify-intake.ts.
 */
import { classifyIntake } from "../../domains/lifecycle";

// ── CLI — the deterministic router entrypoint for the no-slash `using-guild` path ──
//
// LW1-3 wiring (SC-W1-1b). The no-slash entry invokes THIS to decide routing, so the
// decision is deterministic CODE on the real path — never model-prose re-derivation of
// the heuristic (the recurring self-build defect). The caller routes on the `intake`
// field ONLY (`product_loop` ⇒ product-loop intake), NEVER the raw `score`.
//
// Import stays PURE — this block runs ONLY when the file is executed directly
// (`require.main === module`), preserving LW1-2's "no process IO at module scope"
// contract for every importer (the validators, the smoke test, LW1-8's eval).
//
// Usage (prompt via stdin is preferred — robust to quotes/newlines in a user prompt):
//   echo "<prompt>" | npx tsx src/runtime/cli/classify-intake.ts
//   npx tsx src/runtime/cli/classify-intake.ts "<prompt>"
// Stdout: the IntakeResult as JSON ({ intake, score, signals }). Exit 0 always.
export function runClassifyIntakeCli(argv: string[] = process.argv.slice(2)): void {
  const argPrompt = argv.join(" ");
  const emit = (p: string): void => {
    process.stdout.write(JSON.stringify(classifyIntake(p), null, 2) + "\n");
  };
  if (argPrompt.trim() !== "") {
    emit(argPrompt);
  } else {
    // No argv prompt — read the verbatim prompt from stdin (quoting-safe).
    let buf = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => (buf += c));
    process.stdin.on("end", () => emit(buf));
  }
}

// esbuild inlines this entry into other bundles, where `require.main === module`
// holds for every inlined module: run only when invoked as classify-intake itself.
if (require.main === module && /^classify-intake\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runClassifyIntakeCli();
}
