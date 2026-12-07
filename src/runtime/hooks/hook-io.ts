/**
 * src/runtime/hooks/hook-io.ts
 *
 * The seam that lets one hook body run two ways: as its own process (the path
 * every hook had before 3.4.0, still used by the per-hook entry files) and as a
 * handler inside the hook kernel, where several hooks share one process.
 *
 * Inside the kernel a hook must not end the process or read the real stdin, so:
 *   hookExit(code)   throws HookExit in the kernel; exits the process standalone
 *   hookStdin()      returns the kernel's payload; reads the real stdin standalone
 */

export class HookExit extends Error {
  readonly code: number;
  constructor(code: number) {
    super(`hook exit ${code}`);
    this.name = "HookExit";
    this.code = code;
  }
}

interface KernelFrame {
  stdin: string;
}

let frame: KernelFrame | null = null;

/** True while a hook body is running as a kernel handler. */
export function inHookKernel(): boolean {
  return frame !== null;
}

/** Ends this hook. TRAP: in the kernel this THROWS; never call it inside a `catch` that swallows. */
export function hookExit(code = 0): never {
  if (frame !== null) throw new HookExit(code);
  process.exit(code);
}

let standalonePayload: string | null = null;

/** Record the payload a standalone hook read from the real stdin. */
export function rememberStandalonePayload(raw: string): void {
  standalonePayload = raw;
}

/**
 * The host's session key for the event being handled, from its payload, or
 * null. Inside the kernel this is the kernel's payload; standalone, the one the
 * hook read.
 */
export function currentHookSessionKey(): { session_key: string; host_id: string } | null {
  const raw = frame !== null ? frame.stdin : standalonePayload;
  if (raw === null) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    const key = o["session_id"];
    if (typeof key !== "string" || key.trim().length === 0) return null;
    const host = typeof o["host"] === "string" && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(o["host"] as string) ? (o["host"] as string) : "claude";
    return { session_key: key, host_id: host };
  } catch {
    return null;
  }
}

/** The kernel's payload for the running hook, or null when standalone. */
export function kernelStdin(): string | null {
  return frame === null ? null : frame.stdin;
}

export interface HookRunCapture {
  stdout: string;
  exitCode: number;
}

/**
 * Run one hook body as a kernel handler: its stdin is `raw`, its stdout is
 * captured, and hookExit ends only this body. An error other than HookExit
 * propagates to the caller, which applies the handler's fail mode.
 */
export async function runInKernel(raw: string, body: () => unknown): Promise<HookRunCapture> {
  if (frame !== null) throw new Error("hook kernel frames do not nest");
  const chunks: string[] = [];
  const realWrite = process.stdout.write;
  frame = { stdin: raw };
  process.stdout.write = ((chunk: string | Uint8Array, ...rest: unknown[]): boolean => {
    chunks.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    const cb = rest.find((a) => typeof a === "function") as (() => void) | undefined;
    if (cb) cb();
    return true;
  }) as typeof process.stdout.write;
  let exitCode = 0;
  try {
    await body();
  } catch (err) {
    if (err instanceof HookExit) exitCode = err.code;
    else throw err;
  } finally {
    process.stdout.write = realWrite;
    frame = null;
  }
  return { stdout: chunks.join(""), exitCode };
}

export interface StandaloneHook {
  name: string;
  main: () => unknown;
  /** What the hook does when its body throws; it normally reports and calls hookExit. */
  fatal: (err: unknown) => void;
}

const basename = (p: string | undefined): string => (p ?? "").split(/[\\/]/).pop() ?? "";

/**
 * Declare a hook. When this module's own `.ts` file is the process entry (a test
 * or a developer running the source), the hook runs at once, as it always did.
 * The compiled per-hook entry files call `runStandalone` instead.
 */
export function defineHook(hook: StandaloneHook): StandaloneHook {
  if (frame === null && basename(process.argv[1]) === `${hook.name}.ts`) runStandalone(hook);
  return hook;
}

/** Run a hook as its own process. */
export function runStandalone(hook: StandaloneHook): void {
  Promise.resolve()
    .then(() => hook.main())
    .catch((err: unknown) => hook.fatal(err));
}

/**
 * Read all of stdin into a string. Resolves "" on stream error and never
 * rejects — telemetry/security/trace hooks must never block tool execution on a
 * read failure. Byte-identical to the per-hook readers it replaces.
 */
export async function readHookStdin(): Promise<string> {
  // Inside the hook kernel the payload was read once, by the entry.
  const fromKernel = kernelStdin();
  if (fromKernel !== null) return fromKernel;
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    process.stdin.on("data", (c: Buffer) => chunks.push(c));
    process.stdin.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      rememberStandalonePayload(raw);
      resolve(raw);
    });
    process.stdin.on("error", () => resolve(""));
  });
}
