# 기억 공간 피라미드 추리 시제품 (2차) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `?lab=memory`의 1차 시제품을 피라미드 추리 → 기억 재생 → 멈춤 → 고치기 → 별점 흐름으로 바꾼다. 1장 편지 사건 하나, 3층 피라미드 하나를 다룬다.

**Architecture:** 내용(카드, 칸, 묶음, 장면 정의)과 규칙(묶음 판정, 칸 채우기와 비우기, 3층 질문 선택, 재생 장면 만들기, 첫 모순 찾기, 별점, 힌트)은 DOM을 쓰지 않는 순수 모듈로 만들고 테스트한다. 그림과 소리는 1차 시제품에서 떼어 낸 `art.ts`에 둔다. 화면(`labMemory.ts`)은 이 모듈들을 조립하기만 한다.

**Tech Stack:** TypeScript 7, Vite 8, Vitest 5 (jsdom), Canvas 2D, WebAudio. 새 의존성은 없다.

**Spec:** `docs/superpowers/specs/2026-11-28-memory-pyramid-design.md`

## Global Constraints

- DEV 전용이다. `src/main.ts`의 `import.meta.env.DEV && params.get('lab') === 'memory'` 분기를 그대로 쓰고, 새 파일 맨 위에서 `markDev()`를 부른다. 그래야 제품 빌드에서 빠진다(`tests/build/single.test.ts`가 확인한다).
- 버려도 되는 시제품이다. 테스트는 규칙 모듈에만 둔다. 화면은 브라우저에서 직접 확인한다.
- 화면 글은 현대 표준어로 쓴다. 사극 어미는 대사에만 쓴다. 다음 단어는 쓰지 않는다: 초열흘, 들이대다, 멎다, (자국) 벌, 먹빛.
- 글 양 상한: 1층 카드 한 줄 25자 안팎, 결론 보기 20자 안팎, 윤서하 반응 15자 안팎, 장면 자막은 없거나 한 줄, 한 화면에 동시에 읽는 글 세 줄 이하.
- 표시 규칙은 모든 경우에 같다. 멈추면 멈춘 장면과 그 장면을 만든 칸에 표시를 켠다.
- 별점: 실패한 재생 0번이면 별 3개, 1~2번이면 2개, 3번 이상이면 1개. 힌트를 하나라도 쓰면 0개. 힌트는 3번까지.
- 재생 전에 결론을 바꾸는 것, 칸이 비워지는 것, 의미 없는 묶음을 넣는 것은 감점하지 않는다.
- 새 한글 글자를 넣으면 `npm run fonts`를 돌린다. 글꼴에 없는 기호(✕ ░ ▒ ▓ █ ╳ 등)는 쓰지 않는다.

## Review Focus

1. 2층 칸 하나를 다른 결론으로 바꿨을 때: 3층 칸이 비워지고, 3층 질문이 새 2층 답에 맞게 바뀌어야 한다. → Task 1 테스트 `changing a layer-2 slot clears top`
2. 오답이 둘 이상 섞였을 때: 재생은 시간 순서상 첫 모순에서 멈추고, 3층 질문은 시간 순서상 먼저 나오는 오답 기준이어야 한다. → Task 1 `top question follows first wrong`, Task 2 `two wrongs stop at the first`
3. 같은 카드 두 장을 묶거나, 카드를 넣는 순서를 바꿨을 때: 순서와 상관없이 같은 판정이 나오고, 같은 카드 두 장은 '의미 없음'이 되어야 한다. → Task 1 `bundle is order-insensitive`, `same card twice is none`
4. 'C_'(바로 보냈다) 갈래: 건네는 장면이 한 번뿐이어야 하고, 표시는 '종이는 어떻게 홍문관에 갔나?' 칸에 켜져야 한다. → Task 2 `C_ has one hand-over and marks howSent`
5. 멈춘 뒤 고치지 않고 다시 재생할 때: 같은 자리에서 다시 멈추고, 실패 횟수가 하나 더 늘어야 한다. → Task 2 `replaying unchanged wrong state counts again`

---

## 파일 구조

