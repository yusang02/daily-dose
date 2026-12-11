# Daily Dose Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 아이폰 홈 화면에서 완전 오프라인으로 동작하는 영어 단어 플래시카드 PWA "Daily Dose"를 만든다.

**Architecture:** 빌드 없는 vanilla JS ES module 앱. 데이터 규칙(CSV 해석, 병합, Dose 구성, 채점, 백업 검증)은 DOM·IndexedDB 없는 순수 함수 모듈로 두고 `node --test`로 테스트한다. `js/store.js`가 순수 함수와 IndexedDB(`js/db.js`)를 묶고, 화면 모듈(`js/screens/*`)은 store만 호출한다. service worker가 앱 셸을 버전별로 캐시한다.

**Tech Stack:** HTML, CSS, JavaScript (ES2022 module), IndexedDB, Service Worker, Web Speech API, Node.js 20 이상 (테스트 전용, `node:test`)

**Spec:** `docs/superpowers/specs/2026-12-11-daily-dose-design.md`

**Design system:** `docs/design-system.md` (색·글꼴·간격 토큰, 컴포넌트 규격, 접근성 체크리스트. 화면 작업은 모두 이 문서를 따른다)

## Global Constraints

- 외부 라이브러리·빌드 도구 없음. `package.json`은 `"type": "module"`과 test 스크립트만 둔다
- 모든 경로는 상대 경로 (`./js/app.js`). GitHub Pages 하위 경로 `/daily-dose/`에서 동작해야 한다
- 영어 전용. 발음은 `lang = 'en-US'`
- CSV 필드: `front`, `back` 필수. 선택: `pron`, `pos`, `forms`, `collocations`, `example`, `example_ko`, `nuance`, `note`. `forms`, `collocations`는 `|` 구분
- 카드 상태: `new` / `wrong` / `right`, 별도 `starred`. 어디서든 맞았다 → `right`, 틀렸다 → `wrong`
- 하루 목표량 N: 5~50, 첫 실행 때 묻고 설정에서 변경
- IndexedDB 이름 `daily-dose`, 버전 1, store: `decks`, `cards`, `sessions`, `settings`
- 백업 JSON: `app: "daily-dose"`, `schema: 1`
- 캐시 이름 `daily-dose-${VERSION}`, 시작 `VERSION = 'v1'`
- CSV에서 온 문자열은 HTML에 넣기 전에 반드시 `esc()`로 이스케이프
- 터치 영역 44pt 이상, 본문 17px, `prefers-reduced-motion` 존중, 상태를 색만으로 구분하지 않기
- UI 문구는 한국어
- 화면 코드는 `docs/design-system.md`의 CSS 변수만 쓴다. hex 값·px 크기를 컴포넌트에 직접 쓰지 않는다. 구조 아이콘은 이모지 대신 인라인 SVG (`js/screens/icons.js`)
- 명령은 Windows PowerShell 기준. 테스트: `npm test`
- **하드코딩 금지:** 조정 가능한 값은 `js/config.js` 한 곳에만 둔다 (목표량 범위·단계·처음 값, 백업 알림 일수, 발음 언어, DB 이름·버전, 캐시 이름 접두어). 다른 파일은 이 값을 import해서 쓰고 숫자·문자열을 다시 적지 않는다. CSV 필드 목록은 `csv.js`의 `FIELDS` 하나로, 화면 표시·백업 검증도 이것을 쓴다
- **버전은 한 곳:** `VERSION`은 `sw.js`에만 둔다. 설정 화면은 service worker에 `postMessage('version')`으로 물어서 표시한다. `js/version.js`는 만들지 않는다 (설계 문서 10장의 두 곳 정의를 대체)
- **같은 일은 한 번만:** 학습과 퀴즈의 첫 화면(Dose / ❌ / ⭐ 목록), 카드 표시, 확인 시트, 목표량 스테퍼는 각각 공용 함수 하나로 만들어 두 화면이 같이 쓴다
- **효율:** 화면을 그릴 때 IndexedDB는 필요한 덱의 카드만 `deck` 인덱스로 한 번 읽는다. 이벤트는 화면 루트 하나에 위임한다. 카드 수천 장 기준으로 충분하면 캐시나 가상 스크롤을 추가하지 않는다

## Review Focus

1. **한국어 엑셀이 CP949로 저장한 CSV:** 한글 뜻이 깨지지 않고 가져와져야 한다 → Task 1 `decodeCsv` EUC-KR 테스트
2. **CSV 칸에 `<b>`, `<img onerror>` 같은 HTML:** 화면에 글자 그대로 보여야 하고 실행되면 안 된다 → Task 1 `esc` 테스트
3. **같은 덱 재가져오기에서 `front`의 대소문자·공백만 다른 경우** (`"Abandon "` vs `"abandon"`): 같은 카드로 보고 진행 상태를 유지해야 한다 → Task 3 병합 테스트
4. **퀴즈 도중 앱 종료:** 마지막으로 누른 채점까지 저장되고 다음 카드에서 이어져야 한다 → Task 2 `answer` 테스트 + Task 6 store 테스트 + Task 13 실기기 체크
5. **덱 업데이트로 진행 중인 Dose의 카드가 삭제됨:** 세션 인덱스가 범위를 넘지 않고, 남은 카드로 이어져야 한다 → Task 3 `pruneSession` 테스트

---

## 실행 묶음 (Subagent-driven)

비슷한 작업끼리 묶어서 묶음마다 구현 agent 하나, 검토 agent 하나를 쓴다. 묶음 안에서는 Task 순서대로, Task마다 commit한다. 검토는 묶음이 끝날 때 한 번, 위 Global Constraints(특히 하드코딩 금지, 같은 일은 한 번만)를 체크리스트로 포함한다.

| 묶음 | Task | 내용 | 끝났다는 기준 |
|---|---|---|---|
| A. 핵심 규칙 | 1, 2, 3, 4 | config, CSV, Dose, 병합, 백업 검증 (순수 함수) | `npm test` 전부 통과 |
| B. 데이터 | 5, 6 | IndexedDB 헬퍼, store | `npm test` 통과 + 브라우저 콘솔 확인 |
| C. 앱 뼈대·덱 | 7, 8 | 디자인 토큰, 셸, 첫 실행, 덱 탭 | sample 덱 추가·가져오기 동작 |
| D. 학습·퀴즈 | 9, 10, 11 | 공용 카드, 학습, 퀴즈, 발음 | Dose 한 바퀴(학습→퀴즈→다음 Dose) 동작 |
| E. 설정·오프라인 | 12, 13 | 설정, 백업, service worker | 오프라인 실행, 백업→복원 동작 |
| F. 배포·리뷰 | 14 | 배포, 실기기, HIG 리뷰 | 체크리스트 기록 완료 |

---

## File Structure

