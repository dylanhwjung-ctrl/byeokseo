/**
 * 제1장 편지 열람 · 3층 피라미드 추리 · 5막 기억 재생 데이터
 *
 * 출처: 02_게임설계/1장_추리설계_v1.md (Phase 1 확정본)
 * 규칙: 관찰 사실만 카드에 적고 결론은 적지 않는다.
 */

export type CardId = 'C1' | 'C2' | 'C3' | 'C4' | 'C5';

export type MidSlotId = 'whoStruck' | 'relation' | 'route';

export type MidAnswerId = 'A' | 'A_' | 'B' | 'B1_' | 'B2_' | 'C' | 'C_';

export type TopBranchId = 'ok' | 'A_' | 'B1_' | 'B2_' | 'C_';

export type TopAnswerId =
  | 'T_ok'
  | 'T_conspire'
  | 'T_report'
  | 'TA_1'
  | 'TA_2'
  | 'TB1_1'
  | 'TB1_2'
  | 'TB2_1'
  | 'TB2_2'
  | 'TC_1'
  | 'TC_2';

export type StopReasonId = 'A_' | 'B1_' | 'B2_' | 'C_' | 'T_conspire' | 'T_report';

export interface ObservationStep {
  readonly index: number; // 1..4
  readonly areaLabel: string;
  readonly focusKey: 'body' | 'inkbar' | 'margin' | 'folds';
  readonly speaker: string;
  readonly line: string;
  readonly unlocksCard: CardId;
}

export interface ClueCard {
  readonly id: CardId;
  readonly title: string;
  readonly sourceLabel: string;
  readonly shortSummary: string;
  readonly detailBullets: readonly string[];
}

export interface MidOption {
  readonly id: string;
  readonly label: string;
  readonly shortLabel: string;
  /** Answer placed into the slot. Undefined when this option is a partial nudge instead of a lock-in. */
  readonly answerId?: MidAnswerId;
  /** Shown when selecting this option guides the player to pick a better card pair instead of locking in. */
  readonly nudgeLine?: string;
}

export interface MidBundleRule {
  readonly pair: readonly [CardId, CardId];
  readonly kind: 'options' | 'partial';
  readonly options?: readonly MidOption[];
  readonly line?: string;
}

export interface MidSlotSpec {
  readonly id: MidSlotId;
  readonly badge: string;
  readonly shortTitle: string;
  readonly question: string;
  readonly correctPair: readonly [CardId, CardId];
  readonly correctAnswer: MidAnswerId;
  readonly rules: readonly MidBundleRule[];
  readonly noneLine: string;
}

export interface TopOptionSpec {
  readonly id: TopAnswerId;
  readonly label: string;
  readonly shortLabel: string;
}

export interface TopBranchSpec {
  readonly branch: TopBranchId;
  readonly question: string;
  readonly options: readonly TopOptionSpec[];
}

export type ReplayArtKey =
  | 'act1_write'
  | 'act2_inkbar_ok'
  | 'act2_inkbar_self'
  | 'act3_scold_ok'
  | 'act3_scold_friend'
  | 'act3_scold_father'
  | 'act4_refold_ok'
  | 'act4_single_fold'
  | 'act4_conspire'
  | 'act4_report'
  | 'act5_hongmungwan';

export interface ReplayActSpec {
  readonly actIndex: 1 | 2 | 3 | 4 | 5;
  readonly label: string;
  readonly artKey: ReplayArtKey;
  readonly caption: string;
}

export interface ContradictionStopSpec {
  readonly reason: StopReasonId;
  readonly stopActIndex: 2 | 3 | 4;
  readonly actLabel: string;
  readonly artKey: ReplayArtKey;
  readonly caption: string;
  readonly reaction: string;
  readonly clashCards: readonly CardId[];
  readonly blameSlot: MidSlotId | 'top';
  readonly keepMid: boolean;
}

export const BOARD_GUIDE_DEFAULT =
  '단서 카드를 둘씩 묶어 빈칸의 질문에 답하고, 머릿속에서 기억을 재생하라.';

