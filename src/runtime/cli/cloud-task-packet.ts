/**
 * cloud-task-packet — ad-hoc inspection CLI for guild.cloud_task_packet.v1
 * (security/egress): validates a packet passed on stdin.
 */
import { ensureStorageLayout } from "../../domains/state";
import { validateCloudTaskPacket } from "../../domains/security";

if (require.main === module) {
  // KTD23: this CLI only reads stdin; detect so a future layout fails closed.
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  // Ad-hoc inspection: validate a packet file passed on stdin.
  // Uses Date.now() for the timestamp prefix — isolated to CLI-only block.
  const readline = require("readline") as typeof import("readline");
  const rl = readline.createInterface({ input: process.stdin });
  const lines: string[] = [];
  rl.on("line", (l: string) => lines.push(l));
  rl.on("close", () => {
    const raw = lines.join("\n");
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      try {
        const yaml = require("js-yaml") as typeof import("js-yaml");
        parsed = yaml.load(raw);
      } catch {
        process.stderr.write("Failed to parse stdin as JSON or YAML\n");
        process.exit(1);
      }
    }
    const result = validateCloudTaskPacket(parsed);
    if (result.valid) {
      process.stdout.write(`[${new Date().toISOString()}] valid guild.cloud_task_packet.v1\n`);
      process.exit(0);
    } else {
      process.stderr.write(
        `[${new Date().toISOString()}] INVALID guild.cloud_task_packet.v1:\n` +
          (result as { valid: false; errors: string[] }).errors
            .map((e) => `  - ${e}`)
            .join("\n") +
          "\n"
      );
      process.exit(1);
    }
  });
}