```
package.json                 test 스크립트, "type": "module"
index.html                   앱 셸, iOS meta, 하단 탭
manifest.webmanifest
sw.js                        앱 셸 캐시, VERSION (유일한 정의), ASSETS
icons/icon-180.png, icon-192.png, icon-512.png
css/tokens.css               디자인 토큰 (라이트/다크)
css/app.css                  레이아웃·컴포넌트·모션
js/config.js                 조정 가능한 상수 전부
js/html.js                   esc()
js/csv.js                    decodeCsv, parseCsv, normalizeFront, cardKey   (순수)
js/dose.js                   shuffle, buildDose, applyGrade, progress, 세션 함수 (순수)
js/deck.js                   planMerge, applyMerge, pruneSession             (순수)
js/backup.js                 makeBackup, validateBackup, needsBackupReminder (순수)
js/db.js                     openDb, tx, req
js/store.js                  앱의 모든 데이터 작업 (db + 순수 함수)
js/tts.js                    발음
js/router.js                 해시 라우팅
js/app.js                    시작, SW 등록, 첫 실행, 탭, 업데이트 토스트
js/screens/onboarding.js
js/screens/decks.js
js/screens/study.js
js/screens/quiz.js
js/screens/settings.js
js/screens/card.js           학습·퀴즈 공용 카드 HTML, 스와이프
js/screens/common.js         공용: 세션 목록 화면(Dose/❌/⭐), 확인 시트, 목표량 스테퍼
js/screens/icons.js          인라인 SVG 아이콘 문자열 (design-system 5장)
decks/index.json
decks/sample.csv
tests/csv.test.js, html.test.js, dose.test.js, deck.test.js, backup.test.js, store.test.js, assets.test.js
tests/fake-db.js             store 테스트용 메모리 db
```

---

### Task 1: 프로젝트 기본 + CSV 해석 + HTML 이스케이프

**Files:**
- Create: `package.json`, `js/config.js`, `js/csv.js`, `js/html.js`, `tests/csv.test.js`, `tests/html.test.js`

**Interfaces:**
- Produces:
  - `js/config.js`:
    ```js
    export const DAILY_N = { min: 5, max: 50, step: 5, initial: 10 };
    export const BACKUP_REMIND_DAYS = 7;
    export const TTS_LANG = 'en-US';
    export const DB = { name: 'daily-dose', version: 1 };
    export const CACHE_PREFIX = 'daily-dose-';
    export const DEFAULT_SETTINGS = { dailyN: null, quizDirection: 'front', ttsAuto: false, theme: 'system', currentDeck: null, lastBackupAt: null };
    ```
  - `FIELDS` (csv.js): `['front','back','pron','pos','forms','collocations','example','example_ko','nuance','note']`, `LIST_FIELDS = ['forms','collocations']`, `REQUIRED = ['front','back']`
  - `decodeCsv(buf: ArrayBuffer | Uint8Array) -> string` UTF-8 (BOM 제거), 실패 시 EUC-KR
  - `parseCsv(text: string) -> { cards: Card[], errors: {row: number, reason: string}[], fatal: string | null }`
    - `Card = {front, back, pron, pos, forms: string[], collocations: string[], example, example_ko, nuance, note}` (없는 선택 필드는 `''` 또는 `[]`)
    - `row`는 파일 기준 행 번호 (헤더 = 1)
    - `reason` 값: `'front 없음'`, `'back 없음'`, `'front 중복'`
    - `fatal` 값: `'front 열이 없습니다'`, `'back 열이 없습니다'`, `'카드가 없습니다'`, 정상이면 `null`
  - `normalizeFront(s: string) -> string` trim, 연속 공백 하나로, 소문자
  - `cardKey(deck: string, front: string) -> string` = `` `${deck}\u001f${normalizeFront(front)}` ``
  - `esc(s: unknown) -> string` `& < > " '` 이스케이프, `null`/`undefined`는 `''`

- [ ] **Step 1: `package.json` 생성**

```json
{
  "name": "daily-dose",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test tests/" }
}
```

- [ ] **Step 2: 실패하는 테스트 작성** `tests/csv.test.js`, `tests/html.test.js`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeCsv, parseCsv, normalizeFront, cardKey } from '../js/csv.js';

const H = 'front,back,pron,pos,forms,collocations,example,example_ko,nuance,note\n';

test('parses quoted comma, "" and newline', () => {
  const { cards, fatal } = parseCsv(H + 'abandon,"버리다, ""포기""\n하다",/əˈbændən/,v.,a|b,,,,,\n');
  assert.equal(fatal, null);
  assert.equal(cards[0].back, '버리다, "포기"\n하다');
  assert.deepEqual(cards[0].forms, ['a', 'b']);
});

test('header case, order, spaces, unknown column, missing optional', () => {
  const { cards } = parseCsv(' Back ,extra,FRONT\n뜻,x,word\n');
  assert.deepEqual(cards[0], { front: 'word', back: '뜻', pron: '', pos: '', forms: [], collocations: [], example: '', example_ko: '', nuance: '', note: '' });
});

test('CRLF and BOM', () => {
  const buf = new TextEncoder().encode('﻿front,back\r\napple,사과\r\n');
  const { cards } = parseCsv(decodeCsv(buf));
  assert.deepEqual([cards[0].front, cards[0].back], ['apple', '사과']);
});

test('EUC-KR fallback', () => {
  // "front,back\napple,가\n" with 가 = 0xB0 0xA1
  const bytes = new Uint8Array([...new TextEncoder().encode('front,back\napple,'), 0xb0, 0xa1, 0x0a]);
  assert.equal(parseCsv(decodeCsv(bytes)).cards[0].back, '가');
});

test('pipe split trims and drops empty', () => {
  const { cards } = parseCsv('front,back,collocations\na,b, x | |y \n');
  assert.deepEqual(cards[0].collocations, ['x', 'y']);
});

test('row errors: empty required, duplicate by normalized front', () => {
  const { cards, errors } = parseCsv('front,back\nApple,사과\n,뜻\nx,\n apple ,중복\n');
  assert.equal(cards.length, 1);
  assert.deepEqual(errors, [
    { row: 3, reason: 'front 없음' },
    { row: 4, reason: 'back 없음' },
    { row: 5, reason: 'front 중복' },
  ]);
});

test('fatal: missing column, no cards', () => {
  assert.equal(parseCsv('front,meaning\na,b\n').fatal, 'back 열이 없습니다');
  assert.equal(parseCsv('back\nb\n').fatal, 'front 열이 없습니다');
  assert.equal(parseCsv('front,back\n,\n').fatal, '카드가 없습니다');
});

test('blank lines are ignored', () => {
  assert.equal(parseCsv('front,back\n\na,b\n\n').cards.length, 1);
});

test('cardKey normalizes', () => {
  assert.equal(normalizeFront('  Look   Forward to '), 'look forward to');
  assert.equal(cardKey('D', 'Abandon '), cardKey('D', 'abandon'));
});
```

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc } from '../js/html.js';

test('esc escapes html', () => {
  assert.equal(esc('<img src=x onerror="a">&\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
  assert.equal(esc(undefined), '');
});
```

- [ ] **Step 3: 실패 확인**

Run: `npm test`
Expected: FAIL (`Cannot find module '../js/csv.js'`)

- [ ] **Step 4: `js/csv.js`, `js/html.js` 구현**

