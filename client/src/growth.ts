// Single source of truth for evidence-based growth scoring (roadmap2 H3).
// Both the constellation map and the branch list use branchEvidence +
// branchScore from here; there is no second copy of the computation.
export type BranchEvidence = {
  leaves: number;
  completedSteps: number;
  reviews: number;
  selfAssessed: number;
  recent: boolean;
};

export function branchScore(ev: BranchEvidence): {
  score: number; stage: string; pct: number; reasons: string[];
} {
  const reasons: string[] = [];
  let score = Math.min(ev.leaves, 8);
  if (ev.leaves) reasons.push(`${ev.leaves} برگ واقعی`);
  score += Math.min(ev.completedSteps * 2, 10);
  if (ev.completedSteps) reasons.push(`${ev.completedSteps} قدم هدف انجام‌شده`);
  score += Math.min(Math.floor(ev.reviews / 5), 6);
  if (ev.reviews) reasons.push(`${ev.reviews} مرور فلش‌کارت`);
  score += Math.min(ev.selfAssessed * 2, 4);
  if (ev.selfAssessed) reasons.push("خودارزیابی ثبت‌شده");
  if (ev.recent) { score += 2; reasons.push("فعالیت تازه"); }
  const stage = score >= 16 ? "پربار" : score >= 6 ? "در حال رشد" : "جوانه";
  return { score, stage, pct: Math.min(100, Math.round((score / 16) * 100)), reasons };
}

type LeafLike = { branch: string; usageCount: number; lastActivityAt: number };

// Evidence is tied to its own branch: goal steps count only for the goals
// branch, flashcard reviews and self-assessment only for the learning
// branch, leaf usage/recency only from that branch's own leaves.
export function branchEvidence(
  branch: string,
  leaves: LeafLike[],
  totals: { completedGoalSteps: number; flashcardReviews: number; selfAssessments: number },
  nowMs: number,
): BranchEvidence {
  const mine = leaves.filter((l) => l.branch === branch);
  const usage = mine.reduce((sum, l) => sum + Math.min(l.usageCount, 3), 0);
  return {
    leaves: mine.length,
    completedSteps: branch === "هدف‌ها و دستاوردها"
      ? totals.completedGoalSteps
      : Math.floor(usage / 2),
    reviews: branch === "یادگیری‌ها" ? totals.flashcardReviews : 0,
    selfAssessed: branch === "یادگیری‌ها" ? totals.selfAssessments : 0,
    recent: mine.some((l) => nowMs - l.lastActivityAt < 14 * 864e5),
  };
}

// List/report path: separate entry point over the same single computation,
// so the equality test compares two genuinely different call paths.
export function reportStage(
  branch: string,
  leaves: { branch: string; usageCount: number; lastActivityAt: number }[],
  totals: { completedGoalSteps: number; flashcardReviews: number; selfAssessments: number },
  nowMs: number,
): string {
  return branchScore(branchEvidence(branch, leaves, totals, nowMs)).stage;
}