export const MAX_HINTS = 3;

export const INITIAL_CARD_ID: CardId = 'C1';

export const OBSERVATION_STEPS: readonly ObservationStep[] = [
  {
    index: 1,
    areaLabel: '본문 내용 · 날짜 · 필체',
    focusKey: 'body',
    speaker: '윤서하',
    line: "구월 십이일… 서명도, 봉투도 없군. 상대를 '선생'이라 부르며 수렴청정 중인 대비와 권력을 쥔 신하들을 정면으로 비판하고 있어. 먹 색이 짙고 획 끝이 날카로운 필체군.",
    unlocksCard: 'C2',
  },
  {
    index: 2,
    areaLabel: '본문 위의 먹줄',
    focusKey: 'inkbar',
    speaker: '윤서하',
    line: '위험한 구절 위로 먹줄이 여러 겹 그어져 있군. 그런데 먹 색이 본문보다 옅고, 줄 끝이 둥글어. 본문을 쓴 붓과 다른 느낌인데… 누가, 왜 지웠을까?',
    unlocksCard: 'C3',
  },
  {
    index: 3,
    areaLabel: '왼쪽 여백의 글씨',
    focusKey: 'margin',
    speaker: '윤서하',
    line: "'네가 을사년 가을 초시에서 떨어진 뒤로…' 상대를 '너'라고 부르며 호되게 나무랐군. 이 글씨도 먹 색이 옅고 획 끝이 둥글어. 본문을 쓴 사람과 어떤 사이지?",
    unlocksCard: 'C4',
  },
  {
    index: 4,
    areaLabel: '종이를 빛에 비춤',
    focusKey: 'folds',
    speaker: '윤서하',
    line: '잠깐… 접힌 자국이 두 가지군. 길게 접힌 자국 하나, 그리고 네모나게 작게 접은 자국이 또 하나 있어. …왜 다른 모양으로 두 번이나 접혔을까?',
    unlocksCard: 'C5',
  },
];

export const CLUE_CARDS: readonly ClueCard[] = [
  {
    id: 'C1',
    title: '정언각의 말',
    sourceLabel: '정언각과의 대화',
    shortSummary: '과천 오경수 문하에서 나온 글이, 어제 홍문관 관리를 거쳐 위로 올라왔다.',
    detailBullets: [
      '과천에 물러나 사는 오경수 문하에서 나온 글이라 한다.',
      '어제 홍문관의 젊은 관리가 벗을 걱정해 위로 올린 종이다.',
      '정언각의 질문: ① 누가 지었는가 ② 지금까지 몇 사람이 보았는가.',
    ],
  },
  {
    id: 'C2',
    title: '편지 본문',
    sourceLabel: '편지 관찰 ①',
    shortSummary: "9월 12일 작성. 상대를 '선생'이라 부름. 짙고 날카로운 필체.",
    detailBullets: [
      '9월 12일에 쓴 글. 서명도, 봉투도 없다.',
      '"선생께서 일찍이 옛 충신 양진을 들어 말씀하셨습니다. 그러나 오늘의 조정에 누가 양진이겠습니까." — 상대를 「선생」이라 부르며 반문하고, 수렴청정 중인 대비와 권력을 쥔 신하들을 정면으로 비판했다("암탉이 새벽을 알리고…").',
      '먹 색이 짙고 획 끝을 날카롭게 치켜올린 필체다.',
    ],
  },
  {
    id: 'C3',
    title: '본문 위의 먹줄',
    sourceLabel: '편지 관찰 ②',
    shortSummary: '위험한 구절을 덮은 먹줄. 옅은 먹 색, 둥근 줄 끝.',
    detailBullets: [
      '본문 중 가장 위험한 대목(양진 반문 · 암탉 비판 구절) 위로 여러 겹 그어진 먹줄.',
      '본문과 달리 먹 색이 옅고, 줄 끝이 둥글다.',
    ],
  },
  {
    id: 'C4',
    title: '왼쪽 여백의 꾸중',
    sourceLabel: '편지 관찰 ③',
    shortSummary: "상대를 '너'라 낮춰 나무란 글. 옅은 먹 색, 둥근 획 끝.",
    detailBullets: [
      '"네가 을사년 가을 초시에서 떨어진 뒤로 과거를 단념하고 울분만 키우니, 이따위 망발을 종이에 남기면 네 몸과 집안이 함께 멸할 줄 모르느냐."',
      '상대를 「너」라고 낮춰 부르며 과거 낙방과 위험한 글쓰기를 호되게 나무랐다.',
      '먹 색이 옅고, 획 끝이 둥글다.',
    ],
  },
  {
    id: 'C5',
    title: '두 가지 접힌 자국',
    sourceLabel: '편지 관찰 ④',
    shortSummary: '길게 접힌 자국과 네모나게 작게 접은 자국이 겹쳐 있다.',
    detailBullets: [
      '종이를 빛에 비춰 보면 접힌 자국이 두 가지다.',
      '길게 한 번 접힌 자국 하나, 그리고 그 위로 네모나게 작게 접은 자국이 또 하나 겹쳐 있다.',
    ],
  },
];