`decodeCsv`: `new TextDecoder('utf-8', { fatal: true })`로 시도, 예외면 `new TextDecoder('euc-kr')`. 결과 맨 앞 `﻿` 제거. `parseCsv`는 한 글자씩 읽는 상태 기계(따옴표 안/밖)로 행 배열을 만든다. 행 번호는 레코드 시작 줄 기준(칸 안 줄바꿈은 행 번호를 늘리되 그 레코드는 시작 줄 번호). 모든 칸이 빈 행은 건너뛰고 오류도 남기지 않는다.

- [ ] **Step 5: 통과 확인**

Run: `npm test`
Expected: PASS (csv 9개, html 1개)

- [ ] **Step 6: Commit**

```bash
git add package.json js/csv.js js/html.js tests/csv.test.js tests/html.test.js
git commit -m "feat: CSV parsing and html escaping"
```

---

### Task 2: Dose 규칙과 세션 (순수 함수)

**Files:**
- Create: `js/dose.js`, `tests/dose.test.js`

**Interfaces:**
- Consumes: 없음
- Produces:
  - `StoredCard = Card & { id, deck, status: 'new'|'wrong'|'right', starred: boolean, wrongAt: number | null }`
  - `Session = { deck, kind: 'dose'|'wrong'|'starred', cardIds: string[], studyIndex: number, studyDone: boolean, quiz: { order: string[], index: number, results: Record<string, 'right'|'wrong'> } | null }`
  - `shuffle<T>(arr: T[], rng = Math.random) -> T[]` 새 배열 (Fisher–Yates)
  - `buildDose(cards: StoredCard[], n: number, rng = Math.random) -> string[]` 카드 id 배열
  - `applyGrade(card: StoredCard, result: 'right'|'wrong', now: number) -> StoredCard`
  - `progress(cards: StoredCard[]) -> { total, right, wrong }`
  - `newSession(deck, kind, cardIds) -> Session` (`studyIndex: 0, studyDone: false, quiz: null`)
  - `startQuiz(s: Session, rng = Math.random) -> Session` `quiz = { order: shuffle(cardIds), index: 0, results: {} }`
  - `answer(s: Session, cardId: string, result) -> Session` `results[cardId] = result`, `index + 1`
  - `quizDone(s: Session) -> boolean` `quiz !== null && quiz.index >= quiz.order.length`
  - `quizSummary(s: Session) -> { right, wrong }`
  - `isFinished(s: Session) -> boolean` `quizDone(s) || (s.quiz === null && s.studyDone)`

- [ ] **Step 1: 실패하는 테스트 작성** `tests/dose.test.js`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDose, applyGrade, progress, newSession, startQuiz, answer, quizDone, quizSummary, isFinished } from '../js/dose.js';

const c = (id, status, wrongAt = null) => ({ id, deck: 'D', status, starred: false, wrongAt });
const rng0 = () => 0;

test('wrong cards first, oldest wrongAt first, then new to fill N', () => {
  const cards = [c('w2', 'wrong', 20), c('w1', 'wrong', 10), c('r', 'right'), c('n1', 'new'), c('n2', 'new'), c('n3', 'new')];
  const ids = buildDose(cards, 4, rng0);
  assert.equal(ids.length, 4);
  assert.ok(ids.includes('w1') && ids.includes('w2'));
  assert.ok(!ids.includes('r'));
});

test('more wrong than N takes the oldest N', () => {
  const cards = [c('a', 'wrong', 3), c('b', 'wrong', 1), c('c', 'wrong', 2)];
  assert.deepEqual(buildDose(cards, 2, rng0).sort(), ['b', 'c']);
});

test('fewer cards than N, and empty when done', () => {
  assert.equal(buildDose([c('n', 'new'), c('r', 'right')], 10).length, 1);
  assert.deepEqual(buildDose([c('r', 'right')], 10), []);
});

test('example from spec: 3 wrong + 7 new', () => {
  const cards = [...['a', 'b', 'c'].map((x, i) => c(x, 'wrong', i)), ...Array.from({ length: 20 }, (_, i) => c('n' + i, 'new'))];
  const ids = buildDose(cards, 10);
  assert.equal(ids.filter(id => !id.startsWith('n')).length, 3);
  assert.equal(ids.length, 10);
});

test('grade sets status and wrongAt', () => {
  assert.deepEqual(applyGrade(c('a', 'new'), 'wrong', 5), { ...c('a', 'wrong', 5) });
  assert.deepEqual(applyGrade(c('a', 'wrong', 5), 'right', 9), { ...c('a', 'right', null) });
});

test('progress counts', () => {
  assert.deepEqual(progress([c('a', 'right'), c('b', 'wrong'), c('c', 'new')]), { total: 3, right: 1, wrong: 1 });
});

test('quiz session saves every answer and finishes', () => {
  let s = startQuiz(newSession('D', 'dose', ['a', 'b']), rng0);
  s = answer(s, s.quiz.order[0], 'wrong');
  assert.equal(s.quiz.index, 1);
  assert.equal(quizDone(s), false);
  s = answer(s, s.quiz.order[1], 'right');
  assert.equal(quizDone(s), true);
  assert.deepEqual(quizSummary(s), { right: 1, wrong: 1 });
  assert.equal(isFinished(s), true);
});
```

- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL (`../js/dose.js` 없음)

- [ ] **Step 3: `js/dose.js` 구현** — 모든 함수는 입력을 바꾸지 않고 새 객체를 반환한다. `buildDose`: wrong을 `wrongAt` 오름차순으로 N장까지, 남는 자리는 `shuffle(new)` 앞에서, 합친 뒤 `shuffle`.

- [ ] **Step 4: 통과 확인** — Run: `npm test` / Expected: PASS

- [ ] **Step 5: Commit** — `git add js/dose.js tests/dose.test.js` / `git commit -m "feat: dose rules and sessions"`

---

### Task 3: 덱 병합 (순수 함수)

**Files:**
- Create: `js/deck.js`, `tests/deck.test.js`

**Interfaces:**
- Consumes: `cardKey` (Task 1), `StoredCard`, `Session` (Task 2)
- Produces:
  - `planMerge(deck: string, existing: StoredCard[], parsed: Card[]) -> { add: StoredCard[], update: StoredCard[], remove: string[] }`
    - add: `status: 'new', starred: false, wrongAt: null`, `id = cardKey(deck, front)`
    - update: 기존 카드의 `id, deck, status, starred, wrongAt` 유지 + 새 내용. 내용이 같은 카드도 update에 넣는다 (단순화)
    - remove: 새 CSV에 없는 기존 카드 id
  - `mergeSummary(plan) -> { add: number, update: number, remove: number }` (미리보기 "추가 · 변경 · 삭제"용. update 숫자는 내용이 실제로 달라진 카드만 센다)
  - `pruneSession(s: Session, removed: Set<string>) -> Session | null` 삭제된 id를 `cardIds`와 `quiz.order`에서 빼고, `quiz.results`에서도 뺀다. `quiz.index`는 앞쪽에서 빠진 개수만큼 줄인다. `studyIndex`는 `cardIds.length - 1` 이하로 자른다. 남은 카드가 0이면 `null`

- [ ] **Step 1: 실패하는 테스트 작성** `tests/deck.test.js`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planMerge, mergeSummary, pruneSession } from '../js/deck.js';
import { cardKey } from '../js/csv.js';

const card = (front, back) => ({ front, back, pron: '', pos: '', forms: [], collocations: [], example: '', example_ko: '', nuance: '', note: '' });
const stored = (front, back, status, starred = false) => ({ ...card(front, back), id: cardKey('D', front), deck: 'D', status, starred, wrongAt: status === 'wrong' ? 1 : null });

test('keeps progress when front differs only by case/space', () => {
  const plan = planMerge('D', [stored('abandon', '버리다', 'wrong', true)], [card('Abandon ', '포기하다'), card('new one', '새')]);
  assert.equal(plan.update.length, 1);
  assert.equal(plan.update[0].status, 'wrong');
  assert.equal(plan.update[0].starred, true);
  assert.equal(plan.update[0].back, '포기하다');
  assert.equal(plan.add[0].status, 'new');
  assert.deepEqual(plan.remove, []);
});

test('removes missing cards and summarizes real changes only', () => {
  const plan = planMerge('D', [stored('a', '1', 'right'), stored('b', '2', 'new')], [card('a', '1')]);
  assert.deepEqual(plan.remove, [cardKey('D', 'b')]);
  assert.deepEqual(mergeSummary(plan), { add: 0, update: 0, remove: 1 });
});

test('pruneSession keeps index in range', () => {
  const s = { deck: 'D', kind: 'dose', cardIds: ['a', 'b', 'c'], studyIndex: 2, studyDone: false,
    quiz: { order: ['b', 'a', 'c'], index: 2, results: { b: 'right', a: 'wrong' } } };
  const p = pruneSession(s, new Set(['a', 'c']));
  assert.deepEqual(p.cardIds, ['b']);
  assert.deepEqual(p.quiz, { order: ['b'], index: 1, results: { b: 'right' } });
  assert.equal(p.studyIndex, 0);
  assert.equal(pruneSession(s, new Set(['a', 'b', 'c'])), null);
});
```

- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL

- [ ] **Step 3: `js/deck.js` 구현** — 위 Interfaces대로.

- [ ] **Step 4: 통과 확인** — Run: `npm test` / Expected: PASS

- [ ] **Step 5: Commit** — `git commit -m "feat: deck merge planning"`

---

### Task 4: 백업 검증 (순수 함수)

**Files:**
- Create: `js/backup.js`, `tests/backup.test.js`

**Interfaces:**
- Produces:
  - `makeBackup({ decks, cards, sessions, settings }, now: Date) -> object` spec 9장 형식. `exportedAt = now.toISOString()`
  - `backupFileName(now: Date) -> string` `daily-dose-backup-YYYY-MM-DD.json` (로컬 날짜)
  - `validateBackup(obj: unknown) -> { ok: true, counts: { decks, cards } } | { ok: false, error: string }`
    - 오류 문구: `'Daily Dose 백업 파일이 아닙니다'` (`app` 불일치), `'지원하지 않는 백업 버전입니다'` (`schema !== 1`), `'백업 파일이 손상되었습니다'` (배열·객체 타입이 틀리거나 카드에 `id, deck, front, back, status` 중 하나가 없음)
  - `needsBackupReminder(lastBackupAt: number | null, hasDecks: boolean, now: number) -> boolean` 덱이 있고 (`lastBackupAt`이 null이거나 `BACKUP_REMIND_DAYS`일 초과)

- [ ] **Step 1: 실패하는 테스트 작성** `tests/backup.test.js`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, backupFileName, validateBackup, needsBackupReminder } from '../js/backup.js';

const data = { decks: [{ name: 'D' }], cards: [{ id: 'x', deck: 'D', front: 'a', back: 'b', status: 'new' }], sessions: [], settings: { dailyN: 10 } };

test('round trip validates', () => {
  const b = JSON.parse(JSON.stringify(makeBackup(data, new Date('2026-12-11T09:00:00Z'))));
  assert.deepEqual(validateBackup(b), { ok: true, counts: { decks: 1, cards: 1 } });
  assert.match(backupFileName(new Date(2026, 11, 11)), /^daily-dose-backup-2026-12-11\.json$/);
});

test('rejects wrong app, schema, broken card', () => {
  const b = makeBackup(data, new Date());
  assert.equal(validateBackup({ ...b, app: 'x' }).error, 'Daily Dose 백업 파일이 아닙니다');
  assert.equal(validateBackup({ ...b, schema: 2 }).error, '지원하지 않는 백업 버전입니다');
  assert.equal(validateBackup({ ...b, cards: [{ id: 'x' }] }).error, '백업 파일이 손상되었습니다');
  assert.equal(validateBackup(null).error, 'Daily Dose 백업 파일이 아닙니다');
});

test('reminder after 7 days or never, only with decks', () => {
  const day = 86400000;
  assert.equal(needsBackupReminder(null, true, 0), true);
  assert.equal(needsBackupReminder(null, false, 0), false);
  assert.equal(needsBackupReminder(0, true, 7 * day), false);
  assert.equal(needsBackupReminder(0, true, 7 * day + 1), true);
});
```

- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL
- [ ] **Step 3: `js/backup.js` 구현**
- [ ] **Step 4: 통과 확인** — Run: `npm test` / Expected: PASS
- [ ] **Step 5: Commit** — `git commit -m "feat: backup format and validation"`

---

### Task 5: IndexedDB 헬퍼

**Files:**
- Create: `js/db.js`

**Interfaces:**
- Produces:
  - `openDb() -> Promise<IDBDatabase>` 한 번 열고 캐시. `onupgradeneeded`에서 store 생성:
    - `decks` keyPath `name`
    - `cards` keyPath `id`, index `deck` on `deck`
    - `sessions` keyPath `['deck', 'kind']`, index `deck` on `deck`
    - `settings` keyPath `key` (값은 `{ key, value }`)
  - `tx(storeNames: string[], mode: 'readonly'|'readwrite', fn: (stores: Record<string, IDBObjectStore>) => Promise<T> | T) -> Promise<T>` 트랜잭션 `complete`에서 fn 결과로 resolve, `error`/`abort`에서 reject
  - `req(r: IDBRequest) -> Promise<any>`

`fn` 안에서는 `await req(...)`만 쓰고 다른 비동기 작업(fetch, setTimeout)을 하지 않는다. IndexedDB 트랜잭션은 이벤트 루프가 비면 자동으로 닫히기 때문이다. 이 규칙을 `tx` 위 주석 한 줄로 남긴다.

- [ ] **Step 1: `js/db.js` 구현**

- [ ] **Step 2: 브라우저에서 확인** — `npx serve .` 실행 후 `http://localhost:3000`에서 개발자 도구 콘솔:

```js
const { tx, req } = await import('./js/db.js');
await tx(['settings'], 'readwrite', s => req(s.settings.put({ key: 't', value: 1 })));
await tx(['settings'], 'readonly', s => req(s.settings.get('t')));
```
Expected: 마지막 줄이 `{key: 't', value: 1}`. Application 탭 → IndexedDB → `daily-dose`에 store 4개.

