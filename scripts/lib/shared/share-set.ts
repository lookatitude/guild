/**
 * Backward-compatible public entrypoint.
 *
 * The share-set implementation lives in src/modules/security so the reorg can
 * move internals without breaking existing imports from scripts/lib/shared/*.
 */

export {
  isCanonicalRunLog,
  isHandoffFile,
  isPayloadFile,
  inShareSet,
  isShareableRunDir,
  SHARED_SCRUBBED_NAMES,
  CANONICAL_RUN_LOG,
} from "../../../src/domains/security/index";
