// Pure, testable logic shared by server actions (see tests/logic.test.ts
// in the public repo). No I/O here: every function is deterministic.

export function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export type SyncConnections = { feed: boolean; goals: boolean; ideas: boolean };

// Which sections of an incoming sync payload must be skipped because the
// user disconnected them (or paused sync entirely).
export function disconnectedSections(
  conn: SyncConnections,
  paused: boolean,
  counts: { goals: number; cards: number; ideas: number; nodes: number },
): string[] {
  const out: string[] = [];
  if ((paused || !conn.feed) && counts.cards > 0) out.push("feed");
  if ((paused || !conn.goals) && (counts.goals > 0 || counts.nodes > 0)) out.push("goals");
  if ((paused || !conn.ideas) && counts.ideas > 0) out.push("ideas");
  return out;
}

// Idempotent upsert decision for one synced record.
export function syncDecision(
  existingHash: string | null | undefined,
  incomingHash: string,
  tombstoned: boolean,
): "create" | "update" | "skip" {
  if (tombstoned) return "skip";
  if (!existingHash) return "create";
  return existingHash === incomingHash ? "skip" : "update";
}

export const UNREAD_CAP = 9;
export const ARCHIVE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export function generationCapped(unreadCount: number): boolean {
  return unreadCount >= UNREAD_CAP;
}

export function shouldAutoArchive(
  card: { readAt: number | null; archivedAt: number | null; saved: boolean; createdAt: number },
  nowMs: number,
): boolean {
  return !card.readAt && !card.archivedAt && !card.saved
    && nowMs - card.createdAt > ARCHIVE_AFTER_MS;
}

// Basic spaced scheduling for in-app flashcard review (4 grades).
export type ReviewGrade = "again" | "hard" | "good" | "easy";
export function reviewSchedule(
  card: { stability: number; reps: number; lapses: number },
  grade: ReviewGrade,
  nowMs: number,
): { dueAt: number; stability: number; reps: number; lapses: number } {
  const day = 24 * 60 * 60 * 1000;
  const stability = Math.max(1, card.stability || 1);
  switch (grade) {
    case "again":
      return { dueAt: nowMs + 10 * 60 * 1000, stability: 1, reps: card.reps + 1, lapses: card.lapses + 1 };
    case "hard":
      return { dueAt: nowMs + day, stability: Math.max(1, stability * 1.2), reps: card.reps + 1, lapses: card.lapses };
    case "good": {
      const next = stability * 2;
      return { dueAt: nowMs + Math.round(next) * day, stability: next, reps: card.reps + 1, lapses: card.lapses };
    }
    case "easy": {
      const next = stability * 3.5;
      return { dueAt: nowMs + Math.round(next) * day, stability: next, reps: card.reps + 1, lapses: card.lapses };
    }
  }
}

// Evidence-based growth stage: leaves alone never make a branch «پربار»;
// completed steps, flashcard reviews, self-assessment and recency count.
export function branchScore(evidence: {
  leaves: number;
  completedSteps: number;
  reviews: number;
  selfAssessed: number;
  recentActivity: boolean;
}): { score: number; stage: "جوانه" | "در حال رشد" | "پربار"; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;
  score += Math.min(evidence.leaves, 8);
  if (evidence.leaves) reasons.push(`${evidence.leaves} برگ واقعی`);
  score += Math.min(evidence.completedSteps * 2, 10);
  if (evidence.completedSteps) reasons.push(`${evidence.completedSteps} قدم هدف انجام‌شده`);
  score += Math.min(Math.floor(evidence.reviews / 5), 6);
  if (evidence.reviews) reasons.push(`${evidence.reviews} مرور فلش‌کارت`);
  score += Math.min(evidence.selfAssessed * 2, 4);
  if (evidence.selfAssessed) reasons.push("خودارزیابی ثبت‌شده");
  if (evidence.recentActivity) { score += 2; reasons.push("فعالیت تازه"); }
  const stage = score >= 16 ? "پربار" : score >= 6 ? "در حال رشد" : "جوانه";
  return { score, stage, reasons };
}

// Stepwise data-model migration transforms (pure, fixture-tested):
// each step only fills new fields with defaults and never drops records
// or rewrites user content.
export function migrateCardFields<T extends Record<string, unknown>>(card: T, fromVersion: number): T {
  const next: Record<string, unknown> = { ...card };
  if (fromVersion < 6) {
    next.syncSource ??= null; next.syncSourceId ??= null;
    next.syncSourceUpdatedAt ??= null; next.syncedAt ??= null; next.syncHash ??= null;
  }
  if (fromVersion < 7) { next.personalSourceId ??= null; next.personalSourceName ??= ""; }
  if (fromVersion < 8) { next.readAt ??= null; next.archivedAt ??= null; }
  if (fromVersion < 9) { next.heldAt ??= null; }
  return next as T;
}

export function migrateGoalFields<T extends Record<string, unknown>>(goal: T, fromVersion: number): T {
  const next: Record<string, unknown> = { ...goal };
  if (fromVersion < 6) {
    next.syncSource ??= null; next.syncSourceId ??= null;
    next.syncSourceUpdatedAt ??= null; next.syncedAt ??= null; next.syncHash ??= null;
    next.currentState ??= ""; next.updatedAt ??= 0;
  }
  if (fromVersion < 8) { next.plan ??= null; }
  return next as T;
}

export function migrateSettingsFields<T extends Record<string, unknown>>(settings: T, fromVersion: number): T {
  const next: Record<string, unknown> = { ...settings };
  if (fromVersion < 6) { next.deletedSyncKeys ??= []; }
  if (fromVersion < 7) { next.syncConnections ??= { feed: true, goals: true, ideas: true }; }
  if (fromVersion < 8) {
    next.syncPaused ??= false; next.autoUpdateCheck ??= true; next.weeklyGoalId ??= null;
  }
  if (fromVersion < 9) {
    next.noEgress ??= false; next.skippedToday ??= { date: "", ids: [] };
  }
  return next as T;
}