- [ ] **Step 3: Commit** — `git commit -m "feat: indexeddb helper"`

---

### Task 6: store (앱의 모든 데이터 작업)

**Files:**
- Create: `js/store.js`, `tests/fake-db.js`, `tests/store.test.js`

**Interfaces:**
- Consumes: `tx`, `req` (Task 5), Task 1~4의 모든 순수 함수
- Produces (모두 async). 화면 모듈은 이 함수들만 쓴다:
  - `getSettings() -> { dailyN: number|null, quizDirection: 'front'|'back', ttsAuto: boolean, theme: 'system'|'light'|'dark', currentDeck: string|null, lastBackupAt: number|null }` 없는 값은 기본값 (`dailyN: null`, `'front'`, `false`, `'system'`, `null`, `null`)
  - `setSetting(key, value) -> void`
  - `listDecks() -> Array<Deck & { progress: {total,right,wrong} }>` 이름순. `Deck = { name, source: 'repo'|'file', hash, importedAt, updatedAt }`
  - `getCards(deck) -> StoredCard[]`
  - `previewImport(deck, parsed: Card[]) -> { exists: boolean, add, update, remove }`
  - `importDeck(deck, source, hash, parsed: Card[]) -> void` 병합 결과 쓰기 + 모든 세션 `pruneSession` + deck 레코드 갱신, **한 트랜잭션**. 첫 덱이면 `currentDeck`도 설정
  - `getSession(deck, kind) -> Session | null`
  - `getOrCreateDose(deck) -> Session | null` 저장된 dose 세션이 있으면 그대로, 없으면 `buildDose`로 만들어 저장. 만들 카드가 없으면 `null` (덱 완료)
  - `nextDose(deck) -> Session | null` 기존 dose 세션을 버리고 새로 만든다
  - `startListSession(deck, kind: 'wrong'|'starred') -> Session | null` 저장된 세션이 있고 `isFinished`가 아니면 그대로, 아니면 현재 목록으로 snapshot (`wrong`: status wrong, `starred`: starred). 카드 0장이면 `null`
  - `restartListQuiz(deck, kind) -> Session` ⭐ "재도전" = 같은 cardIds로 `startQuiz`. ❌ "남은 틀린 카드 다시"는 `startListSession` 후 `startQuiz`
  - `saveSession(s: Session) -> void` (학습 위치, startQuiz 결과 저장)
  - `grade(deck, kind, cardId, result) -> { card: StoredCard, session: Session }` 카드 `applyGrade` + 세션 `answer`를 **한 트랜잭션**으로
  - `toggleStar(cardId) -> boolean` 새 값
  - `resetDeck(deck) -> void` 모든 카드 `status: 'new', wrongAt: null`, 그 덱 세션 전부 삭제. starred 유지
  - `deleteDeck(deck) -> void` deck, cards, sessions 삭제. `currentDeck`이었으면 남은 덱 이름순 첫 덱 또는 `null`
  - `exportAll() -> object` (`makeBackup`) 후 `lastBackupAt` 저장은 화면에서 공유 성공 시 `setSetting`
  - `restoreAll(backup) -> void` 검증 통과한 객체만 받는다. 모든 store를 비우고 채우기, **한 트랜잭션**

store 테스트를 위해 `js/store.js`는 `tx`, `req`를 `./db.js`에서 직접 import하지 않고 `export function useDb({ tx, req })`로 주입받을 수 있게 한다. 기본값은 `db.js`의 것. `tests/fake-db.js`는 `Map` 기반으로 `tx`, `req`와 `get/put/delete/getAll/index('deck').getAll/clear`만 흉내 낸다 (`req`는 값을 그대로 resolve).

- [ ] **Step 1: 실패하는 테스트 작성** `tests/store.test.js`

```js
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../js/store.js';
import { fakeDb } from './fake-db.js';
import { parseCsv } from '../js/csv.js';
import { startQuiz } from '../js/dose.js';

const csv = n => parseCsv('front,back\n' + Array.from({ length: n }, (_, i) => `w${i},뜻${i}`).join('\n')).cards;
beforeEach(() => store.useDb(fakeDb()));

test('import then dose of N, first deck becomes current', async () => {
  await store.setSetting('dailyN', 5);
  await store.importDeck('D', 'file', 'h', csv(12));
  assert.equal((await store.getSettings()).currentDeck, 'D');
  const s = await store.getOrCreateDose('D');
  assert.equal(s.cardIds.length, 5);
  assert.deepEqual(await store.getOrCreateDose('D'), s); // fixed until nextDose
});

test('grade persists card and session position together', async () => {
  await store.setSetting('dailyN', 5);
  await store.importDeck('D', 'file', 'h', csv(5));
  await store.saveSession(startQuiz(await store.getOrCreateDose('D')));
  const first = (await store.getSession('D', 'dose')).quiz.order[0];
  await store.grade('D', 'dose', first, 'wrong');
  const again = await store.getSession('D', 'dose');
  assert.equal(again.quiz.index, 1);
  assert.equal((await store.getCards('D')).find(c => c.id === first).status, 'wrong');
});

test('wrong cards carry into next dose', async () => {
  await store.setSetting('dailyN', 3);
  await store.importDeck('D', 'file', 'h', csv(10));
  const d1 = await store.getOrCreateDose('D');
  await store.grade('D', 'dose', d1.cardIds[0], 'wrong');
  const d2 = await store.nextDose('D');
  assert.ok(d2.cardIds.includes(d1.cardIds[0]));
});

test('reimport removes card from running dose', async () => {
  await store.setSetting('dailyN', 3);
  await store.importDeck('D', 'file', 'h', csv(3));
  assert.equal((await store.getOrCreateDose('D')).cardIds.length, 3);
  await store.importDeck('D', 'file', 'h2', csv(2)); // drops w2
  assert.equal((await store.getSession('D', 'dose')).cardIds.length, 2);
});

test('delete current deck picks next by name', async () => {
  await store.importDeck('B', 'file', 'h', csv(1));
  await store.importDeck('A', 'file', 'h', csv(1));
  await store.setSetting('currentDeck', 'B');
  await store.deleteDeck('B');
  assert.equal((await store.getSettings()).currentDeck, 'A');
});
```

- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL
- [ ] **Step 3: `tests/fake-db.js`, `js/store.js` 구현**
- [ ] **Step 4: 통과 확인** — Run: `npm test` / Expected: PASS (전체)
- [ ] **Step 5: Commit** — `git commit -m "feat: data store"`

---

### Task 7: 디자인 시스템 + 앱 셸 + 첫 실행

**Files:**
- Create: `index.html`, `css/tokens.css`, `css/app.css`, `js/router.js`, `js/app.js`, `js/screens/common.js`, `js/screens/icons.js`, `js/screens/onboarding.js`

