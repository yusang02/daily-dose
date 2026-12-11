import { cardKey, FIELDS } from './csv.js';
import { REMOVED_PREVIEW_MAX } from './config.js';

export function planMerge(deckId, existing, parsed) {
  const byId = new Map(existing.map((c) => [c.id, c]));
  const plan = { add: [], update: [], remove: [] };
  const kept = new Set();
  for (const p of parsed) {
    const id = cardKey(deckId, p.front);
    kept.add(id);
    const old = byId.get(id);
    if (old) plan.update.push({ ...p, id: old.id, deck: old.deck, status: old.status, starred: old.starred, wrongAt: old.wrongAt });
    else plan.add.push({ ...p, id, deck: deckId, status: 'new', starred: false, wrongAt: null });
  }
  plan.remove = existing.filter((c) => !kept.has(c.id)).map((c) => c.id);
  return plan;
}

const sameContent = (a, b) => FIELDS.every((f) => JSON.stringify(a[f]) === JSON.stringify(b[f]));

export function mergeSummary(plan, existing) {
  const byId = new Map(existing.map((c) => [c.id, c]));
  const gone = new Set(plan.remove);
  const removed = existing
    .filter((c) => gone.has(c.id))
    .sort((a, b) => (a.front < b.front ? -1 : a.front > b.front ? 1 : 0))
    .slice(0, REMOVED_PREVIEW_MAX)
    .map(({ front, status, starred }) => ({ front, status, starred }));
  return {
    add: plan.add.length,
    update: plan.update.filter((u) => !sameContent(u, byId.get(u.id))).length,
    remove: plan.remove.length,
    removed,
  };
}

export function pruneSession(s, removed) {
  const cardIds = s.cardIds.filter((id) => !removed.has(id));
  if (!cardIds.length) return null;
  const studyDropped = s.cardIds.slice(0, s.studyIndex).filter((id) => removed.has(id)).length;
  const next = { ...s, cardIds, studyIndex: Math.min(s.studyIndex - studyDropped, cardIds.length - 1) };
  if (s.quiz) {
    const droppedBefore = s.quiz.order.slice(0, s.quiz.index).filter((id) => removed.has(id)).length;
    next.quiz = {
      order: s.quiz.order.filter((id) => !removed.has(id)),
      index: s.quiz.index - droppedBefore,
      results: Object.fromEntries(Object.entries(s.quiz.results).filter(([id]) => !removed.has(id))),
    };
  }
  return next;
}
