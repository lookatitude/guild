/**
 * The initiative close check judges continuation lineages, not single runs.
 *
 * A run that was continued is represented by its continuations. Every branch
 * (a run of the lineage that no run continues) is judged by one predicate:
 * whether its verification report, its own or the one it inherited, is valid
 * and passed. Whether the branch has finished does not matter, because the run
 * asking for the initiative close cannot be finished yet when that close is
 * one of its own gates, and two branches asking at once would otherwise each
 * wait for the other. A branch reconciled as failed is excluded as abandoned
 * work. The close passes when at least one branch is judged and every judged
 * branch passes.
 */

export interface LineageRun {
  readonly run_id: string;
  /** The run this one continues (its run meta file), or null. */
  readonly continues: string | null;
  /** The status in the run's disposition file, or null when it has none. */
  readonly disposition: string | null;
}

export interface LineageBranch {
  readonly run_id: string;
  readonly passed: boolean;
}

export interface LineageJudgment {
  /** The branches judged, in id order. */
  readonly branches: readonly LineageBranch[];
  /** Runs represented by their continuations. */
  readonly continued: readonly string[];
  /** Branches reconciled as failed, left out of the judgment. */
  readonly excluded: readonly string[];
  readonly pass: boolean;
}

/**
 * Judge the lineages of the runs attached to an initiative. `runs` holds every
 * run the reader can see (live and archived); `branchPasses` is the
 * verification predicate for one branch.
 */
export function judgeInitiativeLineage(
  attached: readonly string[],
  runs: ReadonlyMap<string, LineageRun>,
  branchPasses: (runId: string) => boolean,
): LineageJudgment {
  const children = new Map<string, string[]>();
  for (const r of runs.values()) {
    if (r.continues === null || !runs.has(r.continues)) continue;
    const list = children.get(r.continues) ?? [];
    list.push(r.run_id);
    children.set(r.continues, list);
  }
  const lineage = new Set<string>();
  const pending = attached.filter((id) => runs.has(id));
  while (pending.length > 0) {
    const id = pending.pop()!;
    if (lineage.has(id)) continue;
    lineage.add(id);
    pending.push(...(children.get(id) ?? []));
  }
  const continued: string[] = [];
  const excluded: string[] = [];
  const branches: LineageBranch[] = [];
  for (const id of [...lineage].sort()) {
    if ((children.get(id) ?? []).length > 0) {
      continued.push(id);
      continue;
    }
    if (runs.get(id)!.disposition === "failed") {
      excluded.push(id);
      continue;
    }
    branches.push({ run_id: id, passed: branchPasses(id) });
  }
  return { branches, continued, excluded, pass: branches.length > 0 && branches.every((b) => b.passed) };
}