| 파일 | 할 일 |
|---|---|
| `src/dev/memorySpike/content.ts` (새로) | 1장 편지 피라미드 내용: 1층 카드, 2층 칸과 묶음, 3층 질문표, 장면 정의 |
| `src/dev/memorySpike/rules.ts` (새로) | 순수 규칙: 묶음 판정, 상태 갱신, 3층 질문, 재생 만들기, 첫 모순, 별점, 힌트 |
| `src/dev/memorySpike/art.ts` (새로) | 1비트 그림과 효과음. 1차 `labMemory.ts`의 `sfx`, `figure`, `sheet`, `drawArt`를 옮기고 새 그림을 더한다 |
| `src/dev/labMemory.ts` (다시 씀) | 화면: 기억 공간, 재생, 돌아온 뒤 표시, 지난 기억, 힌트, 결과 |
| `src/dev/memorySpike/model.ts` (삭제) | 1차 시제품 규칙. 더 이상 쓰지 않는다 |
| `tests/dev/memoryPyramid.test.ts` (새로) | 규칙 테스트 |

---

### Task 1: 내용과 피라미드 상태 규칙

**Files:**
- Create: `src/dev/memorySpike/content.ts`, `src/dev/memorySpike/rules.ts`
- Test: `tests/dev/memoryPyramid.test.ts`

**Interfaces:**
- Produces (content.ts):
  ```ts
  export type FactId = 'strikeLine' | 'scoldHand' | 'bodyHand' | 'scoldWords' | 'folds' | 'cover';
  export type MidSlotId = 'whoStruck' | 'whoScolded' | 'howSent';
  export type SlotId = MidSlotId | 'top';
  export type MidNode = 'A' | 'A_' | 'B' | 'B_' | 'C' | 'C_';
  export type TopNode = 'T_ok' | 'T_teacherReported' | 'T_fear' | 'T_hide' | 'T_fatherReturned' | 'T_fatherReported' | 'T_anger' | 'T_plead';
  export type Branch = 'ok' | 'A_' | 'B_' | 'C_';
  export interface Fact { id: FactId; title: string; line: string }          // 그림은 art.ts가 id로 그린다
  export type Option<N> = { text: string; node: N } | { text: string; node: null; line: string }; // node:null = 맞지만 모자람
  export interface Bundle { cards: readonly [FactId, FactId]; result: { kind: 'options'; options: readonly Option<MidNode>[] } | { kind: 'partial'; line: string } }
  export interface MidSlot { id: MidSlotId; question: string; need: 2; bundles: readonly Bundle[]; correct: readonly [FactId, FactId] }
  export interface TopQuestion { question: string; options: readonly Option<TopNode>[] }
  export const FACTS: readonly Fact[];
  export const MID_SLOTS: readonly MidSlot[];          // 순서: whoStruck, whoScolded, howSent (시간 순서이기도 하다)
  export const TOP: Record<Branch, TopQuestion>;
  export const NONE_LINE = '이 둘로는 답할 수 없다.';
  export const CORRECT: { mid: Record<MidSlotId, MidNode>; top: TopNode };  // A, B, C, T_ok
  ```
- Produces (rules.ts):
  ```ts
  export interface Placed<N> { cards: readonly FactId[]; node: N }
  export interface PyramidState { mid: Partial<Record<MidSlotId, Placed<MidNode>>>; top: Placed<TopNode> | null }
  export const emptyState: () => PyramidState;
  export type BundleResult = { kind: 'options'; options: readonly Option<MidNode>[] } | { kind: 'partial'; line: string } | { kind: 'none'; line: string };
  export function tryBundle(slot: MidSlotId, cards: readonly FactId[]): BundleResult;
  export function placeMid(s: PyramidState, slot: MidSlotId, cards: readonly FactId[], node: MidNode): PyramidState; // 새 상태를 돌려준다. top을 비운다
  export function clearMid(s: PyramidState, slot: MidSlotId): PyramidState;   // 그 칸과 top을 비운다
  export function branchOf(s: PyramidState): Branch | null;                   // 2층이 다 차지 않으면 null
  export function topQuestion(s: PyramidState): TopQuestion | null;
  export function placeTop(s: PyramidState, node: TopNode): PyramidState;     // cards = 2층 세 칸의 카드 전부
  export function isComplete(s: PyramidState): boolean;                       // 2층 세 칸과 top이 다 찼다
  ```

