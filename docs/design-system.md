# Daily Dose 디자인 시스템

작성일: 2026-12-11
근거: `ui-ux-pro-max` skill 검색 결과 + 설계 문서(`docs/superpowers/specs/2026-12-11-daily-dose-design.md`) 12장
적용 파일: `css/tokens.css` (토큰), `css/app.css` (컴포넌트)

## 1. 방향

**차분하고 집중되는 학습 도구.** 매일 몇 분씩 여는 앱이라 눈이 편하고, 카드 위 단어 하나에 시선이 모여야 한다.

- 스타일: **Minimalism** (ui-ux-pro-max `--design-system`, variance 2 / motion 3 / density 3 결과). 여백 넉넉히, 장식 없음, 그림자 대신 면 색 차이로 위계
- 색: **Productivity Tool 팔레트(teal)**를 바탕으로, 흰 배경 위 글자 명암비 4.5:1을 넘도록 한 단계 진하게 조정
- 글꼴: **시스템 글꼴** (iOS의 SF Pro + Apple SD Gothic Neo). 오프라인·용량 0·한글 품질 때문

### 검색 결과에서 채택하지 않은 것과 이유

| 추천 | 채택 안 함 이유 |
|---|---|
| Language Learning App → Claymorphism, Vibrant & Block-based, 국기 색 | 아이 대상·게임형 톤. "차분하고 꾸준히" 콘셉트와 반대 |
| 글꼴 Baloo 2 + Comic Neue | 아이용 글꼴. 외부 웹폰트는 오프라인·용량 조건에도 맞지 않음 |
| "Dark mode 피하기" | 사용자가 다크 모드를 요구함 |
| GSAP 모션 코드 | 외부 라이브러리 금지. 모션은 CSS transition + pointer events (apple-design skill이 정함) |
| Landing page 패턴(Hero, Social proof) | 앱 화면이라 해당 없음 |

## 2. 색 토큰

모든 컴포넌트는 아래 의미 토큰만 쓴다. 화면 코드에 hex 값을 직접 쓰지 않는다.

| 토큰 | 라이트 | 다크 | 용도 |
|---|---|---|---|
| `--bg` | `#F2F4F3` | `#0E1413` | 화면 배경 |
| `--surface` | `#FFFFFF` | `#18211F` | 카드, 시트, 탭 바 |
| `--surface-2` | `#E8EDEC` | `#222D2B` | 눌림 상태, 진행 막대 바탕, 입력 칸 |
| `--text` | `#142321` | `#E8EFED` | 본문, 단어 |
| `--text-2` | `#4B5B59` | `#A3B3B0` | 보조 글자 (발음, 품사, 카운트) |
| `--sep` | `#C9D3D1` | `#3A4846` | 구분선 (장식) |
| `--accent` | `#0F766E` | `#2DD4BF` | 주요 버튼, 선택된 탭, 링크, 포커스 링 |
| `--on-accent` | `#FFFFFF` | `#04201C` | accent 위 글자 |
| `--right` | `#15803D` | `#4ADE80` | 맞았다, 맞힘 진행 구간 |
| `--wrong` | `#C2410C` | `#FB923C` | 틀렸다, 틀림 배지, 틀림 진행 구간, 위험 확인 버튼 |
| `--on-status` | `#FFFFFF` | `#04201C` | right / wrong 위 글자 |
| `--star` | `#B45309` | `#FBBF24` | ⭐ 켜짐 |
| `--scrim` | `rgb(0 0 0 / .32)` | `rgb(0 0 0 / .56)` | 시트 뒤 배경 |

검증한 명암비 (WCAG):

- `--text`, `--text-2`, `--accent`, `--right`, `--wrong`, `--star`: `--surface`와 `--bg` 모두에서 4.5:1 이상 (라이트 최저 4.54, 다크 최저 7.27)
- `--on-accent`·`--on-status` 위 글자: 라이트 5.0 이상, 다크 7.5 이상
- `--sep`는 장식용이라 기준 없음. 정보를 담는 경계(입력 칸 테두리 등)에는 쓰지 않는다