export const CARD_MAP: Readonly<Record<CardId, ClueCard>> = {
  C1: CLUE_CARDS[0],
  C2: CLUE_CARDS[1],
  C3: CLUE_CARDS[2],
  C4: CLUE_CARDS[3],
  C5: CLUE_CARDS[4],
};

export const MID_SLOT_ORDER: readonly MidSlotId[] = ['whoStruck', 'relation', 'route'];

export const MID_SLOTS: Readonly<Record<MidSlotId, MidSlotSpec>> = {
  whoStruck: {
    id: 'whoStruck',
    badge: '2층-A',
    shortTitle: '먹줄을 그은 사람',
    question: '본문에 먹줄을 그은 사람은 누구인가?',
    correctPair: ['C3', 'C4'],
    correctAnswer: 'A',
    rules: [
      {
        pair: ['C3', 'C4'],
        kind: 'options',
        options: [
          {
            id: 'A_yes',
            label: '여백에 꾸중을 적은 사람이다',
            shortLabel: '여백에 꾸중을 적은 사람',
            answerId: 'A',
          },
          {
            id: 'A_no',
            label: '여백에 꾸중을 적은 사람이 아니다',
            shortLabel: '여백의 필자가 아니다',
            answerId: 'A_',
          },
        ],
      },
      {
        pair: ['C2', 'C3'],
        kind: 'options',
        options: [
          {
            id: 'A_self',
            label: '본문을 쓴 사람이 직접 그었다',
            shortLabel: '본문 글쓴이가 직접 그음',
            answerId: 'A_',
          },
          {
            id: 'A_not_self',
            label: '본문을 쓴 사람이 아니다',
            shortLabel: '본문 글쓴이가 아니다',
            nudgeLine: '본문과 필체가 다른 건 맞군. 그럼 누가 먹줄을 그은 거지?',
          },
        ],
      },
    ],
    noneLine: '이 둘만으로는 먹줄을 그은 사람을 가리기 어렵군.',
  },
  relation: {
    id: 'relation',
    badge: '2층-B',
    shortTitle: '두 필자의 관계',
    question: '본문 글쓴이와 여백에 꾸중을 적은 사람은 어떤 사이인가?',
    correctPair: ['C2', 'C4'],
    correctAnswer: 'B',
    rules: [
      {
        pair: ['C2', 'C4'],
        kind: 'options',
        options: [
          {
            id: 'B_teacher',
            label: '글을 올린 제자와, 이를 꾸짖은 스승',
            shortLabel: '제자와 스승 사이',
            answerId: 'B',
          },
          {
            id: 'B_friend',
            label: '서로 충고하는 가까운 벗 사이',
            shortLabel: '가까운 벗 사이',
            answerId: 'B1_',
          },
          {
            id: 'B_father',
            label: '아들과, 집안 화를 걱정한 아버지',
            shortLabel: '아들과 아버지 사이',
            answerId: 'B2_',
          },
        ],
      },
      {
        pair: ['C1', 'C2'],
        kind: 'partial',
        line: '오경수 문하 쪽 일인 건 맞지만, 두 사람의 사이는 편지 안의 호칭과 말투를 맞대어 봐야 알겠군.',
      },
      {
        pair: ['C1', 'C4'],
        kind: 'partial',
        line: '오경수 문하 쪽 일인 건 맞지만, 두 사람의 사이는 편지 안의 호칭과 말투를 맞대어 봐야 알겠군.',
      },
    ],
    noneLine: '이 둘만으로는 두 사람의 사이를 알기 어렵군.',
  },
  route: {
    id: 'route',
    badge: '2층-C',
    shortTitle: '편지의 이동 경로',
    question: '이 종이는 어디서 어디까지, 몇 차례 건네졌는가?',
    correctPair: ['C5', 'C1'],
    correctAnswer: 'C',
    rules: [
      {
        pair: ['C5', 'C1'],
        kind: 'options',
        options: [
          {
            id: 'C_twice',
            label: '두 차례 — 다른 모양으로 다시 접혀 홍문관 관리에게 건네졌다',
            shortLabel: '두 차례 (다시 접혀 전달)',
            answerId: 'C',
          },
          {
            id: 'C_once',
            label: '한 차례 — 처음 접힌 그대로 홍문관 관리에게 바로 건네졌다',
            shortLabel: '한 차례 (처음 접힌 그대로)',
            answerId: 'C_',
          },
        ],
      },
      {
        pair: ['C1', 'C2'],
        kind: 'partial',
        line: '홍문관까지 올라간 건 맞군. 그런데 몇 차례 건네졌는지 보려면 종이에 남은 흔적을 함께 봐야겠어.',
      },
      {
        pair: ['C1', 'C4'],
        kind: 'partial',
        line: '홍문관까지 올라간 건 맞군. 그런데 몇 차례 건네졌는지 보려면 종이에 남은 흔적을 함께 봐야겠어.',
      },
      {
        pair: ['C5', 'C2'],
        kind: 'partial',
        line: '두 가지 모양으로 접힌 흔적은 분명하군. 그런데 어디서 나와 누구 손까지 들어갔는지, 영감이 들려준 경위를 함께 맞춰 봐야겠어.',
      },
      {
        pair: ['C5', 'C3'],
        kind: 'partial',
        line: '두 가지 모양으로 접힌 흔적은 분명하군. 그런데 어디서 나와 누구 손까지 들어갔는지, 영감이 들려준 경위를 함께 맞춰 봐야겠어.',
      },
      {
        pair: ['C5', 'C4'],
        kind: 'partial',
        line: '두 가지 모양으로 접힌 흔적은 분명하군. 그런데 어디서 나와 누구 손까지 들어갔는지, 영감이 들려준 경위를 함께 맞춰 봐야겠어.',
      },
    ],
    noneLine: '이 둘만으로는 종이가 어디서 어디까지 건네졌는지 알기 어렵군.',
  },
};

