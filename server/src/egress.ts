// Egress log + card-budget helpers (roadmap2 stages F2/I1, file-budget
// split J4). The store functions are injected from actions.ts so this
// module stays free of the document-store implementation.
import { shouldAutoArchive, UNREAD_CAP } from "./logic";

export type EgressEntry = {
  id: string;
  at: number;
  kind: "web-search" | "inference" | "update-check" | "sync-write" | "sync-read";
  dest: string;
  summary: string;
};

type Store = {
  put: (collection: string, id: string, data: unknown) => Promise<void>;
  load: <T>(collection: string) => Promise<T[]>;
  remove: (id: string) => Promise<void>;
  uid: () => string;
  now: () => number;
};

export async function logEgress(
  store: Store, kind: EgressEntry["kind"], dest: string, summary: string,
): Promise<void> {
  const entry: EgressEntry = {
    id: store.uid(), at: store.now(), kind, dest,
    summary: summary.slice(0, 300),
  };
  await store.put("egressLogs", entry.id, entry);
  // Keep the log bounded: newest 200 entries.
  const all = await store.load<EgressEntry>("egressLogs");
  if (all.length > 200) {
    const sorted = [...all].sort((a, b) => a.at - b.at);
    for (const old of sorted.slice(0, all.length - 200)) await store.remove(old.id);
  }
}

export type BudgetCard = {
  id: string;
  readAt: number | null;
  archivedAt: number | null;
  heldAt: number | null;
  hidden: boolean;
  saved: boolean;
  createdAt: number;
};

export function unreadCount(cards: BudgetCard[]): number {
  return cards.filter((c) => !c.readAt && !c.archivedAt && !c.heldAt && !c.hidden).length;
}

// On app open: auto-archive stale unread, then release held cards into
// whatever unread space is free. Returns the cards that changed.
export function settleCardBudget<T extends BudgetCard>(cards: T[], nowMs: number): T[] {
  const changed: T[] = [];
  const settled = cards.map((c) => {
    if (shouldAutoArchive(c, nowMs)) {
      const next = { ...c, archivedAt: nowMs };
      changed.push(next);
      return next;
    }
    return c;
  });
  let free = UNREAD_CAP - unreadCount(settled);
  if (free > 0) {
    const held = settled
      .filter((c) => c.heldAt && !c.archivedAt)
      .sort((a, b) => (a.heldAt ?? 0) - (b.heldAt ?? 0));
    for (const c of held) {
      if (free <= 0) break;
      const next = { ...c, heldAt: null };
      changed.push(next);
      free--;
    }
  }
  return changed;
}