틀림을 빨강 대신 **진한 주황**으로 둔다. 학습 앱에서 빨강은 혼나는 느낌이 강하다. 색만으로 구분하지 않도록 틀림은 항상 글자 배지를 함께 쓴다.

테마 적용: 라이트는 `:root`, 다크는 `[data-theme="dark"]`와 `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ... } }`. 설정 "시스템"이면 `data-theme` 속성을 지운다. `<meta name="theme-color">`도 테마에 맞춰 바꾼다.

## 3. 글꼴

```css
--font: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif;
```

| 토큰 | 크기 / 줄 높이 / 굵기 | 용도 |
|---|---|---|
| `--type-word` | 34px / 1.2 / 700 | 카드의 영어 단어 (`front`) |
| `--type-title` | 22px / 1.3 / 700 | 화면 제목, 결과 숫자 |
| `--type-body` | 17px / 1.5 / 400 | 뜻, 본문, 버튼 |
| `--type-callout` | 15px / 1.45 / 400 | 상세 블록 내용 (변형, 짝꿍, 예문, 뉘앙스, 메모) |
| `--type-caption` | 13px / 1.35 / 500 | 카운트 `3 / 10`, 배지, 진행 글자 |

- 크기는 `rem`으로 쓰고 `html { font-size: 106.25%; font: -apple-system-body }`. 1rem = 본문 17px. iOS에서는 설정 → 손쉬운 사용 → 더 큰 텍스트(Dynamic Type)를 따라 함께 커지고, `-apple-system-body`를 모르는 브라우저는 17px에 머문다
- 토큰 크기는 px÷17로 적는다: `calc(34rem / 17)` = 기본 글자 크기에서 34px
- 긴 단어·구동사: `--type-word`는 `overflow-wrap: anywhere`, 두 줄까지 허용하고 줄어들게 하지 않는다
- 발음 기호 `pron`은 `--type-body` + `--text-2`. 예문 번역 `example_ko`는 `--type-callout` + `--text-2`
- 12px 미만 글자는 쓰지 않는다

## 4. 간격, 모서리, 크기

| 토큰 | 값 |
|---|---|
| `--space-1` … `--space-6` | 4, 8, 12, 16, 24, 32px |
| `--radius-s` | 8px (배지, 입력) |
| `--radius-m` | 14px (버튼, 목록 행) |
| `--radius-l` | 22px (카드, 시트 위쪽) |
| `--tap` | 44px (모든 터치 영역 최소) |
| `--icon` | 24px (아이콘), 탭 바 아이콘 26px |
| `--tabbar-h` | 49px + `env(safe-area-inset-bottom)` (최소 높이, 큰 글자에서는 늘어난다) |
| `--header-h` | 52px (헤더 최소 높이, 위쪽 safe area 별도) |
| `--btn-h` | 50px (기본 버튼 높이) |
| `--grade-h` | 52px (채점 버튼 높이) |
| `--dot` | 8px (백업 알림 점) |
| `--bar-h` | 8px (진행 막대 높이) |
| `--icon-s` | `calc(20rem / 17)` (글자 옆 작은 아이콘, 기본 20px) |
| `--hairline` | 1px (구분선) |
| `--border` | 1.5px (틀림 배지 테두리) |
| `--border-strong` | 2px (포커스 링, 강조 테두리) |
| `--sheet-max` | 85vh (시트 최대 높이) |

- 화면 좌우 여백 `--space-4`, 카드 안쪽 여백 `--space-5`
- 그림자는 쓰지 않는다. 카드는 `--surface` on `--bg`로 구분 (다크에서도 같은 방식)

## 5. 아이콘과 이모지

**화면에는 이모지를 쓰지 않는다.** 아이콘 자리는 SVG, 그 밖은 글자. 이모지는 플랫폼마다 모양이 다르고 색 토큰을 못 따르며 화면을 가볍게 만든다 (ui-ux-pro-max pro-rules).

