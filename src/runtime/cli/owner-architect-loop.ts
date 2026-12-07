#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/owner-architect-loop.ts — ad-hoc owner/architect loop CLI.
 * The loop control lives in src/domains/lifecycle/loops/owner-architect-loop.ts.
 */
import { terminationReached } from "../../domains/lifecycle";

/* istanbul ignore next */
export function runOwnerArchitectLoopCli(): void {
  // Ad-hoc CLI: parse a response from stdin and print the termination result.
  // Usage: echo "...challenger text..." | npx tsx src/runtime/cli/owner-architect-loop.ts
  let input = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk: string) => (input += chunk));
  process.stdin.on("end", () => {
    const result = terminationReached(input);
    process.stdout.write(
      JSON.stringify(
        {
          terminated: result.terminated,
          malformed: result.malformed,
          diagnostic: result.diagnostic,
          ts: new Date().toISOString(),
        },
        null,
        2,
      ) + "\n",
    );
    process.exit(result.terminated ? 0 : result.malformed ? 2 : 1);
  });
}

// esbuild inlines this entry into other bundles, where `require.main === module`
// holds for every inlined module: run only when invoked as owner-architect-loop itself.
if (require.main === module && /^owner-architect-loop\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runOwnerArchitectLoopCli();
}