export const TOP_BRANCHES: Readonly<Record<TopBranchId, TopBranchSpec>> = {
  ok: {
    branch: 'ok',
    question: '종이 한 장으로 밝혀진 이 사건의 1차 윤곽은 무엇인가?',
    options: [
      {
        id: 'T_ok',
        label:
          '제자가 스승에게 올린 글을 스승이 화를 막으려 지우고 꾸짖었으나, 종이는 스승과 제자 사이에서 끝나지 않고 다시 접혀 바깥(홍문관 관리)으로 나갔다.',
        shortLabel: '스승이 막으려 지우고 꾸짖었으나 다시 접혀 바깥으로 나감',
      },
      {
        id: 'T_conspire',
        label: '스승과 제자가 뜻을 모아 불온한 글을 지어 바깥으로 퍼뜨렸다.',
        shortLabel: '스승과 제자가 뜻을 모아 바깥으로 유포',
      },
      {
        id: 'T_report',
        label: '스승이 제자를 고발하려고 먹줄과 꾸중을 남긴 뒤 직접 홍문관 관리에게 넘겼다.',
        shortLabel: '스승이 제자를 고발하려 홍문관에 넘김',
      },
    ],
  },
  A_: {
    branch: 'A_',
    question: '글쓴이는 왜 자신이 쓴 글에 직접 먹줄을 그었는가?',
    options: [
      {
        id: 'TA_1',
        label: '써놓고 겁이 나 스스로 지웠으나, 꾸중을 받은 뒤 바깥으로 나갔다.',
        shortLabel: '겁이 나 스스로 지웠으나 바깥으로 나감',
      },
      {
        id: 'TA_2',
        label: '남이 볼까 봐 스스로 지웠으나 결국 홍문관까지 올라갔다.',
        shortLabel: '남이 볼까 봐 지웠으나 홍문관에 올라감',
      },
    ],
  },
  B1_: {
    branch: 'B1_',
    question: '벗이 지우고 꾸짖은 편지가 왜 홍문관에 올라갔는가?',
    options: [
      {
        id: 'TB1_1',
        label: '과천의 벗이 꾸짖어 돌려준 글을 글쓴이가 홍문관의 또 다른 벗에게 보냈다.',
        shortLabel: '과천 벗이 돌려준 글을 홍문관 벗에게 보냄',
      },
      {
        id: 'TB1_2',
        label: '홍문관의 벗이 직접 꾸중을 적은 뒤 위로 올렸다.',
        shortLabel: '홍문관 벗이 꾸중을 적은 뒤 위로 올림',
      },
    ],
  },
  B2_: {
    branch: 'B2_',
    question: '아버지가 지우고 꾸짖은 편지가 왜 홍문관에 올라갔는가?',
    options: [
      {
        id: 'TB2_1',
        label: '아버지가 꾸짖어 돌려준 글을 아들이 홍문관의 벗에게 보냈다.',
        shortLabel: '아버지가 돌려준 글을 아들이 벗에게 보냄',
      },
      {
        id: 'TB2_2',
        label: '아버지가 아들의 글을 홍문관 관리에게 넘겼다.',
        shortLabel: '아버지가 아들의 글을 홍문관에 넘김',
      },
    ],
  },
  C_: {
    branch: 'C_',
    question: '편지가 한 차례 만에 어떻게 홍문관 관리의 손에 들어갔는가?',
    options: [
      {
        id: 'TC_1',
        label: '글쓴이가 스승 대신 홍문관 관리에게 바로 보냈다.',
        shortLabel: '글쓴이가 홍문관 관리에게 바로 보냄',
      },
      {
        id: 'TC_2',
        label: '스승이 꾸중을 적은 뒤 처음 접힌 모양 그대로 홍문관에 넘겼다.',
        shortLabel: '스승이 처음 접힌 그대로 홍문관에 넘김',
      },
    ],
  },
};