### 아이콘으로 쓰는 곳 (12개, 이것만)

| 키 (`ICON`) | Lucide 이름 | 쓰는 곳 | `aria-label` |
|---|---|---|---|
| `settings` | settings | 헤더 우측 설정 | 설정 |
| `star` | star | 별표 토글 (꺼짐 윤곽, 켜짐 채움 + `--star`) | 별표, `aria-pressed` |
| `speaker` | volume-2 | 발음 듣기 | 발음 듣기 |
| `chevronLeft` | chevron-left | 이전 카드, 뒤로 가기 (`‹ 학습`, 글자와 함께) | 이전 카드 / (뒤로 가기는 글자가 이름) |
| `chevronRight` | chevron-right | 다음 카드, 목록 행 끝 화살표(장식) | 다음 카드 |
| `chevronDown` | chevron-down | 덱 선택, 퀴즈 더 보기 (글자와 함께, 장식) | - |
| `study` | book-open | 하단 탭 학습 (글자와 함께) | - |
| `quiz` | circle-check | 하단 탭 퀴즈 (글자와 함께) | - |
| `decks` | layers | 하단 탭 덱 (글자와 함께) | - |
| `more` | ellipsis | 덱 메뉴 | 덱 메뉴 |
| `minus` | minus | 목표량 스테퍼 | 줄이기 |
| `plus` | plus | 목표량 스테퍼 | 늘리기 |

### 글자로만 쓰는 곳

- 학습·퀴즈 첫 화면 목록: "틀린 카드 12장", "별표한 카드 5장" (앞에 아이콘 없음, 끝에 장식 화살표만)
- 상태: "틀림" 배지, "맞았다 / 틀렸다", "맞힘 45 · 틀림 8"
- 버튼: 학습 시작, 퀴즈 풀기, 재도전, 다음 Dose, CSV 가져오기, 추가, 업데이트, 닫기, 취소
- 화면 문구: "덱 완료", "새 버전이 있어요", "탭해서 뜻 보기"
- 설계 문서 스케치의 ▶ ✕ ☆ 같은 기호는 자리 표시일 뿐, 화면에 그대로 쓰지 않는다

### 구현

- **`js/screens/icons.js` (작성 완료):** lucide-static 1.90.0 (ISC License)의 SVG 내부 도형만 복사해 넣은 파일. 의존성 없음, 오프라인 동작. 파일 맨 위에 출처와 라이선스 주석
- 사용법: `icon(name, { filled = false }) -> string`. `<svg class="icon" ... aria-hidden="true">`를 돌려준다. 이름(접근 가능한 이름)은 아이콘을 감싼 버튼의 `aria-label`이 맡는다
- 크기는 CSS `.icon { width: var(--icon); height: var(--icon) }`, 탭 바는 26px. 선 굵기 2px, `stroke="currentColor"`라 색은 부모 글자색을 따른다
- 아이콘을 더 추가할 때: `npm pack lucide-static`으로 받아 `icons/<name>.svg`의 `<svg>` 안쪽 도형만 `ICON`에 한 줄로 추가. 같은 위계에서 채움/윤곽을 섞지 않는다 (별표 켜짐만 예외)

## 6. 컴포넌트

### 6.1 카드 (학습·퀴즈 공용)

**학습 카드: 모든 정보를 처음부터 펼쳐서 보여 준다.** 더 보기 버튼 없음.

```
┌───────────────────────────────┐  --surface, --radius-l, padding --space-5
│ abandon  [v.]           ☆     │  --type-word / pos 배지 / 별 (44px 영역)
│ /əˈbændən/              🔈    │  --type-body --text-2 / 스피커
│ 버리다, 포기하다                │  --type-body --text
│ ───────────────────────────── │  --sep
│ 변형    abandoned · abandoning │  ┐
│ 짝꿍    abandon a plan         │  │ 상세 블록: 왼쪽 작은 제목
│         abandon hope           │  │ (--type-caption --text-2),
│ 예문    They abandoned the car.│  │ 오른쪽 내용 (--type-callout --text)
│         그들은 차를 버리고 떠났다. │  │ 예문 번역은 --text-2
│ 뉘앙스  완전히 손을 떼는 느낌     │  │
│ 메모    …                      │  ┘
└───────────────────────────────┘
        ‹    3 / 10    ›
```

