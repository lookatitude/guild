#!/usr/bin/env -S npx tsx
/**
 * src/runtime/cli/classify-proposal.ts — the classify-proposal CLI entry.
 * The classifier lives in src/domains/lifecycle/initiatives/classify-proposal.ts.
 */
import { classifyProposal, type ClassifierTarget } from "../../domains/lifecycle";

export {
  classifyProposal,
  type ClassifierTarget,
  type ClassifyProposalInput,
  type ClassifyProposalResult,
} from "../../domains/lifecycle";

function parseFlag(argv: string[], name: string): string | undefined {
  const eq = `--${name}=`;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === `--${name}` && argv[i + 1] && !argv[i + 1].startsWith("--")) return argv[i + 1];
    if (argv[i].startsWith(eq)) return argv[i].slice(eq.length);
  }
  return undefined;
}

function hasFlag(argv: string[], name: string): boolean {
  return argv.includes(`--${name}`);
}

export function runClassifyProposalCli(argv: string[] = process.argv.slice(2)): void {
  const distinct = parseInt(parseFlag(argv, "distinct") ?? "0", 10);
  const target = (parseFlag(argv, "target") as ClassifierTarget) ?? "skill";
  const subject = parseFlag(argv, "subject");
  const res = classifyProposal({
    distinct_subject_count: Number.isFinite(distinct) ? distinct : 0,
    same_run: hasFlag(argv, "same-run"),
    same_signature: hasFlag(argv, "same-signature"),
    user_approved: hasFlag(argv, "user-approved"),
    target: target === "agent" ? "agent" : "skill",
    ...(subject ? { subject } : {}),
  });
  process.stdout.write(JSON.stringify(res, null, 2) + "\n");
}

// esbuild inlines this entry into other bundles, where `require.main === module`
// holds for every inlined module: run only when invoked as classify-proposal itself.
if (require.main === module && /^classify-proposal\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  runClassifyProposalCli();
}