export const CANONICAL_REPLAY_ACTS: readonly ReplayActSpec[] = [
  {
    actIndex: 1,
    label: '1막 · 작성',
    artKey: 'act1_write',
    caption: '젊은 제자가 짙고 날카로운 붓으로 편지를 써서 길게 한 번 접는다.',
  },
  {
    actIndex: 2,
    label: '2막 · 먹줄',
    artKey: 'act2_inkbar_ok',
    caption: '스승이 옅고 둥근 붓으로 본문의 위험한 구절에 먹줄을 긋는다.',
  },
  {
    actIndex: 3,
    label: '3막 · 꾸중',
    artKey: 'act3_scold_ok',
    caption: '스승이 같은 옅고 둥근 붓으로 왼쪽 여백에 꾸중을 적는다.',
  },
  {
    actIndex: 4,
    label: '4막 · 다시 접힘',
    artKey: 'act4_refold_ok',
    caption: '정체 모를 누군가의 손이 종이를 네모나게 작게 다시 접어 바깥으로 건넨다.',
  },
  {
    actIndex: 5,
    label: '5막 · 홍문관',
    artKey: 'act5_hongmungwan',
    caption: '홍문관의 젊은 관리가 네모나게 접힌 종이를 펼쳐 읽고, 굳은 모습으로 위로 올린다.',
  },
];