- 카드는 헤더와 하단 탭 사이를 채우는 고정 높이. 내용이 넘치면 **카드 안에서만 세로 스크롤** (`overflow-y: auto`, `overscroll-behavior: contain`). 화면 전체는 스크롤하지 않는다
- **좌우 스와이프 = 이전/다음 카드.** 가로 이동이 세로 이동보다 클 때만 스와이프로 판단해서 세로 스크롤과 겹치지 않게 한다 (`touch-action: pan-y`). 카드 아래 ‹ › 버튼도 같은 일을 한다
- 상세 블록 순서: 변형(`forms`, `·`로 이어서) → 짝꿍(`collocations`, 한 줄에 하나) → 예문 + 번역 → 뉘앙스 → 메모. 값이 빈 항목은 줄째 숨기고, 모두 비면 구분선도 숨긴다
- 상세 블록의 줄 간격은 `--space-3`. 위계는 단어 > 뜻 > 상세 순서로 크기와 색으로만 만든다
- 카드가 바뀌면 스크롤 위치는 맨 위로

**퀴즈 카드: 앞면은 단어만, 뒤집으면 뜻이 크게 + 상세는 접기.**

- 앞면: 단어 블록만, 가운데 `탭해서 뜻 보기` (`--type-callout --text-2`). 카드 전체가 `<button>` 역할 (`aria-expanded`)
- 뒤집은 뒤: 뜻(`--type-title`) 아래에 글자 버튼 `더 보기 ⌄` (전체 너비, 44px, `aria-expanded`). 펼치면 학습 카드와 같은 상세 블록. 상세가 모두 비면 더 보기 없음
- 퀴즈도 내용이 넘치면 카드 안에서 세로 스크롤

**공통**

- 틀림 배지: 단어 옆, `--wrong` 테두리 1.5px + `--wrong` 글자 "틀림", `--radius-s`, `--type-caption`

### 6.2 채점 버튼 (퀴즈)

```
[   틀렸다   ]  [   맞았다   ]
```

- 화면 아래, 탭 바 위에 고정. 두 버튼 같은 너비, 높이 52px, 간격 `--space-3`
- 틀렸다: `--surface` 바탕 + `--wrong` 글자·테두리 2px. 맞았다: `--right` 바탕 + `--on-status` 글자
- 엄지 위치를 고려해 **맞았다를 오른쪽**에 둔다
- 누름 피드백: 100ms 안에 `--surface-2` 또는 밝기 92%로. 크기는 바꾸지 않는다

### 6.3 기본 버튼

| 종류 | 모양 | 예 |
|---|---|---|
| 주요 | `--accent` 바탕, `--on-accent` 글자, 높이 50px, 전체 너비 | 학습 시작, 다음 Dose, 시작하기 |
| 보조 | `--surface-2` 바탕, `--text` 글자 | 재도전, 닫기, 취소 |
| 위험 | `--wrong` 바탕, `--on-status` 글자 | 삭제, 처음부터 다시 확인, 삭제가 있는 병합 확인 |
| 글자 | 바탕 없음, `--accent` 글자, 44px 영역 | 퀴즈의 더 보기, 덱 탭으로 |

비활성: `disabled` 속성 + 불투명도 .4. 눌러도 반응 없음.

### 6.4 하단 탭 바

- 탭 3개(학습 · 퀴즈 · 덱), 아이콘 26px + 글자 `--type-caption`. 선택 = `--accent`, 나머지 = `--text-2`
- `--surface` 바탕, 위쪽 `--sep` 1px. 높이 49px + 홈 인디케이터 여백
- `<nav aria-label="주 메뉴">` 안의 링크, 선택 탭에 `aria-current="page"`

