/**
 * src/domains/lifecycle/stack/stack-contract-schemas.ts
 *
 * The generated contract bundle and schemas, deep-frozen (closed collections).
 * Only the stack validators read them, so they stay off the lifecycle barrel.
 */

import stackContractBundleJson from "./stack-contracts.generated.json";
import stackP05SchemasJson from "./stack-p05.schemas.json";
import stackManagedSchemasJson from "../runs/controller/managed-run.schemas.json";
import { deepFreeze } from "../../kernel";

export const stackContractBundle = deepFreeze(stackContractBundleJson);
export const stackP05Schemas = deepFreeze(stackP05SchemasJson);
export const stackManagedSchemas = deepFreeze(stackManagedSchemasJson);