**내용 (설계 문서 5장을 옮긴다. 문장은 Task 5에서 다듬는다):**
- FACTS: strikeLine 먹줄 "먹 색이 옅고 줄 끝이 둥글다" / scoldHand 꾸중 글씨 "먹 색이 옅고 글씨 끝이 둥글다" / bodyHand 본문 글씨 "먹 색이 짙고 글씨 끝이 날카롭다" / scoldWords 꾸중 내용 "내 서당에서 이런 글이 나오다니. 너와 집안이 함께 망한다." / folds 접은 자국 "접은 방식이 두 종류다" / cover 겉면 "한양 홍문관 아무개 앞. 본문과 같은 짙은 글씨"
- whoStruck "먹줄을 그은 사람은?": [strikeLine, scoldHand] → 꾸중을 쓴 사람이다(A) / 꾸중을 쓴 사람이 아니다(A_). [strikeLine, bodyHand] → 글쓴이가 직접 그었다(A_) / 글쓴이는 아니다(node null, line "그럼 누가 그었을까?").
- whoScolded "꾸짖은 사람은 누구인가?": [scoldHand, scoldWords] → 글쓴이의 스승이다(B) / 글쓴이의 아버지다(B_). [scoldHand, bodyHand] → partial "글쓴이와 다른 사람인 건 맞다. 그런데 누구지?"
- howSent "종이는 어떻게 홍문관에 갔나?": [folds, cover] → 두 번 건네져 홍문관에 닿았다(C) / 글쓴이가 홍문관에 바로 보냈다(C_). [bodyHand, cover] → partial "겉면도 글쓴이가 쓴 건 맞다. 그런데 몇 번 건네졌지?"
- TOP.ok "스승이 막은 글이 왜 홍문관까지 갔나?": 제자가 지워진 편지를 벗에게 보냈다(T_ok) / 스승이 직접 홍문관에 알렸다(T_teacherReported)
- TOP.A_ "글쓴이는 왜 자기 글을 지웠나?": 겁이 나서(T_fear) / 남이 볼까 봐(T_hide)
- TOP.B_ "아버지는 아들의 글을 어떻게 했나?": 지우고 꾸짖어 돌려줬다(T_fatherReturned) / 지우고 관아에 알렸다(T_fatherReported)
- TOP.C_ "글쓴이는 왜 지워진 편지를 그대로 보냈나?": 분을 참지 못해서(T_anger) / 벗에게 하소연하려고(T_plead)
- `branchOf`: whoStruck, whoScolded, howSent 순서로 보고, 처음 나오는 오답 노드(A_, B_, C_)가 갈래다. 오답이 없으면 'ok'.

- [ ] **Step 1: 실패하는 테스트 쓰기** (`tests/dev/memoryPyramid.test.ts`, describe `pyramid state`)