### 6.5 헤더

- 왼쪽: 덱 선택 (`<select>`를 글자 + ⌄ 모양으로, 학습·퀴즈 탭 첫 화면만). 하위 화면에서는 그 자리에 **뒤로 가기** `‹ 학습` (chevronLeft 아이콘 + 이전 화면 이름, `--accent` 글자, 44px 영역). 홈 화면 앱에는 브라우저 뒤로 가기가 없어서 필수. 가운데 비움. 오른쪽: 설정 아이콘 버튼 44px
- 백업 알림 점: 설정 아이콘 오른쪽 위 8px 원, `--wrong`. `aria-label="설정, 백업 필요"`
- 위쪽 `env(safe-area-inset-top)` 여백

### 6.6 세션 목록 행 (학습·퀴즈 첫 화면)

```
┌──────────────────────────────┐
│ 오늘의 Dose          3 / 10  │
│ [      학습 이어하기      ]   │  ← 주요 버튼
├──────────────────────────────┤
│ ✕ 틀린 카드        12장   ›  │  ← 행 44px 이상, 전체가 링크
│ ☆ 표시한 카드       5장   ›  │
└──────────────────────────────┘
```

- 0장인 행은 `aria-disabled="true"` + `--text-2`

### 6.7 진행 막대 (덱 탭)

- 높이 8px, `--radius-s`, 바탕 `--surface-2`. 맞힘 구간 `--right`, 이어서 틀림 구간 `--wrong`
- 아래 글자 `120장 · 맞힘 45 · 틀림 8` (`--type-caption --text-2`). 막대는 `role="img"` + 같은 문장 `aria-label`. 색만으로 정보를 주지 않는다

### 6.8 시트 (확인, 가져오기 미리보기)

- 아래에서 올라오는 시트. `--surface`, 위쪽 모서리 `--radius-l`, 뒤에 `--scrim`
- 제목 `--type-title`, 설명 `--type-body`, 버튼은 아래에 세로로 (주요 또는 위험이 위, 취소가 아래)
- 열리면 제목에 포커스, 닫히면 연 버튼으로 포커스 복귀. `role="dialog" aria-modal="true"`, Esc / scrim 탭으로 닫기 (위험 시트는 scrim 탭으로 닫히지 않음)

### 6.8-1 가져오기 미리보기 시트

- 맨 위 덱 이름 입력칸 (라벨 "덱 이름" 항상 표시, 높이 44px, `--surface-2` 바탕, `--radius-s`, 최대 40자). 오류("이미 있는 이름이에요" 등)는 칸 바로 아래 `--wrong` 글자
- 그 아래 상태 한 줄: "새 덱 · 카드 120장" 또는 "기존 덱에 합칩니다 · 추가 3 · 변경 1 · 삭제 2"
- 삭제가 있으면 삭제될 카드 목록 (최대 20줄, 줄마다 front + 틀림 배지 + 채운 별), 확인 버튼은 위험 스타일
- 오류 행은 접힌 목록 "건너뛴 행 2개 ⌄"

### 6.9 토스트 (새 버전)

- 탭 바 위 `--space-3`, `--text` 바탕 + `--surface` 글자(반전), `--radius-m`. 글자 + 오른쪽 글자 버튼 "업데이트"
- `role="status"`. 자동으로 사라지지 않는다 (사용자가 누르거나 닫을 때까지)

### 6.10 스테퍼 (하루 목표량)

```
   [ − ]    10장    [ + ]
```

- 버튼 각 44px 원, `--surface-2`. 값 `--type-title`. 범위 끝에서 해당 버튼 비활성
- `role="group" aria-label="하루 목표량"`, 값에 `aria-live="polite"`

## 7. 모션 기준

범위는 아래 표, 실제 값(`apple-design` skill로 정함)은 표 아래 "정한 값".

