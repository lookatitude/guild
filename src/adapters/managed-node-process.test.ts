/**
 * processGroupGone: a fork-then-exit handoff can make one ps scan miss every
 * live member, so a group is gone only on two consecutive empty scans.
 */
import { describe, expect, it } from "bun:test";

import { processGroupGone } from "./managed-node-process";

const GROUP = 4242;
const live = `${GROUP} S\n1 Ss\n`;
const empty = `${GROUP} Z\n1 Ss\n`;
const scans = (...rows: string[]) => {
  let i = 0;
  const scan = () => {
    const next = rows[i++];
    if (next === undefined) throw new Error("unexpected extra scan");
    return next;
  };
  return { scan, count: () => i };
};

describe("processGroupGone", () => {
  it("one empty scan followed by a live one is not gone (handoff mid-scan)", () => {
    const s = scans(empty, live);
    expect(processGroupGone(GROUP, s.scan, 0)).toBe(false);
    expect(s.count()).toBe(2);
  });

  it("two consecutive empty scans are gone", () => {
    const s = scans(empty, empty);
    expect(processGroupGone(GROUP, s.scan, 0)).toBe(true);
    expect(s.count()).toBe(2);
  });

  it("a live first scan is not gone and takes no second scan", () => {
    const s = scans(live);
    expect(processGroupGone(GROUP, s.scan, 0)).toBe(false);
    expect(s.count()).toBe(1);
  });

  it("an unreadable process table is never gone", () => {
    const s = scans(empty);
    expect(processGroupGone(GROUP, s.scan, 0)).toBe(false);
  });
});
