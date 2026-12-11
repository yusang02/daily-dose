export function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildDose(cards, n, rng = Math.random) {
  const wrong = cards.filter((c) => c.status === 'wrong').sort((a, b) => (a.wrongAt ?? 0) - (b.wrongAt ?? 0)).slice(0, n);
  const fresh = shuffle(cards.filter((c) => c.status === 'new'), rng).slice(0, n - wrong.length);
  return shuffle([...wrong, ...fresh], rng).map((c) => c.id);
}

export const applyGrade = (card, result, now) => ({ ...card, status: result, wrongAt: result === 'wrong' ? now : null });

export const progress = (cards) => ({
  total: cards.length,
  right: cards.filter((c) => c.status === 'right').length,
  wrong: cards.filter((c) => c.status === 'wrong').length,
});

export const newSession = (deck, kind, cardIds) => ({ deck, kind, cardIds: [...cardIds], studyIndex: 0, studyDone: false, quiz: null });

export const startQuiz = (s, rng = Math.random) => ({ ...s, quiz: { order: shuffle(s.cardIds, rng), index: 0, results: {} } });

export const answer = (s, cardId, result) => ({
  ...s,
  quiz: { ...s.quiz, index: s.quiz.index + 1, results: { ...s.quiz.results, [cardId]: result } },
});

export const quizDone = (s) => s.quiz !== null && s.quiz.index >= s.quiz.order.length;

export function quizSummary(s) {
  const r = Object.values(s.quiz?.results ?? {});
  return { right: r.filter((x) => x === 'right').length, wrong: r.filter((x) => x === 'wrong').length };
}

export const isFinished = (s) => quizDone(s) || (s.quiz === null && s.studyDone);