| 상황 | 시간 |
|---|---|
| 누름 피드백 | 80–120ms |
| 퀴즈 카드 뒤집기, 퀴즈 더 보기 펼치기 | 200–280ms |
| 카드 넘기기(스와이프 완료) | 250–350ms, 스프링 |
| 시트 열기 / 닫기 | 300ms / 220ms (닫힘이 더 빠르게) |

- 토큰: `--dur-press` .1s, `--dur-open` .3s, `--dur-close` .22s (JS도 `--dur-close`를 읽어 시트를 치운다). reduced-motion에서는 셋 다 .12s
- `transform`과 `opacity`만 움직인다 (`width`, `height`, `top` 애니메이션 금지)
- `prefers-reduced-motion: reduce`: 이동 대신 120ms 페이드

**정한 값 (Task 9, apple-design)**

| 토큰 | 값 | 쓰임 |
|---|---|---|
| `--dur-swipe-out` | .14s | 스와이프 확정: 현재 카드가 놓은 자리에서 화면 밖으로 (`--ease-settle`) |
| `--dur-swipe-in` | .16s | 새 카드가 반대쪽에서 들어옴. 나가기+들어오기 = 300ms. 놓았다가 제자리로 돌아가는 스프링 복귀는 두 값의 합 300ms |
| `--dur-flip` | .24s | 퀴즈 뒤집기(뜻이 아래에서 떠오름), 더 보기 펼침(투명도+살짝 위로) |
| `--ease-settle` | `cubic-bezier(.2, .9, .3, 1)` | 감쇠비 1.0에 가까운 부드러운 정착 (오버슈트 없음) |
| `--ease-spring` | `cubic-bezier(.34, 1.35, .64, 1)` | 감쇠비 약 .8: 놓았을 때 원위치 복귀에만 (가속이 있었던 제스처) |

- 카드는 드래그 중 손가락과 1:1 (잡은 위치 유지). 가로 이동이 10px을 넘고 세로보다 클 때만 스와이프로 확정하고 그때 포인터를 잡는다. 놓을 때 속도로 멈출 위치를 투영한다: `dx + v·0.998/(1−0.998)/1000` (v는 최근 100ms 평균 px/s). 투영 거리가 카드 너비의 절반을 넘으면 다음/이전, 아니면 복귀 (값은 `config.js`의 `SWIPE`)
- 첫 카드에서 이전 방향 드래그는 고무줄처럼 저항하고 돌아온다
- `reduced-motion`: 이동 없이 120ms 페이드. `--dur-swipe-*`, `--dur-flip`도 .12s
- 시트는 기존 값 그대로 (손가락 제스처가 없는 등장이라 감쇠비 1.0, 오버슈트 없음). 시트 열기 곡선만 `--ease-settle`

## 8. 접근성 체크리스트 (구현·리뷰 공통)

- [ ] 글자 명암비 4.5:1 이상 (2장 토큰만 쓰면 충족), 의미 있는 아이콘·경계 3:1 이상
- [ ] 모든 터치 영역 44×44px 이상, 인접 터치 영역 사이 8px 이상
- [ ] 아이콘 버튼에 `aria-label`, 토글에 `aria-pressed`, 펼침에 `aria-expanded`
- [ ] 포커스 링: `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }`. 지우지 않는다
- [ ] 상태를 색만으로 표시하지 않는다 (틀림 = 글자 배지, 진행 = 숫자 글자)
- [ ] 스와이프 동작에는 같은 일을 하는 버튼이 있다 (이전/다음)
- [ ] 확대 막지 않기: viewport에 `maximum-scale`, `user-scalable=no` 넣지 않는다
- [ ] 라이트·다크 둘 다에서 눌림·비활성·포커스 상태가 보인다
- [ ] safe area: 헤더·탭 바·고정 버튼이 노치와 홈 인디케이터를 피한다
- [ ] VoiceOver 읽는 순서 = 화면 순서