export const CONTRADICTION_STOPS: Readonly<Record<StopReasonId, ContradictionStopSpec>> = {
  A_: {
    reason: 'A_',
    stopActIndex: 2,
    actLabel: '2막 · 먹줄',
    artKey: 'act2_inkbar_self',
    caption: '본문을 쓴 제자가 짙고 날카로운 붓으로 거칠게 먹줄을 긋는다.',
    reaction: '음? 먹줄은 저렇게 짙고 날카롭지 않았는데. 먹 색이 옅고 끝이 둥글었어.',
    clashCards: ['C3'],
    blameSlot: 'whoStruck',
    keepMid: false,
  },
  B1_: {
    reason: 'B1_',
    stopActIndex: 3,
    actLabel: '3막 · 꾸중',
    artKey: 'act3_scold_friend',
    caption: '동년배 젊은 벗이 편지를 읽고 여백에 꾸중을 적는다.',
    reaction: "음? 가까운 벗에게 보낸 글이라면 본문에서 왜 상대를 '선생'이라 높여 불렀지?",
    clashCards: ['C2'],
    blameSlot: 'relation',
    keepMid: false,
  },
  B2_: {
    reason: 'B2_',
    stopActIndex: 3,
    actLabel: '3막 · 꾸중',
    artKey: 'act3_scold_father',
    caption: '집안 어른(아버지)이 아들의 편지를 읽고 여백에 꾸중을 적는다.',
    reaction: "음? 아버지에게 올린 글이라면 본문에서 왜 '선생'이라 불렀지?",
    clashCards: ['C2'],
    blameSlot: 'relation',
    keepMid: false,
  },
  C_: {
    reason: 'C_',
    stopActIndex: 4,
    actLabel: '4막 · 전달',
    artKey: 'act4_single_fold',
    caption: '길게 한 번만 접힌 종이가 그대로 홍문관 관리 손에 펼쳐진다.',
    reaction: '음? 종이에는 길게 접힌 자국 위로 네모나게 작게 접은 자국이 또 하나 있었는데.',
    clashCards: ['C5'],
    blameSlot: 'route',
    keepMid: false,
  },
  T_conspire: {
    reason: 'T_conspire',
    stopActIndex: 4,
    actLabel: '4막 · 유포',
    artKey: 'act4_conspire',
    caption: '스승과 제자가 나란히 서서 함께 종이를 바깥으로 내보낸다.',
    reaction:
      '음? 뜻을 모아 퍼뜨릴 글이었다면, 스승이 왜 위험한 구절을 먹줄로 지우고 집안이 멸한다며 꾸짖었겠어?',
    clashCards: ['C3', 'C4'],
    blameSlot: 'top',
    keepMid: true,
  },
  T_report: {
    reason: 'T_report',
    stopActIndex: 4,
    actLabel: '4막 · 고발',
    artKey: 'act4_report',
    caption: '스승이 직접 종이를 접어 홍문관 관리에게 넘긴다.',
    reaction:
      "음? 고발할 증거라면 위험한 구절을 먹줄로 덮어 지웠을 리가 없지. 영감도 홍문관 관리가 '벗을 걱정해' 올렸다 했어.",
    clashCards: ['C3', 'C4', 'C1'],
    blameSlot: 'top',
    keepMid: true,
  },
};

export const COMPLETION_MONOLOGUE =
  '제자가 스승에게 올린 글을 스승이 화를 막으려 지우고 꾸짖었다. 그런데 스승과 제자 사이에서 끝나지 않고, 종이가 다시 작게 접혀 홍문관 관리 손에 들어갔군. …누가 왜 바깥으로 보냈는지, 또 몇 사람이 더 보았는지는 과천에 내려가 직접 확인해야겠다.';