```ts
it('bundle is order-insensitive', () => {
  expect(tryBundle('whoStruck', ['scoldHand', 'strikeLine'])).toEqual(tryBundle('whoStruck', ['strikeLine', 'scoldHand']));
  expect(tryBundle('whoStruck', ['strikeLine', 'scoldHand']).kind).toBe('options');
});
it('same card twice is none', () => {
  expect(tryBundle('whoStruck', ['strikeLine', 'strikeLine'])).toEqual({ kind: 'none', line: NONE_LINE });
});
it('partial and none bundles', () => {
  expect(tryBundle('howSent', ['bodyHand', 'cover']).kind).toBe('partial');
  expect(tryBundle('howSent', ['strikeLine', 'scoldWords'])).toEqual({ kind: 'none', line: NONE_LINE });
});
it('topQuestion waits for all three mid slots', () => {
  let s = placeMid(emptyState(), 'whoStruck', ['strikeLine', 'scoldHand'], 'A');
  s = placeMid(s, 'whoScolded', ['scoldHand', 'scoldWords'], 'B');
  expect(topQuestion(s)).toBeNull();
  s = placeMid(s, 'howSent', ['folds', 'cover'], 'C');
  expect(topQuestion(s)).toBe(TOP.ok);
});
it('top question follows first wrong', () => {
  let s = placeMid(emptyState(), 'whoStruck', ['strikeLine', 'bodyHand'], 'A_');
  s = placeMid(s, 'whoScolded', ['scoldHand', 'scoldWords'], 'B');
  s = placeMid(s, 'howSent', ['folds', 'cover'], 'C_');
  expect(branchOf(s)).toBe('A_');
  expect(topQuestion(s)).toBe(TOP.A_);
});
it('changing a layer-2 slot clears top', () => {
  let s = allCorrect();                      // 테스트 안의 도우미: 정답 2층 셋 + T_ok
  expect(isComplete(s)).toBe(true);
  s = placeMid(s, 'whoScolded', ['scoldHand', 'scoldWords'], 'B_');
  expect(s.top).toBeNull();
  expect(topQuestion(s)).toBe(TOP.B_);
  s = clearMid(s, 'whoScolded');
  expect(s.mid.whoScolded).toBeUndefined();
  expect(topQuestion(s)).toBeNull();
});
it('state functions do not mutate', () => {
  const s0 = emptyState();
  placeMid(s0, 'whoStruck', ['strikeLine', 'scoldHand'], 'A');
  expect(s0.mid.whoStruck).toBeUndefined();
});
```

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/dev/memoryPyramid.test.ts` → 모듈이 없어 FAIL
테스트 파일 안에 도우미 두 개를 둔다. 둘 다 이 파일에서만 쓴다.
- `allCorrect(): PyramidState`: 정답 2층 세 칸(각 칸의 `correct` 카드)과 T_ok로 채운 상태.
- `withMid(mid: Partial<Record<MidSlotId, MidNode>>, top: TopNode): PyramidState`: 지정한 칸만 그 노드로 바꾸고 나머지는 정답으로 채운 뒤 top을 놓은 상태. 카드는 그 노드가 나오는 묶음의 카드를 쓴다.

- [ ] **Step 3: `content.ts`와 `rules.ts`를 위 Interfaces와 내용대로 구현한다.** `markDev()`는 화면 파일(`labMemory.ts`)에서만 부른다. 1차의 `model.ts`도 그랬다. `tryBundle`은 두 카드를 정렬한 키로 그 칸의 `bundles`를 찾고, 같은 카드 두 장이나 표에 없는 묶음은 `{ kind: 'none', line: NONE_LINE }`를 돌려준다.
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS, `npx tsc --noEmit` → 오류 없음
- [ ] **Step 5: 커밋**

```bash
git add src/dev/memorySpike/content.ts src/dev/memorySpike/rules.ts tests/dev/memoryPyramid.test.ts docs/superpowers/specs/2026-11-28-memory-pyramid-design.md docs/superpowers/plans/2026-11-30-memory-pyramid-spike.md
git commit -m "spike(memory): pyramid content and state rules"
```

---

### Task 2: 재생 장면, 첫 모순, 별점, 힌트

**Files:**
- Modify: `src/dev/memorySpike/content.ts`, `src/dev/memorySpike/rules.ts`
- Test: `tests/dev/memoryPyramid.test.ts` (describe `replay`)

**Interfaces:**
- Consumes: Task 1의 `PyramidState`, `branchOf`, `CORRECT`
- Produces:
  ```ts
  // content.ts
  export type SceneArt =
    | { kind: 'write' }
    | { kind: 'strike'; who: 'teacher' | 'writer' }          // teacher=옅은 먹·둥근 줄, writer=짙은 먹·거친 줄
    | { kind: 'scold'; who: 'teacher' | 'father' }            // teacher=서당, father=집
    | { kind: 'cover'; who: 'writer' | 'teacher' }            // writer=짙은 글씨, teacher=옅은 글씨
    | { kind: 'hand'; from: 'teacher' | 'writer'; to: 'writer' | 'friend' | 'official' }
    | { kind: 'unfold'; folds: 1 | 2 }
    | { kind: 'up' }
    | { kind: 'end' };
  // rules.ts
  export interface Shot { key: string; source: SlotId | null; art: SceneArt; caption?: string }
  export interface Stop { at: number; slot: SlotId; clue: FactId; reaction: string }
  export interface Replay { shots: Shot[]; stop: Stop | null }
  export function buildReplay(s: PyramidState): Replay;     // isComplete(s)가 참일 때만 부른다
  export type Step = { t: 'replay'; ok: boolean } | { t: 'hint' };
  export const HINTS_PER_TURN = 3;
  export function scoreTurn(steps: readonly Step[]): { stars: 0 | 1 | 2 | 3; detours: number; hinted: boolean };
  export function nextCardHint(s: PyramidState): FactId | null;   // 재생 전 힌트
  export function stopHint(stop: Stop, level: 1 | 2): { clue: FactId } | { slot: SlotId }; // 1: 단서, 2: 고칠 칸
  ```

**장면 표 (설계 문서 5장, 시간 순서):**

| key | source | 맞을 때 | 오답일 때 | 멈춤 (clue, reaction) |
|---|---|---|---|---|
| write | null | write | — | — |
| strike | whoStruck | strike teacher | A_: strike writer | A_: strikeLine, "음? 먹줄이 저렇게 짙었던가?" |
| scold | whoScolded | scold teacher | B_: scold father | B_: scoldWords, "음? '내 서당'이라고 썼는데?" |
| cover | top | cover writer, caption 없음 | 갈래 'ok'에서 T_teacherReported: cover teacher. 다른 갈래: cover writer, caption = 고른 3층 보기 문장 | T_teacherReported: cover, "음? 겉면 글씨는 짙었는데." |
| hand1, hand2 | howSent | hand teacher→writer, hand writer→friend | C_: hand1만, writer→official | — |
| unfold | howSent | unfold 2 | C_: unfold 1 | C_: folds, "음? 접은 자국은 두 종류였는데." |
| up | null | up | — | — |
| end | null | end, caption "식기 전에 마시게." | — | — |

멈춤은 위 표에서 시간 순서상 처음 해당하는 장면 하나다. `stopHint(stop, 2)`는 `{ slot: stop.slot }`이다. 1장에서는 멈춘 장면의 칸이 곧 고칠 칸이다.

`nextCardHint`: whoStruck, whoScolded, howSent 순서로 보고, 비었거나 정답이 아닌 첫 칸의 `correct[0]`을 돌려준다. 셋 다 맞으면 null.

- [ ] **Step 1: 실패하는 테스트 쓰기**

```ts
it('all correct plays to the end', () => {
  const r = buildReplay(allCorrect());
  expect(r.stop).toBeNull();
  expect(r.shots.map((x) => x.key)).toEqual(['write', 'strike', 'scold', 'cover', 'hand1', 'hand2', 'unfold', 'up', 'end']);
});
it('A_ stops at strike', () => {
  const r = buildReplay(withMid({ whoStruck: 'A_' }, 'T_fear'));   // 도우미: 나머지는 정답, top 노드 지정
  expect(r.stop).toMatchObject({ at: 1, slot: 'whoStruck', clue: 'strikeLine' });
});
it('teacher reported stops at cover', () => {
  const r = buildReplay(withMid({}, 'T_teacherReported'));
  expect(r.stop).toMatchObject({ at: 3, slot: 'top', clue: 'cover' });
});
it('C_ has one hand-over and marks howSent', () => {
  const r = buildReplay(withMid({ howSent: 'C_' }, 'T_anger'));
  expect(r.shots.map((x) => x.key)).toEqual(['write', 'strike', 'scold', 'cover', 'hand1', 'unfold', 'up', 'end']);
  expect(r.stop).toMatchObject({ at: 5, slot: 'howSent', clue: 'folds' });
});
it('two wrongs stop at the first', () => {
  const r = buildReplay(withMid({ whoScolded: 'B_', howSent: 'C_' }, 'T_fatherReturned'));
  expect(r.stop?.slot).toBe('whoScolded');
});
it('replaying unchanged wrong state counts again', () => {
  const s = withMid({ whoStruck: 'A_' }, 'T_fear');
  const steps: Step[] = [{ t: 'replay', ok: buildReplay(s).stop === null }, { t: 'replay', ok: buildReplay(s).stop === null }];
  expect(scoreTurn(steps).detours).toBe(2);
});
it('stars', () => {
  expect(scoreTurn([{ t: 'replay', ok: true }]).stars).toBe(3);
  expect(scoreTurn([{ t: 'replay', ok: false }, { t: 'replay', ok: true }]).stars).toBe(2);
  expect(scoreTurn([{ t: 'replay', ok: false }, { t: 'replay', ok: false }, { t: 'replay', ok: false }, { t: 'replay', ok: true }]).stars).toBe(1);
  expect(scoreTurn([{ t: 'hint' }, { t: 'replay', ok: true }])).toEqual({ stars: 0, detours: 0, hinted: true });
});
it('next card hint points into the first slot that is empty or wrong', () => {
  expect(nextCardHint(emptyState())).toBe('strikeLine');
  expect(nextCardHint(withMid({ whoScolded: 'B_' }, 'T_fatherReturned'))).toBe('scoldHand');
  expect(nextCardHint(allCorrect())).toBeNull();
});
```

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/dev/memoryPyramid.test.ts` → 새 테스트 FAIL
- [ ] **Step 3: `SceneArt`를 `content.ts`에, 나머지를 `rules.ts`에 장면 표대로 구현한다.** 별점은 실패한 재생 수로 센다(0 → 3, 1~2 → 2, 3 이상 → 1, 힌트가 있으면 0).
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS, `npx tsc --noEmit` → 오류 없음
- [ ] **Step 5: 커밋** — `git add` 위 세 파일, `git commit -m "spike(memory): replay, first contradiction, stars, hints"`

