// The Stack initiative close check in its own process, for the test where two
// continuations of one run ask at the same time.
//
//   close-check-proc <root> <package-root> <initiative-id> <go-file>
//
// Waits until <go-file> exists, then prints the close check's `pass`.

import * as fs from "node:fs";

import "../../../src/domains/distribution/index";
import { StackFacade } from "../../../src/domains/lifecycle/index";
import { stackValidator } from "../../../src/domains/lifecycle/stack/stack-contract-validator";

const [root, pkg, initiative, go] = process.argv.slice(2) as [string, string, string, string];
const f = new StackFacade({ root, packageRoot: pkg, validate: stackValidator(), now: () => new Date() });
const session = f.dispatch({ action: "bind" }) as any;
const read = (operation: string, target?: unknown) =>
  f.dispatch({ action: "read", schema_version: "guild.stack.p05.read_request.v1", session_id: session.session_id, source_id: session.root.source_id, operation, arguments: { ...(target ? { target } : {}), cursor: null, limit: 200 } }) as any;
const ref = read("initiative.list").items.find((i: any) => i.ref.id === initiative).ref;
const deadline = Date.now() + 20_000;
while (!fs.existsSync(go) && Date.now() < deadline) Bun.sleepSync(5);
const check = read("initiative.close_check", ref).items[0].data;
fs.writeSync(1, `${JSON.stringify({ pass: check.inputs.execVerified })}\n`);