**Interfaces:**
- Consumes: `getSettings`, `setSetting` (Task 6)
- Produces:
  - `common.js`: `stepperHtml(value) -> string`와 `bindStepper(root, onChange)` (`DAILY_N` 사용), `confirmSheet({ title, body, confirmLabel, danger }) -> Promise<boolean>`, `sessionHome(root, { mode: 'study'|'quiz' }) -> Promise<void>` (Dose / ❌ / ⭐ 목록, 덱 없음·덱 완료 화면 포함. Task 9, 10에서 채운다)
  - `js/router.js`: `route(path: string)` (해시 변경), `onRoute(handler: (path, params) => void)`. 라우트: `#/study`, `#/study/run/:kind`, `#/quiz`, `#/quiz/run/:kind`, `#/decks`, `#/settings`. `:kind`는 `dose|wrong|starred`
  - 각 화면 모듈: `export async function render(root: HTMLElement, params) -> void`
  - `app.js`: `refreshHeader()` (덱 선택 드롭다운, ⚙️ 점) export. 드롭다운을 바꾸면 `setSetting('currentDeck', name)` 후 현재 화면 다시 그리기. 학습·퀴즈 탭에서만 보인다

- [ ] **Step 1: 디자인 토큰과 아이콘** — `docs/design-system.md` 2~4장의 토큰을 그대로 `css/tokens.css`에 CSS 변수로 옮긴다 (라이트 `:root`, 다크 `[data-theme="dark"]`와 `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }`). 5장의 아이콘을 `js/screens/icons.js`에 만든다. 6장 컴포넌트(버튼, 탭 바, 헤더, 시트, 토스트, 스테퍼)의 기본 스타일을 `css/app.css`에 넣는다. 토큰을 바꿔야 하면 문서를 먼저 고친다

- [ ] **Step 2: `index.html` 작성** — head에 `viewport` (`width=device-width, initial-scale=1, viewport-fit=cover`), `apple-mobile-web-app-capable=yes`, `apple-mobile-web-app-status-bar-style=default`, `apple-touch-icon` → `./icons/icon-180.png`, `manifest` → `./manifest.webmanifest`, `theme-color`. body: 헤더(덱 선택 `<select>`, ⚙️ 버튼 `aria-label="설정"`), `<main id="view">`, 하단 `<nav>` 탭 3개(`aria-current`), `<script type="module" src="./js/app.js">`. 하단 탭과 헤더는 `env(safe-area-inset-*)` 여백

- [ ] **Step 3: `router.js`, `app.js`, `onboarding.js` 구현** — 시작 시 `getSettings().dailyN`이 `null`이면 onboarding만 그린다(탭 숨김). onboarding: "하루에 몇 장씩 외울까요?", `stepperHtml` 스테퍼(`DAILY_N` 범위·단계·처음 값), "시작하기" → `setSetting('dailyN', n)` → `#/decks`. 테마는 `document.documentElement.dataset.theme` (`system`이면 속성 제거). `navigator.storage?.persist?.()` 호출

- [ ] **Step 4: 브라우저 확인** — `npx serve .` → `http://localhost:3000`. Expected: 첫 화면이 목표량 선택, 시작하기 후 하단 탭 3개 표시, 새로고침해도 다시 묻지 않음. 개발자 도구에서 iPhone 크기로 노치 여백 확인

- [ ] **Step 5: Commit** — `git commit -m "feat: app shell, design tokens, onboarding"`

---

### Task 8: 덱 탭 (가져오기, 기본 덱, 진행도, 메뉴)

**Files:**
- Create: `js/screens/decks.js`, `decks/index.json`, `decks/sample.csv`
- Modify: `css/app.css`

**Interfaces:**
- Consumes: `decodeCsv`, `parseCsv` (Task 1), `listDecks`, `previewImport`, `importDeck`, `resetDeck`, `deleteDeck` (Task 6), `esc`
- Produces: `sha256Hex(text: string) -> Promise<string>` (`crypto.subtle.digest('SHA-256', ...)`, 16진수) in `decks.js`

- [ ] **Step 1: 확인용 덱 만들기** — `decks/sample.csv` 10장: 모든 필드가 찬 카드, `front`/`back`만 있는 카드, 쉼표·`""`·칸 안 줄바꿈이 든 카드, `forms`·`collocations`에 `|` 여러 개, 구동사(`look forward to`), `note`에 `<b>태그</b>` 글자. `decks/index.json`: `["sample.csv"]`

- [ ] **Step 2: 덱 목록 + 진행도** — spec 6.3 스케치대로. 진행 막대는 맞힘·틀림 두 구간, 막대 밑 글자 `120장 · 맞힘 45 · 틀림 8`. 막대에 `role="img"`와 같은 문장 `aria-label`

- [ ] **Step 3: CSV 가져오기** — `<input type="file" accept=".csv,text/csv">` → `file.arrayBuffer()` → `decodeCsv` → `parseCsv`. `fatal`이면 그 문구만 보여 주고 끝. 아니면 미리보기 시트: 덱 이름(파일명에서 `.csv` 제거), 카드 수, 오류 행 목록(`15행: front 없음`), 기존 덱이면 `추가 N · 변경 N · 삭제 N (진행 기록 포함)`, 삭제가 1 이상이면 확인 버튼을 `--wrong` 색으로. 확인 → `importDeck(name, 'file', await sha256Hex(text), cards)`

- [ ] **Step 4: 기본 덱** — 온라인이면 `fetch('./decks/index.json', {cache: 'no-store'})`. 각 파일: 설치 안 됨 → [추가], `source === 'repo'`이고 받은 CSV 해시가 다름 → [업데이트], 같음 → "최신", `source === 'file'` → "내 파일로 바뀜" + [추가]. 파일 요청은 `./decks/${encodeURIComponent(name)}`. 추가·업데이트도 3단계와 같은 미리보기를 거친다. `fetch` 실패나 `navigator.onLine === false`면 "기본 덱 목록은 인터넷 연결 시 표시" 한 줄

- [ ] **Step 5: 덱 메뉴 `⋯`** — 처음부터 다시(`resetDeck`), 삭제(`deleteDeck`). 둘 다 `confirm` 대신 `confirmSheet` (`danger: true`)("모든 진행 기록이 지워집니다")

- [ ] **Step 6: 브라우저 확인** — Expected: 기본 덱 sample 추가 → 10장·맞힘 0·틀림 0. `sample.csv`의 한 행을 지우고 새로고침 → [업데이트] → 미리보기 "삭제 1". 엑셀에서 "CSV(쉼표로 분리)"로 저장한 한글 파일 가져오기 → 뜻 정상. `note`의 `<b>`가 글자로 보임

- [ ] **Step 7: Commit** — `git commit -m "feat: decks tab with import and default decks"`

---

### Task 9: 학습 탭 + 공용 카드 + 스와이프

**Files:**
- Create: `js/screens/card.js`, `js/screens/study.js`
- Modify: `css/app.css`