---

### Task 3: 그림과 소리 모듈

**Files:**
- Create: `src/dev/memorySpike/art.ts`
- (아직 `labMemory.ts`는 건드리지 않는다. Task 4에서 바꾼다.)

**Interfaces:**
- Consumes: `SceneArt`, `FactId`
- Produces:
  ```ts
  export const PAPER = '#e9e1cf', INK = '#16130f', LIGHT_INK = '#8d8474';
  export const SCENE_W = 960, SCENE_H = 540;
  export const sfx: { tick(): void; glitch(): void; stamp(): void; wrong(): void; ok(): void; pick(): void };
  export function drawScene(c: CanvasRenderingContext2D, art: SceneArt): void;     // 960×540
  export function drawFact(c: CanvasRenderingContext2D, id: FactId, w: number, h: number): void; // 카드 그림
  ```

- [ ] **Step 1: 1차 `labMemory.ts`의 `audio`, `tone`, `noise`, `sfx`, `fogFace`, `figure`, `sheet`를 `art.ts`로 옮긴다.** 동작은 바꾸지 않는다. `figure`의 `who`에 'father'를 더한다. 'old'와 다른 모자 모양이면 된다.
- [ ] **Step 2: `drawScene`을 `SceneArt` 여덟 가지에 맞춰 쓴다.** 갈래에 따라 그림이 눈에 띄게 달라야 한다.
  - strike: teacher는 옅고 두꺼운 둥근 줄, writer는 짙고 거친 줄을 긋는다.
  - scold: teacher는 서당(책상과 서가), father는 집(마루와 문)에서 쓴다.
  - cover: 겉면 글씨가 writer면 짙고, teacher면 옅다.
  - unfold: 접은 자국 1 또는 2.
