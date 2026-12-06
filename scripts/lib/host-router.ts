/**
 * scripts/lib/host-router.ts — THIN RE-EXPORT SHIM (W3 god-file split)
 *
 * Public entrypoint preserved for backward compatibility per public-entrypoints.txt.
 * All implementation has moved to:
 *   src/domains/config/settings/router.ts   — route(), planTeamRouting(), types
 *   src/domains/config/settings/rank.ts     — affinityBoost(), backendForMode(), getDefaultModelTierMap()
 *   src/domains/config/policy/tiebreak.ts — hostKindRank()
 *
 * Importers of this path continue to resolve unchanged.
 */

export type {
  Tier,
  AgentMode,
  WorkType,
  BackendCapability,
  CapabilityRequirements,
  HostCapabilitySet,
  RoutableHost,
  LaneRequest,
  RouteOptions,
  ModelParams,
  RouteTarget,
  RejectedHost,
  RoutingDecision,
  SpecialistBackend,
  SpecialistRoute,
  PlanTeamRoutingOpts,
} from "../../src/domains/config/index";
export { RouteError, resolveModel, resolveModelParams, route, planTeamRouting } from "../../src/domains/config/index";
export { getDefaultModelTierMap, backendForMode, affinityBoost } from "../../src/domains/config/index";