**Interfaces:**
- Consumes: `getSettings`, `getOrCreateDose`, `startListSession`, `getSession`, `saveSession`, `toggleStar`, `getCards`, `listDecks` (Task 6), `esc`
- Produces (`card.js`):
  - `cardHtml(card: StoredCard, { face: 'study' | 'quiz-front' | 'quiz-revealed', direction: 'front'|'back' }) -> string`
    - study: front, pos 배지, pron, 🔊, ⭐, back, "더 보기" 접힘 영역(forms, collocations, example + example_ko, nuance, note 중 값 있는 것만. 모두 비면 "더 보기" 없음)
    - `wrong` 카드는 front 옆 **틀림** 배지 (글자)
    - 빈 필드 줄은 출력하지 않는다
  - `bindSwipe(el: HTMLElement, { onPrev, onNext }) -> void`

- [ ] **Step 1: 학습 탭 첫 화면** — `common.js`의 `sessionHome(root, {mode: 'study'})`을 구현한다. spec 6.1 스케치. 덱 없음 → "덱 탭에서 덱을 추가하세요"와 덱 탭 버튼. Dose 없음(`getOrCreateDose` → null) → "덱 완료 🎉" + 처음부터 다시 버튼(`resetDeck` 확인 시트 재사용). ❌·⭐ 줄: 현재 개수, 진행 중 세션이 있으면 "이어하기 3/8", 0장이면 비활성

- [ ] **Step 2: 학습 화면 `#/study/run/:kind`** — `cardIds[studyIndex]` 카드 표시, 아래 `3 / 10`, 이전/다음 버튼(44pt). 이동할 때마다 `saveSession({...s, studyIndex})`. 마지막 카드에서 다음 → `studyDone: true` 저장 후 "퀴즈 풀기 ▶" (→ `#/quiz/run/:kind`) 화면. ⭐ 탭 → `toggleStar`

- [ ] **Step 3: 모션·제스처** — `apple-design` skill을 호출해 카드 스와이프(손가락을 따라 움직이고, 놓으면 속도·거리로 다음/원위치 결정, 스프링 복귀), "더 보기" 펼침, 시트 등장 모션을 정한다. pointer events로 구현, 세로 스크롤과 충돌하지 않게 가로 이동이 우세할 때만 스와이프. `prefers-reduced-motion: reduce`면 페이드만. 시간 범위는 `docs/design-system.md` 7장 안에서 정하고, 정한 값을 그 문서 7장에 기록한다. 카드 레이아웃은 6.1장

- [ ] **Step 4: 브라우저 확인** — Expected: sample 덱에서 학습 시작, 스와이프와 버튼 이동, 앱 새로고침 후 같은 카드에서 이어짐, 빈 필드 숨김, ⭐ 토글 후 첫 화면 ⭐ 개수 변화

- [ ] **Step 5: Commit** — `git commit -m "feat: study tab"`

---

### Task 10: 퀴즈 탭 + 결과 화면

**Files:**
- Create: `js/screens/quiz.js`
- Modify: `css/app.css`

**Interfaces:**
- Consumes: `cardHtml` (Task 9), `startQuiz`, `quizDone`, `quizSummary` (Task 2), `getOrCreateDose`, `nextDose`, `startListSession`, `restartListQuiz`, `getSession`, `saveSession`, `grade`, `toggleStar` (Task 6)

- [ ] **Step 1: 퀴즈 탭 첫 화면** — `sessionHome(root, {mode: 'quiz'})`를 그대로 쓴다 (새 목록 코드 없음). 진입 시 세션 `quiz`가 null이면 `startQuiz` 후 `saveSession`

- [ ] **Step 2: 퀴즈 카드** — `quiz.order[quiz.index]` 카드를 `quiz-front`로. 카드 탭 → `quiz-revealed` (뜻 + 더 보기). [틀렸다] [맞았다]는 **처음부터 활성**. 누르면 `grade(...)` → 다음 카드. 방향 설정 `back`이면 앞면에 `back`. 진행 표시 `4 / 10`

- [ ] **Step 3: 결과 화면** — `quizDone`이면: `맞았다 N · 틀렸다 N`.
  - dose: [재도전] (`startQuiz` 같은 cardIds) / [다음 Dose] (`nextDose`, null이면 덱 완료 화면)
  - wrong: [남은 틀린 카드 다시] (`startListSession` → 0장이면 "틀린 카드가 없어요" → `startQuiz`) / [닫기]
  - starred: [재도전] (`restartListQuiz`) / [닫기]

- [ ] **Step 4: 브라우저 확인** — Expected: 10장 중 3장 틀렸다 → 결과 "맞았다 7 · 틀렸다 3" → 다음 Dose에 그 3장 포함. 재도전에서 틀렸던 카드에 **틀림** 배지, 맞았다 누르면 ❌ 개수 감소. 퀴즈 중간 새로고침 → 같은 위치. ❌ 퀴즈 중 맞힌 카드도 그 판 끝까지 순서에 남음

- [ ] **Step 5: Commit** — `git commit -m "feat: quiz tab with results"`

---

### Task 11: 발음 듣기

**Files:**
- Create: `js/tts.js`
- Modify: `js/screens/card.js`, `js/screens/study.js`, `js/screens/quiz.js`

**Interfaces:**
- Produces:
  - `ttsReady() -> Promise<boolean>` 영어 음성(`lang`이 `en`으로 시작) 존재 여부. `getVoices()`가 비어 있으면 `voiceschanged`를 최대 1초 기다림
  - `speak(text: string) -> void` 진행 중 발화 `cancel()` 후 `TTS_LANG` 발화

- [ ] **Step 1: `js/tts.js` 구현**
- [ ] **Step 2: 연결** — 🔊 버튼 → `speak(card.front)`. `ttsReady()`가 false면 🔊 `disabled`. 자동 재생 설정이 켜져 있으면 카드가 바뀔 때 `speak`. 퀴즈 방향 `back`이고 아직 안 뒤집었으면 🔊를 그리지 않고 자동 재생도 하지 않는다
- [ ] **Step 3: 브라우저 확인** — Expected: 🔊 누르면 영어로 읽음, 자동 재생 켬 → 다음 카드에서 읽음, 뜻→단어 퀴즈에서 뒤집기 전 🔊 없음
- [ ] **Step 4: Commit** — `git commit -m "feat: pronunciation"`

---

### Task 12: 설정 + 백업/복원

**Files:**
- Create: `js/screens/settings.js`
- Modify: `js/app.js` (⚙️ 점)

**Interfaces:**
- Consumes: `getSettings`, `setSetting`, `exportAll`, `restoreAll`, `listDecks` (Task 6), `backupFileName`, `validateBackup`, `needsBackupReminder` (Task 4), `stepperHtml`, `confirmSheet` (Task 7)

- [ ] **Step 1: 설정 화면** — spec 6.4 항목 순서대로. 하루 목표량 `stepperHtml` ("다음 Dose부터 적용" 안내), 퀴즈 방향, 자동 재생, 화면 모드, 마지막 백업("12일 전"/"아직 없음"), 앱 버전 (Task 13의 `getVersion()`, 오프라인이거나 SW가 없으면 "-")