- [ ] **Step 3: `drawFact`를 카드 여섯 장에 맞춰 쓴다.** 편지의 해당 부분을 확대한 그림이다. 멈춘 장면과 나란히 놓고 비교할 수 있도록, 같은 속성(먹 색, 줄 끝 모양, 접은 자국 수)을 장면 그림과 같은 방식으로 그린다.
- [ ] **Step 4: 확인** — `npx tsc --noEmit` → 오류 없음
- [ ] **Step 5: 커밋** — `git commit -m "spike(memory): one-bit scene and card art"`

---

### Task 4: 화면 (기억 공간 → 재생 → 돌아오기 → 결과)

**Files:**
- Rewrite: `src/dev/labMemory.ts` (`export async function runMemoryLab(app: HTMLElement): Promise<void>`는 그대로 둔다)
- Delete: `src/dev/memorySpike/model.ts`

**Interfaces:**
- Consumes: Task 1~3의 모든 export
- Produces: `window.__mem = { state, steps, phase, lastReplay }` (브라우저 확인용)

화면 배치는 설계 문서 7장의 그림을 따른다. 단계는 `'build' | 'replay' | 'review' | 'done'`이다.

- [ ] **Step 1: 기억 공간(build).**
  - 아래 줄에 1층 카드 여섯 장을 둔다(그림과 한 줄). 위에 2층 칸 셋(질문과 빈자리 두 개), 맨 위에 3층 칸을 둔다.
  - 카드를 칸에 넣는 방법: 끌어다 놓기와, 카드를 누른 뒤 칸을 누르는 방법을 둘 다 지원한다. 칸에는 복사본이 들어간다.
  - 두 장이 차면 `tryBundle` 결과에 따라 반응한다.
    - options: 칸 아래에 보기를 펼친다.
    - partial / none: 윤서하 한 줄을 띄우고 카드를 칸에서 뺀다.
    - 보기 중 node가 null인 것을 고르면 그 line을 띄우고 카드를 뺀다.
  - 2층 세 칸이 차면 3층 칸에 `topQuestion`이 나온다. 3층 보기를 고르면 `isComplete`가 되고 `▶ 기억을 재생한다` 버튼이 켜진다.
  - 채운 칸을 누르면 비운다(`clearMid`). 그 위층이 비워지는 것이 보이게, 짧은 효과를 준다.
