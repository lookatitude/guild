/**
 * layout-activation.test.ts — capabilities are on only in the released build AND
 * on a root marked layout 3 or later.
 */

import { afterEach, describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { LAYOUT_3_ACTIVATION, layout3Active, layout3InactiveReason } from "..";

const dirs: string[] = [];
function root(version: number | null): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "guild-act-"));
  dirs.push(d);
  fs.mkdirSync(path.join(d, ".guild"));
  if (version !== null) fs.writeFileSync(path.join(d, ".guild", "storage-layout.json"), JSON.stringify({ storage_layout_version: version }));
  return d;
}
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const released = { layout: 3, released: true };

describe("layout 3 activation", () => {
  it("ships switched on: the Layout 3 release flipped only `released`", () => {
    expect(LAYOUT_3_ACTIVATION).toEqual({ layout: 3, released: true });
    expect(layout3Active(root(3))).toBe(true);
    expect(layout3Active(root(2))).toBe(false);
    expect(layout3InactiveReason(root(3), { layout: 3, released: false })).toContain("Layout 3 release");
  });

  it("released, a layout 3 root is active and older or unmarked roots are not", () => {
    expect(layout3Active(root(3), released)).toBe(true);
    expect(layout3Active(root(4), released)).toBe(true);
    expect(layout3Active(root(2), released)).toBe(false);
    expect(layout3Active(root(null), released)).toBe(false);
    expect(layout3InactiveReason(root(2), released)).toContain("layout 2");
  });
});