- [ ] **Step 2: 내보내기** — `JSON.stringify(await exportAll())` → `new File([..], backupFileName(new Date()), {type: 'application/json'})`. `navigator.canShare?.({files: [file]})`면 `navigator.share({files: [file]})`, 아니면 `<a download>`. 공유가 resolve되거나 다운로드 링크를 누른 뒤 `setSetting('lastBackupAt', Date.now())`. 공유 취소(`AbortError`)면 갱신하지 않는다

- [ ] **Step 3: 복원** — 파일 선택 → `JSON.parse` 실패 또는 `validateBackup` 실패면 그 오류 문구만 보여 주고 아무것도 바꾸지 않는다. 통과 → 확인 시트 "덱 N개, 카드 N장으로 전부 교체합니다" → `restoreAll` → 앱 다시 그리기 (`location.reload()`)

- [ ] **Step 4: ⚙️ 점** — `refreshHeader()`에서 `needsBackupReminder(lastBackupAt, decks.length > 0, Date.now())`면 ⚙️ 옆 점 + `aria-label="설정, 백업 필요"`

- [ ] **Step 5: 브라우저 확인** — Expected: 내보낸 파일을 복원하면 진행도 그대로, 다른 JSON 파일은 "Daily Dose 백업 파일이 아닙니다", 다크 모드 전환 즉시 반영

- [ ] **Step 6: Commit** — `git commit -m "feat: settings and backup"`

---

### Task 13: 오프라인 (service worker, manifest, 업데이트)

**Files:**
- Create: `sw.js`, `manifest.webmanifest`, `icons/icon-180.png`, `icons/icon-192.png`, `icons/icon-512.png`, `tests/assets.test.js`
- Modify: `js/app.js`

- [ ] **Step 1: 아이콘** — 단색 배경 + 글자 "D" 수준의 단순한 아이콘 3개 (PNG, 투명 배경 없이)

- [ ] **Step 2: `manifest.webmanifest`** — `name: "Daily Dose"`, `short_name: "Daily Dose"`, `start_url: "./"`, `scope: "./"`, `display: "standalone"`, `background_color`, `theme_color`(tokens의 `--bg`), icons 192/512

- [ ] **Step 3: `sw.js`** — 상단 `const VERSION = 'v1'`, `const CACHE = \`daily-dose-${VERSION}\``, `const ASSETS = ['./', './index.html', ...]` 앱 셸 파일 전부(아이콘, manifest, css, js, js/screens 포함. `decks/`와 `tests/`는 제외). `install`: `addAll(ASSETS)` (skipWaiting 하지 않음). `activate`: `daily-dose-`로 시작하고 `CACHE`가 아닌 캐시 삭제, `clients.claim()`. `fetch`: GET이고 같은 origin이며 경로에 `/decks/`가 없으면 cache-first(`caches.match(req, {ignoreSearch: true})`), 내비게이션 요청은 `./index.html`로 응답. `message`가 `'skipWaiting'`이면 `self.skipWaiting()`, `'version'`이면 `event.source.postMessage({ version: VERSION })`. `sw.js`는 module이 아닌 classic worker라 `config.js`를 import하지 않는다. 캐시 접두어 `'daily-dose-'`만 예외로 여기 한 번 더 적고, `assets.test.js`가 `config.js`의 `CACHE_PREFIX`와 같은지 확인한다

- [ ] **Step 3-1: `tests/assets.test.js`** — `sw.js`를 텍스트로 읽어 `ASSETS` 배열과 캐시 접두어를 정규식으로 뽑는다. 테스트 2개: (1) `index.html`, `manifest.webmanifest`, `css/`, `js/`, `icons/` 아래 모든 파일이 `ASSETS`에 있고 없는 파일은 없다, (2) 접두어 === `CACHE_PREFIX`. Run: `npm test` / Expected: PASS. 새 파일을 추가하고 `ASSETS`를 잊으면 이 테스트가 실패한다

- [ ] **Step 4: 등록, 버전 조회, 업데이트 토스트 (`app.js`)** — `export function getVersion() -> Promise<string>`: `navigator.serviceWorker.controller`에 `'version'`을 보내고 응답을 1초까지 기다린다. — `navigator.serviceWorker.register('./sw.js')`. `reg.waiting`이 있거나 `updatefound` 후 새 워커가 `installed`이고 기존 controller가 있으면 토스트 "새 버전이 있어요 [업데이트]" → `waiting.postMessage('skipWaiting')`. `controllerchange`에서 한 번만 `location.reload()`

- [ ] **Step 5: 브라우저 확인** — Expected: 개발자 도구 Network → Offline 후 새로고침해도 앱이 열림. `sw.js`의 `VERSION`을 `v2`로 바꾸고 새로고침 → 토스트 → 업데이트 후 설정의 버전 `v2`, Cache Storage에 `daily-dose-v2`만 남음. 확인 후 `v1`로 되돌림

- [ ] **Step 6: Commit** — `git commit -m "feat: offline support and updates"`

---

### Task 14: 배포, 실기기 확인, HIG 리뷰

**Files:**
- Create: `docs/DEPLOY.md`

- [ ] **Step 1: `docs/DEPLOY.md` 작성** — 배포 체크리스트: `npm test` 통과, `sw.js`의 `VERSION` 올리기, 새 파일을 `ASSETS`에 추가(`npm test`가 빠뜨림을 잡는다), 새 덱은 `decks/`에 CSV 넣고 `decks/index.json`에 파일명 추가. GitHub 설정: Settings → Pages → Deploy from a branch → `main` / `/ (root)`

- [ ] **Step 2: 배포** — `main`에 merge 후 `https://<user>.github.io/daily-dose/` 접속 확인

- [ ] **Step 3: 실기기 체크 (아이폰)** — 하나씩 확인하고 결과를 `docs/DEPLOY.md` 아래 "확인 기록"에 날짜와 함께 적는다
  - Safari 공유 → 홈 화면에 추가 → 첫 실행 목표량 선택
  - 기본 덱 추가 후 비행기 모드에서 실행, 학습·퀴즈 동작
  - 퀴즈 3장째에서 앱 스와이프 종료 → 다시 열면 3장째(2장 채점 저장)
  - 파일 앱에서 UTF-8 CSV, 엑셀 CP949 CSV 가져오기
  - 백업 → 공유 시트 "파일에 저장" → 홈 화면 앱 삭제 → 다시 추가 → 복원
  - 🔊 무음 스위치 켬/끔, 자동 재생
  - `VERSION` 올려 배포 → 앱에서 업데이트 토스트
  - 다크 모드, 설정 → 손쉬운 사용 → 더 큰 텍스트, VoiceOver로 탭·카드·버튼 읽힘

- [ ] **Step 4: HIG 리뷰** — `apple-design-dickwu` skill로 학습 카드, 퀴즈 카드, 결과, 덱 탭, 설정 화면 스크린샷(아이폰 크기)과 `css/app.css`를 리뷰받는다. 그 전에 `docs/design-system.md` 8장 접근성 체크리스트를 직접 확인한다. Critical 항목은 고치고 다시 확인, 나머지는 `docs/DEPLOY.md`의 "다음에 할 것"에 적는다

- [ ] **Step 5: Commit** — `git commit -m "docs: deploy checklist and device check"`
