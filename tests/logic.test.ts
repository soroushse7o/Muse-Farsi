import { describe, expect, test } from "bun:test";
import {
  compareSemver, disconnectedSections, generationCapped,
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

import { migrateCardFields, migrateGoalFields, migrateSettingsFields } from "../server/src/logic";
import { settleCardBudget, unreadCount } from "../server/src/egress";
import { branchEvidence, branchScore, reportStage } from "../client/src/growth";

describe("migration fixtures models 5/6/7 -> current (J1)", () => {
  const card5 = { id: "c1", title: "کارت", body: "متن", liked: true };
  const goal5 = { id: "g1", title: "هدف", steps: [{ id: "s1", title: "قدم", done: true }] };
  test("model 5 card gains sync/personal/read/held fields, content kept", () => {
    const m = migrateCardFields(card5, 5);
    expect(m.title).toBe("کارت"); expect(m.liked).toBe(true);
    expect(m.syncSource).toBeNull(); expect(m.personalSourceName).toBe("");
    expect(m.readAt).toBeNull(); expect(m.heldAt).toBeNull();
  });
  test("model 6/7 stepwise fills only later fields", () => {
    const m6 = migrateCardFields({ ...card5, syncSource: "muse-feed", syncSourceId: "x" }, 6);
    expect(m6.syncSource).toBe("muse-feed"); expect(m6.heldAt).toBeNull();
    const m7 = migrateGoalFields(goal5, 7);
    expect(m7.plan).toBeNull(); expect(m7.steps).toEqual(goal5.steps);
  });
  test("settings 5/6/7 keep user values, defaults fill privacy toggles", () => {
    const s5 = migrateSettingsFields({ name: "کاربر", syncPaused: true }, 5);
    expect(s5.name).toBe("کاربر"); expect(s5.syncPaused).toBe(true);
    expect(s5.noEgress).toBe(false);
    expect(s5.syncConnections).toEqual({ feed: true, goals: true, ideas: true });
    const s7 = migrateSettingsFields({ name: "کاربر" }, 7);
    expect(s7.autoUpdateCheck).toBe(true); expect(s7.skippedToday).toEqual({ date: "", ids: [] });
  });
  test("no record loss across a fixture collection", () => {
    const cards = [card5, { id: "c2", title: "دوم", body: "متن" }, { id: "c3", title: "سوم", body: "متن" }];
    const migrated = cards.map((c) => migrateCardFields(c, 5));
    expect(migrated.map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
  });
});

describe("card budget settle (F2)", () => {
  const now = 100 * 864e5;
  const mk = (id: string, extra: object = {}) => ({
    id, readAt: null, archivedAt: null, heldAt: null, hidden: false,
    saved: false, createdAt: now - 864e5, ...extra,
  });
  test("held cards release only into free unread space", () => {
    const cards = [
      ...Array.from({ length: 8 }, (_, i) => mk(`u${i}`)),
      mk("h1", { heldAt: now - 2000 }), mk("h2", { heldAt: now - 1000 }),
    ];
    const changed = settleCardBudget(cards, now);
    expect(changed.filter((c) => c.heldAt === null).map((c) => c.id)).toEqual(["h1"]);
    expect(unreadCount(cards)).toBe(8);
  });
  test("stale unread auto-archives on settle (app open)", () => {
    const changed = settleCardBudget([mk("old", { createdAt: now - 8 * 864e5 })], now);
    expect(changed[0]?.archivedAt).toBe(now);
  });
});

describe("single growth computation map == list (H3)", () => {
  test("same data, same stage from both views", () => {
    const leaves = [
      { branch: "یادگیری‌ها", usageCount: 2, lastActivityAt: Date.now() },
      { branch: "یادگیری‌ها", usageCount: 1, lastActivityAt: Date.now() },
      { branch: "هدف‌ها و دستاوردها", usageCount: 3, lastActivityAt: Date.now() },
    ];
    const totals = { completedGoalSteps: 4, flashcardReviews: 25, selfAssessments: 1 };
    for (const branch of ["یادگیری‌ها", "هدف‌ها و دستاوردها", "مهارت‌ها"]) {
      const mapStage = branchScore(branchEvidence(branch, leaves, totals, Date.now())).stage;
      const listStage = reportStage(branch, leaves, totals, Date.now());
      expect(mapStage).toBe(listStage);
    }
    // Reviews count only for the learning branch.
    const goals = branchEvidence("هدف‌ها و دستاوردها", leaves, totals, Date.now());
    expect(goals.reviews).toBe(0); expect(goals.completedSteps).toBe(4);
  });
});

describe("egress gate + held expiry (K1/M2)", () => {
  test("held card older than 14 days auto-archives on settle", () => {
    const now = 100 * 864e5;
    const changed = settleCardBudget([{
      id: "h", readAt: null, archivedAt: null, heldAt: now - 15 * 864e5,
      hidden: false, saved: false, createdAt: now - 20 * 864e5,
    }], now);
    expect(changed[0]?.archivedAt).toBe(now);
    expect(changed[0]?.heldAt).toBeNull();
  });
});
