/**
 * memory-lessons.ts — lessons a reflection produces, written to memory.
 *
 * A reflection (`.guild/reflections/<run-id>.md`) may list `lessons:` in its
 * frontmatter. The reflection handler writes each one to
 * `.guild/memory/lessons/<run-id>-<n>.md`, once, by temporary file and rename.
 * No human gate: a lesson ranks below curated wiki items. Its age is counted from
 * the `created_at` recorded inside it, which is never rewritten. Layout 3 only.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { createGuildStorage, LAYOUT_3_ACTIVATION, layout3Active, parseFrontmatter, type GuildStorage, type LayoutActivation } from "../../../state";
import { renderWikiPage } from "../wiki/wiki-render";

export const LESSON_KIND = "lesson" as const;

export interface ReflectionLessonsResult {
  /** Lesson files written by this call. */
  written: string[];
  /** Lesson files that already existed and were left alone. */
  kept: string[];
}

const SAFE_ID = /[^A-Za-z0-9._-]+/g;

function lessonTexts(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => (typeof v === "string" ? v : v !== null && typeof v === "object" && typeof (v as Record<string, unknown>)["text"] === "string" ? ((v as Record<string, unknown>)["text"] as string) : ""))
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

function writeOnce(file: string, body: string): boolean {
  if (fs.existsSync(file)) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, body, "utf8");
  try {
    // link refuses an existing target, so two handlers racing write one file.
    fs.linkSync(tmp, file);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
    fs.renameSync(tmp, file);
    return true;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/**
 * Write the lessons of every reflection under this root. Safe to repeat: a lesson
 * file that exists is never rewritten.
 */
export function recordReflectionLessons(
  cwd: string,
  opts: { storage?: GuildStorage; activation?: LayoutActivation; now?: string } = {},
): ReflectionLessonsResult {
  const out: ReflectionLessonsResult = { written: [], kept: [] };
  const storage = opts.storage ?? createGuildStorage(cwd);
  if (!layout3Active(storage.activeRoot, opts.activation ?? LAYOUT_3_ACTIVATION)) return out;
  const scope = storage.project ?? storage.workspace;
  if (!scope) return out;
  const reflections = scope.definitions("reflections");
  let entries: string[];
  try {
    entries = fs.readdirSync(reflections).filter((f) => f.endsWith(".md")).sort();
  } catch {
    return out;
  }
  for (const entry of entries) {
    let text: string;
    try {
      text = fs.readFileSync(path.join(reflections, entry), "utf8");
    } catch {
      continue;
    }
    const fm = parseFrontmatter(text);
    if (fm === null) continue;
    const lessons = lessonTexts(fm["lessons"]);
    if (lessons.length === 0) continue;
    const runId = String(fm["run_id"] ?? entry.replace(/\.md$/, "")).replace(SAFE_ID, "-");
    const date = typeof fm["date"] === "string" && !Number.isNaN(Date.parse(fm["date"])) ? new Date(fm["date"]).toISOString() : null;
    lessons.forEach((lesson, i) => {
      const id = `${runId}-${i + 1}`;
      const file = scope.definitions("memory", "lessons", `${id}.md`);
      const body = renderWikiPage(
        {
          id: `memory:${id}`,
          kind: LESSON_KIND,
          created_at: date ?? opts.now ?? new Date().toISOString(),
          run_id: runId,
          source: `reflections/${entry}`,
        },
        lesson,
      );
      (writeOnce(file, body) ? out.written : out.kept).push(file);
    });
  }
  return out;
}