- [ ] **Step 2: 재생(replay).**
  - 1차 시제품처럼 장면을 한 장씩 보여 준다(`drawScene`, 지지직 효과, 소리, 누르면 빨리 넘기기).
  - 자막은 `caption`이 있을 때만 한 줄 나온다.
  - 이전 재생에서 멈춘 장면보다 앞 장면은 빠르게 지나간다.
  - `stop`이 있으면 그 장면에서 윤서하 반응 한 줄과 지지직을 보여 주고 멈춘다. `steps`에 `{ t: 'replay', ok: false }`를 더하고 review로 간다.
  - 없으면 `ok: true`를 더하고 done으로 간다.
- [ ] **Step 3: 돌아오기(review).**
  - 기억 공간으로 돌아온다. `stop.slot` 칸에 표시를 켠다(빨간 테두리).
  - "지난 기억" 띠에 이번 재생 장면들을 붙이고, 멈춘 장면에는 X를 단다.
  - 띠의 장면을 누르면 크게 보여 준다. 표시된 칸과 1층 카드를 그 옆에 함께 둔다.
  - 칸을 고치면 표시를 끄고 build로 돌아간다.
- [ ] **Step 4: 힌트와 결과.**
  - 힌트 버튼(●●●)을 누를 때마다 `steps`에 `{ t: 'hint' }`를 더한다.
    - build에서는 `nextCardHint`가 가리키는 카드에 불을 켠다.
    - review에서는 첫 번째에 `stopHint(stop, 1)`의 단서 카드, 두 번째에 `stopHint(stop, 2)`의 칸에 불을 켠다.
  - done 화면에는 별, 가장 짧은 길(▶ 하나)과 내가 걸은 길(▶, X, ?)을 점으로 나란히 두고, `다시 하기` 버튼을 둔다.
- [ ] **Step 5: `model.ts`를 지운다.**
- [ ] **Step 6: 확인.**
  - `npx tsc --noEmit` → 오류 없음
  - `npm test` → 전부 통과. 글꼴 테스트가 실패하면 `npm run fonts`를 돌린 뒤 다시 돌린다.
- [ ] **Step 7: 브라우저 확인.** `.claude/launch.json`의 `vite-dev`로 `http://localhost:5173/?lab=memory`를 연다.
  - (a) 다 맞게 쌓으면 끝까지 재생되고 별 3개가 나온다.
  - (b) 먹줄 칸을 [먹줄+본문 글씨] → "글쓴이가 직접 그었다"로 쌓으면, 장면 2에서 "음? 먹줄이 저렇게 짙었던가?"와 함께 멈춘다. 돌아오면 먹줄 칸에 표시가 켜진다.
  - (c) 그 칸을 고치면 3층이 비워지고 질문이 바뀐다. 다시 재생하면 끝까지 가고 별 2개가 나온다.
  - (d) 힌트를 쓰면 별이 0개다.
  - 콘솔 오류는 없어야 한다.
- [ ] **Step 8: 커밋** — 화면 파일, 삭제한 `model.ts`, 바뀐 글꼴 파일(`src/assets/fonts/`)을 함께 `git commit -m "spike(memory): pyramid memory space screen"`

---

### Task 5: 문장 다듬기

**Files:**
- Modify: `src/dev/memorySpike/content.ts`, `src/dev/labMemory.ts`(화면 안내문)

- [ ] **Step 1: 화면에 나오는 모든 글을 뽑아 표로 만든다.** 대상은 카드, 질문, 보기, 윤서하 줄, 버튼, 결과 화면이다. 각 글이 Global Constraints의 글 양 상한과 금지 단어에 맞는지 확인하고 고친다.
- [ ] **Step 2: 별도 검토를 맡긴다.** 이 표를 새 서브에이전트에게 주고, "요즘 한국에서 쓰지 않는 단어, 주어·목적어·동사 조합이 어색한 문장만 찾아 고친 안을 내라"고 요청한다. 받은 안을 반영한다.
- [ ] **Step 3: 확인** — `npm run fonts`, `npm test` → 전부 통과, 브라우저에서 한 바퀴 다시 돈다.
- [ ] **Step 4: 커밋** — `git commit -m "spike(memory): plain modern wording"`
- [ ] **Step 5: 사용자에게 고친 문장 표를 보여 준다.** 최종 판단은 사용자가 한다.
