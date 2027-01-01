import { describe, expect, test } from "bun:test";
import {
  branchScore, compareSemver, disconnectedSections, generationCapped,
  reviewSchedule, shouldAutoArchive, syncDecision, UNREAD_CAP,
} from "../server/src/logic";

describe("compareSemver (update check)", () => {
  test("newer, equal, older", () => {
    expect(compareSemver("1.11.0", "1.10.0")).toBeGreaterThan(0);
    expect(compareSemver("1.11.0", "1.11.0")).toBe(0);
    expect(compareSemver("1.8.0", "1.11.0")).toBeLessThan(0);
    expect(compareSemver("2.0.0", "1.99.99")).toBeGreaterThan(0);
  });
});

describe("sync connection enforcement", () => {
  const counts = { goals: 1, cards: 1, ideas: 1, nodes: 1 };
  test("all connected, not paused: nothing skipped", () => {
    expect(disconnectedSections({ feed: true, goals: true, ideas: true }, false, counts)).toEqual([]);
  });
  test("feed off skips only feed", () => {
    expect(disconnectedSections({ feed: false, goals: true, ideas: true }, false, counts)).toEqual(["feed"]);
  });
  test("master pause skips everything present", () => {
    expect(disconnectedSections({ feed: true, goals: true, ideas: true }, true, counts))
      .toEqual(["feed", "goals", "ideas"]);
  });
  test("empty sections are not reported", () => {
    expect(disconnectedSections({ feed: false, goals: false, ideas: false }, false,
      { goals: 0, cards: 0, ideas: 0, nodes: 0 })).toEqual([]);
  });
});

describe("applySync upsert/dedupe decision", () => {
  test("create, update, skip identical, tombstone wins", () => {
    expect(syncDecision(null, "h1", false)).toBe("create");
    expect(syncDecision("h1", "h2", false)).toBe("update");
    expect(syncDecision("h1", "h1", false)).toBe("skip");
    expect(syncDecision(null, "h1", true)).toBe("skip");
    expect(syncDecision("h1", "h2", true)).toBe("skip");
  });
});

describe("unread cap and auto-archive", () => {
  test("cap at 9 unread", () => {
    expect(UNREAD_CAP).toBe(9);
    expect(generationCapped(8)).toBe(false);
    expect(generationCapped(9)).toBe(true);
  });
  test("stale unread unsaved archives; read/saved/fresh do not", () => {
    const now = 100 * 864e5;
    const base = { readAt: null, archivedAt: null, saved: false, createdAt: now - 8 * 864e5 };
    expect(shouldAutoArchive(base, now)).toBe(true);
    expect(shouldAutoArchive({ ...base, readAt: now }, now)).toBe(false);
    expect(shouldAutoArchive({ ...base, saved: true }, now)).toBe(false);
    expect(shouldAutoArchive({ ...base, createdAt: now - 864e5 }, now)).toBe(false);
  });
});

describe("flashcard review scheduling", () => {
  const now = 1_000_000_000_000;
  const card = { stability: 1, reps: 0, lapses: 0 };
  test("again: minutes, lapse counted", () => {
    const r = reviewSchedule(card, "again", now);
    expect(r.dueAt - now).toBe(10 * 60 * 1000);
    expect(r.lapses).toBe(1);
  });
  test("good/easy push days out and grow stability", () => {
    expect(reviewSchedule(card, "good", now).dueAt - now).toBe(2 * 864e5);
    expect(reviewSchedule(card, "easy", now).dueAt - now).toBe(4 * 864e5);
    expect(reviewSchedule({ stability: 10, reps: 5, lapses: 0 }, "good", now).stability).toBe(20);
  });
});

describe("evidence-based growth stage", () => {
  test("8 leaves alone never reach پربار", () => {
    const r = branchScore({ leaves: 8, completedSteps: 0, reviews: 0, selfAssessed: 0, recent: false });
    expect(r.stage).not.toBe("پربار");
  });
  test("real evidence reaches پربار with reasons", () => {
    const r = branchScore({ leaves: 5, completedSteps: 4, reviews: 20, selfAssessed: 1, recent: true });
    expect(r.stage).toBe("پربار");
    expect(r.reasons.length).toBeGreaterThanOrEqual(4);
  });
});
