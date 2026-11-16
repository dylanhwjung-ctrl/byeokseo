import type { MarkDef, MarkId, Region } from './marks';

/**
 * The original letter (원본 사서, 9/12, 신도겸 → 오경수) as an in-world document.
 *
 * Source (read-only): 현대어본 01장 `## [1-7]`, table "### 원본 사서". `place`, `hanmun` and
 * `gugyeok` are copied verbatim from its rows (tests/game/marks.test.ts compares them).
 * NOTE: the source marks the 한문 column "초안, 검수 필요" ([검수 필요] 한문은 초안이다. S8 검수에서
 * 문법과 용어를 확인한다). If the source changes, copy the new strings here.
 *
 * The 국역 is never drawn on the paper; it is what the found list (and later the notebook) shows.
 * Scenes (`tableau`) follow 각색설계_v1 §2: K01 → T1, K04 / K05 → T2, K08 → T3.
 */

/** The ink canvas (px). 1024 × 1434 keeps the paper's 0.30 × 0.42 aspect. */
export const LETTER_CANVAS = { w: 1024, h: 1434 } as const;

/** A canvas-pixel box (y down) → a UV region (three's plane UVs: v up). */
function px(x0: number, y0: number, x1: number, y1: number): Region {
  const r = (n: number) => Math.round(n * 10000) / 10000;
  return {
    u0: r(x0 / LETTER_CANVAS.w),
    v0: r(1 - y1 / LETTER_CANVAS.h),
    u1: r(x1 / LETTER_CANVAS.w),
    v1: r(1 - y0 / LETTER_CANVAS.h),
  };
}

/**
 * Where each trace is on the paper, in canvas pixels. They match the layout in `letterInk.ts`
 * (columns run right to left; tests check every glyph and strike point lies in its region):
 * - body columns centred at x = 892, 800 (K01) · 708, 616 (K02) · 524, 432 (K03) · 340 (K07, the
 *   date low in the last column); rows from y = 150 to 1260. Region edges sit halfway between columns.
 * - the margin note (K04) in three slanted columns at x ≈ 116–236, y ≈ 240–870.
 * - the strike lines (K05) across the middle of the body (K02 · K03 columns).
 */
export const LETTER_REGIONS = {
  K01: px(754, 130, 944, 1280),
  K02: px(570, 130, 754, 1280),
  K03: px(386, 130, 570, 1280),
  K04: px(70, 215, 282, 895),
  K05: px(380, 330, 770, 1030),
  /** The whole body (K01–K03 and the date): where the young hand shows. */
  K06: px(294, 130, 944, 1280),
  K07: px(294, 800, 386, 1200),
} as const satisfies Record<Exclude<MarkId, 'K08'>, Region>;

export const LETTER_MARKS: readonly MarkDef[] = [
  {
    id: 'K01',
    place: '본문 첫머리',
    region: LETTER_REGIONS.K01,
    hanmun: '初十日出良才驛路, 見權貴之行塞道. 昔漢鄧太后垂簾, 猶有楊震之直.',
    gugyeok: '초열흘 양재 역로에 나갔다가 권귀의 행차가 길을 메운 것을 보았습니다. 옛적 한나라 등태후가 수렴할 때에도 양진 같은 곧은 신하가 있었습니다.',
    tableau: 'T1',
  },
  {
    id: 'K02',
    place: '본문 중간',
    region: LETTER_REGIONS.K02,
    hanmun: '先生嘗擧楊震以爲言. 然今日之朝, 誰爲楊震乎.',
    gugyeok: '선생께서 일찍이 양진을 들어 말씀하셨습니다. 그러나 오늘의 조정에 누가 양진이겠습니까.',
  },
  {
    id: 'K03',
    place: '본문 중간',
    region: LETTER_REGIONS.K03,
    hanmun: '今則牝雞司晨, 朝無諫臣, 權臣弄柄, 士氣日喪.',
    gugyeok: '지금은 암탉이 새벽을 알리고, 조정에 간하는 신하가 없으며, 권신이 권세를 농간하니, 선비의 기운이 날로 꺾입니다.',
  },
  {
    id: 'K04',
    place: '왼쪽 여백 (둥근 필치)',
    region: LETTER_REGIONS.K04,
    hanmun: '汝自乙巳秋解見屈, 遂廢擧業, 徒長憤氣. 以此妄言留於紙上, 不知身與家俱滅乎.',
    gugyeok: '네가 을사년 가을 초시에서 꺾인 뒤로 과거를 단념하고 분기만 키우니, 이따위 망발을 종이에 남기면 네 몸과 집안이 함께 멸할 줄 모르느냐.',
    tableau: 'T2',
  },
  {
    id: 'K05',
    place: '먹줄 (관찰)',
    region: LETTER_REGIONS.K05,
    hanmun: null,
    gugyeok: '먹줄과 여백의 글씨는 같은 먹, 같은 둥근 필치다. 지운 사람과 꾸짖은 사람이 같다.',
    tableau: 'T2',
  },
  {
    id: 'K06',
    place: '본문 필세 (관찰)',
    region: LETTER_REGIONS.K06,
    hanmun: null,
    gugyeok: '본문은 끝획을 날카롭게 치켜올리는 젊은 손이다.',
  },
  {
    id: 'K07',
    place: '본문 말미',
    region: LETTER_REGIONS.K07,
    hanmun: '九月十二日',
    gugyeok: '구월 십이일.',
  },
  {
    id: 'K08',
    place: '종이 (관찰, 빛에 비춰 보면 보임)',
    region: 'whole',
    hanmun: null,
    gugyeok: '접힌 자국이 두 벌이다. 접음새가 서로 다르다. 이 종이는 두 번 접혀 건네졌다.',
    tableau: 'T3',
  },
];

export function markDef(id: MarkId): MarkDef {
  const m = LETTER_MARKS.find((d) => d.id === id);
  if (!m) throw new Error(`unknown mark ${id}`);
  return m;
}
