# Shared context for UI bundles (C, D, E) — Daily Dose

Repo: /home/user/daily-dose, branch claude/quirky-thompson-aty4v1 (checked out). Vanilla ES modules, no build, no deps.

## Binding documents (read the relevant chapters, not whole files unless needed)
- Spec: docs/superpowers/specs/2026-12-11-daily-dose-design.md (ch.6 screens with sketches, ch.7 TTS, ch.9 backup, ch.10 offline)
- Design system: docs/design-system.md (ch.2 color tokens, 3 type, 4 spacing/radius, 5 icons, 6 components, 7 motion, 8 a11y checklist)
- Icons: js/screens/icons.js — `icon(name, {filled})`, keys: settings, star, speaker, chevronLeft, chevronRight, chevronDown, study, quiz, decks, more, minus, plus. No emoji anywhere in UI text (the plan's ⚙️/⭐/❌/🔊 are shorthand for these icons or Korean words).

## Global constraints (verbatim from plan)
- 모든 경로는 상대 경로 (`./js/app.js`). GitHub Pages 하위 경로 `/daily-dose/`에서 동작해야 한다
- CSV에서 온 문자열은 HTML에 넣기 전에 반드시 `esc()`로 이스케이프
- 터치 영역 44pt 이상, 본문 17px, `prefers-reduced-motion` 존중, 상태를 색만으로 구분하지 않기
- UI 문구는 한국어
- 화면 코드는 `docs/design-system.md`의 CSS 변수만 쓴다. hex 값·px 크기를 컴포넌트에 직접 쓰지 않는다. 구조 아이콘은 `js/screens/icons.js`의 `icon()`만 쓰고, 화면 문구에 이모지를 쓰지 않는다
- 하드코딩 금지: 조정 가능한 값은 `js/config.js` 한 곳에만 (DAILY_N, DECK_NAME_MAX, TTS_LANG, ...). CSV 필드 목록은 `csv.js`의 `FIELDS`
- 같은 일은 한 번만: 학습과 퀴즈의 첫 화면(Dose/틀린/별표 목록), 카드 표시, 확인 시트, 목표량 스테퍼는 각각 공용 함수 하나로 (common.js, card.js)
- 효율: 화면을 그릴 때 필요한 덱의 카드만 읽는다. 이벤트는 화면 루트 하나에 위임. 캐시·가상 스크롤 추가 안 함
- 화면 모듈은 데이터에 `js/store.js`만 쓴다 (db.js 직접 사용 금지)

## Existing modules (read the file for exact exports)
js/config.js, js/csv.js, js/html.js (esc), js/dose.js, js/deck.js, js/backup.js, js/db.js, js/store.js (all async: getSettings, setSetting, listDecks, findDeckByName, findDeckByRepoFile, getCards, previewImport, importDeck, renameDeck, getSession, getOrCreateDose, nextDose, startListSession, restartListQuiz, saveSession, grade, toggleStar, resetDeck, deleteDeck, exportAll, restoreAll). `npm test` = `cd tests && node --test` (40 passing) — keep green.
Note: store.grade() on a session without quiz only grades the card (session unchanged).

## Browser verification (replaces the plan's "npx serve" + DevTools steps)
Playwright + Chromium are pre-installed: `require('playwright')` works from any dir, `chromium.launch()` needs no options. Do NOT install playwright or run `playwright install`. Serve with `python3 -m http.server <free port>` from the repo root in the background; ALSO verify under a subpath once (serve the parent dir /home/user and open http://localhost:<port>/daily-dose/) to prove relative paths. Use iPhone viewport (`devices['iPhone 13']`), light and dark (`colorScheme`). Put scripts and screenshots in the scratchpad /tmp/claude-0/s/366903170879/scratchpad (never commit them). Check the console has no errors. Stop only the server process you started, by PID.
Save 1–3 key screenshots per task to the scratchpad and list their absolute paths in your report.

## Commits
One commit per Task with the brief's message, ending with a blank line and:
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_017CtDoXN2YRpyxjVVWZ6WUW
Push after each commit: `git push -u origin claude/quirky-thompson-aty4v1` (retry up to 4x on network errors). Leave the tree clean.

## Rules
Do all work yourself; never spawn subagents or reviewers. If a design-system token must change, edit the doc first (as the plan says). Report genuine blockers as NEEDS_CONTEXT.
