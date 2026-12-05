/**
 * The MCP server's idle merge: once no knowledge tool has been called for a
 * while, merge each touched root's segments for its configured embedding model
 * when they have passed the segment count. Local files only; no network.
 */

import { configuredEmbeddingModelId, mergeIfNeeded } from "../../../domains/knowledge";
import { createGuildStorage } from "../../../domains/state";

export const IDLE_MERGE_DELAY_MS = 60_000;

export interface IdleMerger {
  /** A knowledge tool ran for this root: restart the idle timer. */
  touch(root: string): void;
  /** Run the pending merges now (tests and shutdown). */
  flush(): void;
}

export function createIdleMerger(opts: { delayMs?: number; run?: (root: string) => void } = {}): IdleMerger {
  const pending = new Set<string>();
  const run =
    opts.run ??
    ((root: string) => {
      const model = configuredEmbeddingModelId(root);
      if (model) mergeIfNeeded(createGuildStorage(root), model);
    });
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    for (const root of [...pending]) {
      pending.delete(root);
      try {
        run(root);
      } catch {
        /* a merge that fails is retried at the next idle */
      }
    }
  };
  return {
    touch(root) {
      pending.add(root);
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, opts.delayMs ?? IDLE_MERGE_DELAY_MS);
      (timer as { unref?: () => void }).unref?.();
    },
    flush,
  };
}
