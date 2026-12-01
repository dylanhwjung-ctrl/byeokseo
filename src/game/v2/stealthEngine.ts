/**
 * 제2장 서막 — 의금부 문서방 야간 잠입 v3 (3중 동선 · 다이이제틱 스텔스 · 6종 문서 탐색)
 *
 * - 22m × 18m 조선 한옥 문서방 3중 동선:
 *    ① 서쪽 곁방 루트 (창호지 미닫이문 2개 + 홍문관 장부 + 서리 낙서 메모)
 *    ② 중앙 정면 루트 (벽걸이 호롱불 + 삐걱 마루 + 나졸 2인 교대 잡담 지점)
 *    ③ 동쪽 바깥 툇마루 루트 (달빛 회랑 + 미닫이문 2개 + 호롱불 + 빈 목궤 은신)
 * - 5대 상호작용:
 *    1) 벽걸이 호롱불 끄기 (3곳) → 어둠 생성 + 나졸이 3.5초간 쪼그려 다시 점화
 *    2) 창호지 미닫이문 여닫기 (4곳) → 닫으면 시야·이동 차단, 열어 두면 나졸이 의심·수색 후 닫음
 *    3) 빈 대형 목궤 은신 (2곳) → 숨어서 추격 따돌리기 (들어가다 목격되면 뚜껑 열림!)
 *    4) 나졸 2인 주기적 교대 잡담 (매 24초마다 3.4초간 중앙 대문 앞 대면)
 *    5) 6종 문서 탐색 (필수 1 + 선택 1 + 꽝/유머/힌트 4) + 조준·반사 돌 던지기
 */

export interface Vec2 {
  x: number;
  z: number;
}

export interface BoxObstacle {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly height: number;
  readonly kind: 'wall' | 'pillar' | 'shelf' | 'chest' | 'table' | 'lattice';
  readonly blocksVision: boolean;
  readonly providesShadow: boolean;
}

export interface CreakBoard {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly halfW: number;
  readonly halfD: number;
}

export interface SlidingDoorState {
  readonly id: string;
  readonly label: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly axis: 'x' | 'z'; // direction door slides when opened
  readonly cx: number;
  readonly cz: number;
  open: boolean;
  slideT: number; // 0 = closed, 1 = open (visual animation)
  investigatedByGuard: boolean;
}

export interface WallLanternState {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  lit: boolean;
  relightCooldown: number;
}

export interface HideChestSpec {
  readonly id: string;
  readonly label: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly entryX: number;
  readonly entryZ: number;
}

export type DocumentId =
  | 'eulsa_chest'
  | 'side_ledger'
  | 'decoy_roster'
  | 'decoy_quit'
  | 'decoy_gapjin'
  | 'decoy_grain';

export interface ArchiveDocSpec {
  readonly id: DocumentId;
  readonly label: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly locked?: boolean; // requires holding E to unlock
  readonly isMainGoal?: boolean;
  readonly isOptionalClue?: boolean;
  readonly title: string;
  readonly body: string;
  readonly note: string;
}

export interface NearbyPrompt {
  readonly kind: 'doc' | 'door' | 'lantern' | 'hideChest' | 'exit';
  readonly id: string;
  readonly label: string;
  readonly actionText: string;
  readonly x: number;
  readonly z: number;
  readonly isLockedChest?: boolean;
}

export type GuardAlertState =
  | 'patrol'
  | 'chat'
  | 'suspicious'
  | 'investigate'
  | 'relight'
  | 'hunt'
  | 'alerted';

export interface PatrolPoint {
  readonly x: number;
  readonly z: number;
  readonly waitSec: number;
  readonly lookYaw?: number;
}

export interface GuardState {
  readonly id: string;
  readonly name: string;
  x: number;
  z: number;
  yaw: number;
  readonly patrol: readonly PatrolPoint[];
  readonly cautionPatrol: readonly PatrolPoint[];
  patrolIdx: number;
  waitTimer: number;
  state: GuardAlertState;
  awareness: number;
  investigateTarget: Vec2 | null;
  investigateTimer: number;
  relightLanternId: string | null;
  relightTimer: number;
  doorToCloseId: string | null;
  graceTimer: number;
  readonly visionRange: number;
  readonly visionHalfAngle: number;
  readonly peripheralRange: number;
  readonly peripheralHalfAngle: number;
  readonly walkSpeed: number;
  readonly investigateSpeed: number;
  readonly huntSpeed: number;
  walkPhase: number;
}

export interface PebbleTrajectory {
  readonly start: Vec2;
  readonly target: Vec2;
  readonly bouncePoint: Vec2 | null;
  readonly landing: Vec2;
  readonly bounced: boolean;
}

export interface FlyingPebble {
  readonly id: number;
  readonly trajectory: PebbleTrajectory;
  age: number;
  readonly duration: number;
  bouncePlayed: boolean;
}

export type ConfrontChoice = 'authority' | 'distract' | 'flee';

export interface ConfrontState {
  guardId: string;
  guardName: string;
  timer: number;
  maxTimer: number;
  cautionActive: boolean;
  authorityAvailable: boolean;
  line: string;
}

export interface StealthInput {
  moveX: number;
  moveZ: number;
  crouch: boolean;
  holdInteract?: boolean;
}

export type StealthEvent =
  | { type: 'footstep'; loud: boolean }
  | { type: 'creakBoard'; x: number; z: number }
  | { type: 'pebbleThrow'; bounced: boolean }
  | { type: 'pebbleBounce'; x: number; z: number }
  | { type: 'pebble'; x: number; z: number; bounced: boolean }
  | { type: 'doorToggle'; id: string; open: boolean }
  | { type: 'lanternSnuff'; id: string }
  | { type: 'lanternRelit'; id: string }
  | { type: 'hideEnter'; chestId: string }
  | { type: 'hideExit'; chestId: string }
  | { type: 'guardSuspicious'; guardId: string }
  | { type: 'guardShout'; guardId: string; line: string }
  | { type: 'cautionEscalated' }
  | { type: 'lockTick'; pin: number }
  | { type: 'lockOpen' }
  | { type: 'confrontStart'; guardId: string }
  | { type: 'bluffSuccess'; line: string }
  | { type: 'evasionStart'; line: string }
  | { type: 'evasionClear' }
  | { type: 'guardCaught'; guardId: string; line: string }
  | { type: 'documentFound'; id: DocumentId; title: string; body: string; note: string; isDecoy: boolean }
  | { type: 'missionComplete'; gotOptionalLedger: boolean };

export type StealthPhase =
  | 'playing'
  | 'confront'
  | 'evasion'
  | 'reading'
  | 'caught'
  | 'complete';

export interface StealthSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  crouching: boolean;
  inShadow: boolean;
  inDarkZone: boolean;
  hiddenInChestId: string | null;
  moving: boolean;
  walkPhase: number;
  pebbleCooldown: number;
  maxAwareness: number;
  nearestGuardDist: number;
  cautionMode: boolean;
  bluffsRemaining: number;
  evasionTimer: number;
  lastKnownPos: Vec2 | null;
  chestLockProgress: number;
  pickingChest: boolean;
  phase: StealthPhase;
  confront: ConfrontState | null;
  caughtLine: string | null;
  calloutText: string | null;
  gotEulsaRecord: boolean;
  gotOptionalLedger: boolean;
  checkedDocs: readonly DocumentId[];
  nearbyPrompt: NearbyPrompt | null;
  objectiveText: string;
  guards: readonly GuardState[];
  doors: readonly SlidingDoorState[];
  lanterns: readonly WallLanternState[];
  hideChests: readonly HideChestSpec[];
  flyingPebbles: readonly FlyingPebble[];
  creakBoards: readonly CreakBoard[];
}

export const MAP_BOUNDS = {
  minX: -10.6,
  maxX: 10.6,
  minZ: -8.6,
  maxZ: 8.6,
} as const;

export const PLAYER_RADIUS = 0.34;
const GUARD_RADIUS = 0.34;
const LOCK_DURATION_SEC = 2.4;
export const PEBBLE_MAX_RANGE = 6.0;

export const EXIT_DOOR_POS: Vec2 = { x: 0.0, z: 8.15 };

export const STEALTH_OBSTACLES: readonly BoxObstacle[] = [
  // ── 남쪽 회랑 엄폐물 (기둥 + 책궤 + 입구 당직 책상) ──
  { id: 'cover_sw', minX: -4.6, maxX: -2.4, minZ: 4.9, maxZ: 5.9, height: 1.35, kind: 'chest', blocksVision: true, providesShadow: true },
  { id: 'cover_se', minX: 2.2, maxX: 4.4, minZ: 4.9, maxZ: 5.9, height: 1.35, kind: 'chest', blocksVision: true, providesShadow: true },
  { id: 'pillar_c', minX: -0.45, maxX: 0.45, minZ: 5.0, maxZ: 5.8, height: 3.4, kind: 'pillar', blocksVision: true, providesShadow: true },
  { id: 'desk_entry', minX: -9.8, maxX: -8.0, minZ: 5.6, maxZ: 6.8, height: 0.88, kind: 'table', blocksVision: false, providesShadow: false },

  // ── 중앙 가로 분할 벽 (서쪽 미닫이문 -8.2..-6.2 / 중앙 대문 -1.2..1.2) ──
  { id: 'wall_mid_w', minX: -10.8, maxX: -8.2, minZ: 1.0, maxZ: 1.45, height: 3.1, kind: 'wall', blocksVision: true, providesShadow: true },
  { id: 'wall_mid_c1', minX: -6.2, maxX: -1.2, minZ: 1.0, maxZ: 1.45, height: 3.1, kind: 'wall', blocksVision: true, providesShadow: true },
  { id: 'wall_mid_c2', minX: 1.2, maxX: 6.6, minZ: 1.0, maxZ: 1.45, height: 3.1, kind: 'wall', blocksVision: true, providesShadow: true },

  // ── 서쪽 곁방 ↔ 북쪽 본서고 세로 벽 (북쪽 미닫이문 z -4.4..-2.4) ──
  { id: 'wall_west_s', minX: -5.4, maxX: -5.0, minZ: -2.4, maxZ: 1.0, height: 3.0, kind: 'wall', blocksVision: true, providesShadow: true },
  { id: 'wall_west_n', minX: -5.4, maxX: -5.0, minZ: -8.8, maxZ: -4.4, height: 3.0, kind: 'wall', blocksVision: true, providesShadow: true },
  { id: 'table_hongmun', minX: -9.6, maxX: -7.8, minZ: -2.2, maxZ: -1.0, height: 0.85, kind: 'table', blocksVision: false, providesShadow: false },
  { id: 'chest_quit_stand', minX: -9.8, maxX: -8.2, minZ: -8.2, maxZ: -7.2, height: 0.92, kind: 'chest', blocksVision: false, providesShadow: false },

  // ── 동쪽 실내 ↔ 바깥 달빛 툇마루 세로 창호지 벽 (미닫이문 z 3.4..5.4 & -5.2..-3.2) ──
  { id: 'wall_veranda_s', minX: 6.6, maxX: 7.0, minZ: 5.4, maxZ: 8.8, height: 3.0, kind: 'lattice', blocksVision: true, providesShadow: true },
  { id: 'wall_veranda_m', minX: 6.6, maxX: 7.0, minZ: -3.2, maxZ: 3.4, height: 3.0, kind: 'lattice', blocksVision: true, providesShadow: true },
  { id: 'wall_veranda_n', minX: 6.6, maxX: 7.0, minZ: -8.8, maxZ: -5.2, height: 3.0, kind: 'lattice', blocksVision: true, providesShadow: true },

  // ── 북쪽 본서고 높은 서가 + 북벽 문서함 3개 (갑진 · 을사 · 선혜청) ──
  { id: 'shelf_left', minX: -2.6, maxX: -1.7, minZ: -5.2, maxZ: -2.0, height: 2.45, kind: 'shelf', blocksVision: true, providesShadow: true },
  { id: 'shelf_right', minX: 1.8, maxX: 2.7, minZ: -5.2, maxZ: -2.0, height: 2.45, kind: 'shelf', blocksVision: true, providesShadow: true },
  { id: 'stand_gapjin', minX: -4.4, maxX: -3.1, minZ: -8.4, maxZ: -7.5, height: 0.95, kind: 'chest', blocksVision: false, providesShadow: false },
  { id: 'stand_eulsa', minX: -0.8, maxX: 0.8, minZ: -8.4, maxZ: -7.5, height: 0.95, kind: 'chest', blocksVision: false, providesShadow: false },
  { id: 'stand_grain', minX: 3.3, maxX: 4.7, minZ: -8.4, maxZ: -7.5, height: 0.95, kind: 'chest', blocksVision: false, providesShadow: false },
];

export const HIDE_CHESTS: readonly HideChestSpec[] = [
  {
    id: 'hide_sw',
    label: '빈 목궤',
    minX: -10.3,
    maxX: -9.1,
    minZ: 2.0,
    maxZ: 3.4,
    entryX: -8.55,
    entryZ: 2.7,
  },
  {
    id: 'hide_veranda',
    label: '빈 목궤',
    minX: 9.2,
    maxX: 10.3,
    minZ: -7.6,
    maxZ: -6.2,
    entryX: 8.6,
    entryZ: -6.9,
  },
];

export const CREAK_BOARDS: readonly CreakBoard[] = [
  { id: 'creak_center_door', x: 0.0, z: 1.22, halfW: 0.95, halfD: 0.42 },
  { id: 'creak_north_aisle', x: -0.2, z: -3.4, halfW: 0.9, halfD: 0.48 },
  { id: 'creak_veranda', x: 8.75, z: 0.3, halfW: 1.15, halfD: 0.5 },
  { id: 'creak_west_room', x: -7.2, z: -4.6, halfW: 0.95, halfD: 0.45 },
];

export const ARCHIVE_DOCS: readonly ArchiveDocSpec[] = [
  {
    id: 'eulsa_chest',
    label: '문서함',
    x: 0.0,
    z: -7.0,
    radius: 1.55,
    locked: true,
    isMainGoal: true,
    title: '을사년(1545) 사화 낙향록 · 초시 방목',
    body:
      '【오경수(吳景洙)】 1545년 을사사화 직후 벼슬을 놓고 과천 낙향.\n' +
      '【신도겸(申道謙)】 1545년 가을 초시 낙방 · 오경수 문하.',
    note: '찾던 을사년 기록이다. 이제 남쪽 출입문으로 빠져나가라.',
  },
  {
    id: 'side_ledger',
    label: '서안 장부',
    x: -8.7,
    z: -0.55,
    radius: 1.55,
    isOptionalClue: true,
    title: '홍문관 출입 장부 (9월 14일)',
    body: '【9월 14일】 홍문관 정자 박윤소, 과천 사서 1건을 부제학 정언각에게 직접 올림. (공문 번호 미기재)',
    note: '정언각은 어제 오후부터 이미 이 편지를 쥐고 있었다.',
  },
  {
    id: 'decoy_roster',
    label: '당직 책상 장부',
    x: -8.9,
    z: 5.05,
    radius: 1.55,
    title: '의금부 야간 당직 교대표',
    body:
      '· 회랑과 서고 당직은 매 시진마다 중앙 대문 앞에서 만나 교대 안부를 확인함.\n' +
      '· 동쪽 툇마루 호롱불은 기름이 적어 작은 바람에도 자주 꺼지니 수시로 살필 것.',
    note: '사건 기록은 아니지만… 두 나졸의 동선과 호롱불 틈새를 알았다.',
  },
  {
    id: 'decoy_quit',
    label: '구석 문서함',
    x: -9.0,
    z: -6.7,
    radius: 1.55,
    title: '접힌 쪽지 (서리의 낙서)',
    body:
      '「금일도 밤샘 당직이다. 대감님은 어찌 이리 글이 길으신지…\n' +
      '아, 빨리 파하고 저잣거리에서 국밥에 탁주 한 사발 하고 싶군. — 사흘째 못 잔 아전」',
    note: '…여긴 헛짚었다. 을사년 기록은 안쪽 본서고에 있을 것이다.',
  },
  {
    id: 'decoy_gapjin',
    label: '문서함',
    x: -3.75,
    z: -7.0,
    radius: 1.45,
    title: '갑진년(1544) 한성부 호구 장부',
    body: '중종 39년 한성부 남부 방리별 호구 집계. 먼지만 잔뜩 앉은 낡은 장부다.',
    note: '을사년보다 한 해 앞선 궤짝이다. 바로 옆 궤짝을 살펴보자.',
  },
  {
    id: 'decoy_grain',
    label: '문서함',
    x: 4.0,
    z: -7.0,
    radius: 1.45,
    title: '선혜청 가을 곡물 출납부',
    body: '평안도 세미 삼백 석, 대두 칠십 석, 창고 수리비 이십 냥…',
    note: '사건과는 아무 상관 없는 회계 장부다.',
  },
];

function createInitialDoors(): SlidingDoorState[] {
  return [
    {
      id: 'door_west_south',
      label: '서쪽 미닫이문',
      minX: -8.2,
      maxX: -6.2,
      minZ: 1.08,
      maxZ: 1.38,
      axis: 'x',
      cx: -7.2,
      cz: 1.23,
      open: false,
      slideT: 0,
      investigatedByGuard: false,
    },
    {
      id: 'door_west_north',
      label: '서고 곁문',
      minX: -5.35,
      maxX: -5.05,
      minZ: -4.4,
      maxZ: -2.4,
      axis: 'z',
      cx: -5.2,
      cz: -3.4,
      open: false,
      slideT: 0,
      investigatedByGuard: false,
    },
    {
      id: 'door_east_south',
      label: '툇마루 남문',
      minX: 6.65,
      maxX: 6.95,
      minZ: 3.4,
      maxZ: 5.4,
      axis: 'z',
      cx: 6.8,
      cz: 4.4,
      open: false,
      slideT: 0,
      investigatedByGuard: false,
    },
    {
      id: 'door_east_north',
      label: '툇마루 북문',
      minX: 6.65,
      maxX: 6.95,
      minZ: -5.2,
      maxZ: -3.2,
      axis: 'z',
      cx: 6.8,
      cz: -4.2,
      open: false,
      slideT: 0,
      investigatedByGuard: false,
    },
  ];
}

function createInitialLanterns(): WallLanternState[] {
  return [
    { id: 'lantern_hall_w', x: -5.5, z: 1.78, radius: 3.4, lit: true, relightCooldown: 0 },
    { id: 'lantern_center', x: 1.45, z: 1.78, radius: 3.5, lit: true, relightCooldown: 0 },
    { id: 'lantern_veranda', x: 7.35, z: -0.8, radius: 3.3, lit: true, relightCooldown: 0 },
  ];
}

function createInitialGuards(): GuardState[] {
  return [
    {
      id: 'guard_hall',
      name: '회랑 당직 나졸',
      x: -5.4,
      z: 3.1,
      yaw: Math.PI / 2,
      patrol: [
        { x: -6.4, z: 3.1, waitSec: 1.1, lookYaw: 0.25 },
        { x: 0.0, z: 3.1, waitSec: 0.85, lookYaw: 0.0 },
        { x: 5.2, z: 3.1, waitSec: 1.1, lookYaw: -0.25 },
        { x: 0.0, z: 3.1, waitSec: 0.7, lookYaw: Math.PI },
      ],
      cautionPatrol: [
        { x: -6.4, z: 3.1, waitSec: 0.7, lookYaw: 0.1 },
        { x: -6.2, z: 6.9, waitSec: 0.8, lookYaw: Math.PI / 2 },
        { x: -1.1, z: 6.6, waitSec: 0.7, lookYaw: Math.PI },
        { x: 0.0, z: 3.0, waitSec: 0.6, lookYaw: Math.PI / 2 },
        { x: 5.3, z: 3.1, waitSec: 0.7, lookYaw: 0.0 },
        { x: 5.2, z: 6.7, waitSec: 0.8, lookYaw: -Math.PI / 2 },
      ],
      patrolIdx: 1,
      waitTimer: 0,
      state: 'patrol',
      awareness: 0,
      investigateTarget: null,
      investigateTimer: 0,
      relightLanternId: null,
      relightTimer: 0,
      doorToCloseId: null,
      graceTimer: 0,
      visionRange: 5.6,
      visionHalfAngle: (27 * Math.PI) / 180,
      peripheralRange: 3.7,
      peripheralHalfAngle: (55 * Math.PI) / 180,
      walkSpeed: 1.55,
      investigateSpeed: 2.05,
      huntSpeed: 2.55,
      walkPhase: 0,
    },
    {
      id: 'guard_archive',
      name: '서고 수직 나졸',
      x: 4.5,
      z: -2.4,
      yaw: Math.PI,
      patrol: [
        { x: 4.5, z: -1.0, waitSec: 1.0, lookYaw: Math.PI * 0.88 },
        { x: 4.5, z: -6.3, waitSec: 0.9, lookYaw: -Math.PI / 2 },
        { x: 0.0, z: -6.3, waitSec: 1.4, lookYaw: 0.06 },
        { x: 4.5, z: -6.3, waitSec: 0.5, lookYaw: 0 },
      ],
      cautionPatrol: [
        { x: 4.6, z: -0.9, waitSec: 0.6, lookYaw: -Math.PI / 2 },
        { x: 0.0, z: -0.9, waitSec: 0.7, lookYaw: Math.PI },
        { x: -3.7, z: -1.1, waitSec: 0.7, lookYaw: Math.PI },
        { x: -3.7, z: -6.3, waitSec: 0.8, lookYaw: Math.PI / 2 },
        { x: 0.0, z: -6.3, waitSec: 1.0, lookYaw: 0 },
        { x: 4.6, z: -6.3, waitSec: 0.6, lookYaw: 0 },
      ],
      patrolIdx: 1,
      waitTimer: 0,
      state: 'patrol',
      awareness: 0,
      investigateTarget: null,
      investigateTimer: 0,
      relightLanternId: null,
      relightTimer: 0,
      doorToCloseId: null,
      graceTimer: 0,
      visionRange: 5.5,
      visionHalfAngle: (27 * Math.PI) / 180,
      peripheralRange: 3.6,
      peripheralHalfAngle: (54 * Math.PI) / 180,
      walkSpeed: 1.5,
      investigateSpeed: 2.0,
      huntSpeed: 2.5,
      walkPhase: 1.5,
    },
  ];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(current: number, target: number, factor: number): number {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * clamp(factor, 0, 1));
}

export function segmentIntersectsBox(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  box: { minX: number; maxX: number; minZ: number; maxZ: number },
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  let tmin = 0;
  let tmax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (ax < box.minX || ax > box.maxX) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (box.minX - ax) * inv;
    let t2 = (box.maxX - ax) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (az < box.minZ || az > box.maxZ) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (box.minZ - az) * inv;
    let t2 = (box.maxZ - az) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  return tmin <= tmax && tmax >= 0 && tmin <= 1;
}

export function resolveCircleObstacles(
  x: number,
  z: number,
  radius: number,
  obstacles: readonly { minX: number; maxX: number; minZ: number; maxZ: number }[],
): Vec2 {
  let px = clamp(x, MAP_BOUNDS.minX + radius, MAP_BOUNDS.maxX - radius);
  let pz = clamp(z, MAP_BOUNDS.minZ + radius, MAP_BOUNDS.maxZ - radius);

  for (let pass = 0; pass < 2; pass++) {
    for (const box of obstacles) {
      const closestX = clamp(px, box.minX, box.maxX);
      const closestZ = clamp(pz, box.minZ, box.maxZ);
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          px += (dx / dist) * overlap;
          pz += (dz / dist) * overlap;
        } else {
          const dLeft = Math.abs(px - box.minX);
          const dRight = Math.abs(box.maxX - px);
          const dTop = Math.abs(pz - box.minZ);
          const dBot = Math.abs(box.maxZ - pz);
          const m = Math.min(dLeft, dRight, dTop, dBot);
          if (m === dLeft) px = box.minX - radius;
          else if (m === dRight) px = box.maxX + radius;
          else if (m === dTop) pz = box.minZ - radius;
          else pz = box.maxZ + radius;
        }
      }
    }
    px = clamp(px, MAP_BOUNDS.minX + radius, MAP_BOUNDS.maxX - radius);
    pz = clamp(pz, MAP_BOUNDS.minZ + radius, MAP_BOUNDS.maxZ - radius);
  }

  return { x: px, z: pz };
}

export function isNearShadowCover(
  x: number,
  z: number,
  obstacles: readonly BoxObstacle[],
): boolean {
  const pad = 0.8;
  for (const box of obstacles) {
    if (!box.providesShadow) continue;
    const cx = clamp(x, box.minX, box.maxX);
    const cz = clamp(z, box.minZ, box.maxZ);
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz <= pad * pad) return true;
  }
  return false;
}

export function hasLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  obstacles: readonly BoxObstacle[],
  closedDoors: readonly SlidingDoorState[] = [],
): boolean {
  for (const box of obstacles) {
    if (!box.blocksVision) continue;
    if (segmentIntersectsBox(ax, az, bx, bz, box)) return false;
  }
  for (const door of closedDoors) {
    if (!door.open && segmentIntersectsBox(ax, az, bx, bz, door)) return false;
  }
  return true;
}

/** 돌 던지기 2D 레이캐스트 + 장애물/닫힌 문 반사(튕김) 궤적 */
export function computePebbleTrajectory(
  startX: number,
  startZ: number,
  desiredX: number,
  desiredZ: number,
  obstacles: readonly BoxObstacle[],
  deflectionRad = 0,
  closedDoors: readonly SlidingDoorState[] = [],
): PebbleTrajectory {
  let dx = desiredX - startX;
  let dz = desiredZ - startZ;
  let len = Math.hypot(dx, dz);
  if (len < 0.4) {
    dx = 0;
    dz = -1.6;
    len = 1.6;
  }
  const clampedLen = Math.min(PEBBLE_MAX_RANGE, Math.max(1.1, len));
  const dirX = dx / len;
  const dirZ = dz / len;
  const targetX = clamp(startX + dirX * clampedLen, MAP_BOUNDS.minX + 0.25, MAP_BOUNDS.maxX - 0.25);
  const targetZ = clamp(startZ + dirZ * clampedLen, MAP_BOUNDS.minZ + 0.25, MAP_BOUNDS.maxZ - 0.25);

  const segDx = targetX - startX;
  const segDz = targetZ - startZ;

  const colliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  for (const box of obstacles) {
    if (box.height >= 1.15) colliders.push(box);
  }
  for (const d of closedDoors) {
    if (!d.open) colliders.push(d);
  }

  let bestT = Infinity;
  let hitNx = 0;
  let hitNz = 0;

  for (const box of colliders) {
    let tmin = 0;
    let tmax = 1;
    let nx = 0;
    let nz = 0;

    if (Math.abs(segDx) < 1e-6) {
      if (startX < box.minX || startX > box.maxX) continue;
    } else {
      const inv = 1 / segDx;
      let t1 = (box.minX - startX) * inv;
      let t2 = (box.maxX - startX) * inv;
      let n = -1;
      if (t1 > t2) {
        [t1, t2] = [t2, t1];
        n = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        nx = n;
        nz = 0;
      }
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(segDz) < 1e-6) {
      if (startZ < box.minZ || startZ > box.maxZ) continue;
    } else {
      const inv = 1 / segDz;
      let t1 = (box.minZ - startZ) * inv;
      let t2 = (box.maxZ - startZ) * inv;
      let n = -1;
      if (t1 > t2) {
        [t1, t2] = [t2, t1];
        n = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        nx = 0;
        nz = n;
      }
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (tmin > 0.03 && tmin < bestT && tmin <= 1) {
      bestT = tmin;
      hitNx = nx;
      hitNz = nz;
    }
  }

  if (!Number.isFinite(bestT)) {
    const cleanLanding = resolveCircleObstacles(targetX, targetZ, 0.2, colliders);
    return {
      start: { x: startX, z: startZ },
      target: { x: targetX, z: targetZ },
      bouncePoint: null,
      landing: cleanLanding,
      bounced: false,
    };
  }

  const hitX = startX + segDx * bestT + hitNx * 0.14;
  const hitZ = startZ + segDz * bestT + hitNz * 0.14;

  const dot = dirX * hitNx + dirZ * hitNz;
  let refX = dirX - 2 * dot * hitNx;
  let refZ = dirZ - 2 * dot * hitNz;

  if (Math.abs(deflectionRad) > 1e-4) {
    const c = Math.cos(deflectionRad);
    const s = Math.sin(deflectionRad);
    const rx = refX * c - refZ * s;
    const rz = refX * s + refZ * c;
    refX = rx;
    refZ = rz;
  }

  const remaining = Math.max(0.85, clampedLen * (1 - bestT) * 0.68 + 0.55);
  const landing = resolveCircleObstacles(hitX + refX * remaining, hitZ + refZ * remaining, 0.22, colliders);

  return {
    start: { x: startX, z: startZ },
    target: { x: targetX, z: targetZ },
    bouncePoint: { x: hitX, z: hitZ },
    landing,
    bounced: true,
  };
}

export class StealthEngine {
  readonly obstacles = STEALTH_OBSTACLES;
  readonly docs = ARCHIVE_DOCS;
  readonly creakBoards = CREAK_BOARDS;
  readonly hideChests = HIDE_CHESTS;

  private playerX = 0.0;
  private playerZ = 7.35;
  private playerYaw = Math.PI;
  private crouching = false;
  private moving = false;
  private walkPhase = 0;
  private stepAccum = 0;
  private pebbleCooldown = 0;
  private creakCooldown = 0;

  private hiddenInChestId: string | null = null;
  private seenEnteringChest = false;

  private phase: StealthPhase = 'playing';
  private caughtLine: string | null = null;
  private calloutText: string | null = null;
  private calloutTimer = 0;

  private cautionMode = false;
  private disturbanceCount = 0;
  private snuffedCount = 0;
  private bluffsRemaining = 1;
  private authorityBluffUsed = false;
  private evasionTimer = 0;
  private lastKnownPos: Vec2 | null = null;

  /** 나졸 2인 교대 잡담 주기 타이머 */
  private chatScheduleTimer = 18.0;
  private chatActiveTimer = 0;

  private chestLockProgress = 0;
  private chestLockedPins = 0;
  private pickingChest = false;

  private confront: ConfrontState | null = null;
  private gotEulsaRecord = false;
  private gotOptionalLedger = false;
  private checkedDocs = new Set<DocumentId>();

  private guards: GuardState[] = createInitialGuards();
  private doors: SlidingDoorState[] = createInitialDoors();
  private lanterns: WallLanternState[] = createInitialLanterns();
  private flyingPebbles: FlyingPebble[] = [];
  private nextPebbleId = 1;
  private checkpoint: Vec2 = { x: 0.0, z: 7.35 };

  resetAll(): void {
    this.playerX = 0.0;
    this.playerZ = 7.35;
    this.playerYaw = Math.PI;
    this.crouching = false;
    this.moving = false;
    this.walkPhase = 0;
    this.stepAccum = 0;
    this.pebbleCooldown = 0;
    this.creakCooldown = 0;
    this.hiddenInChestId = null;
    this.seenEnteringChest = false;
    this.phase = 'playing';
    this.caughtLine = null;
    this.calloutText = null;
    this.calloutTimer = 0;
    this.cautionMode = false;
    this.disturbanceCount = 0;
    this.snuffedCount = 0;
    this.bluffsRemaining = 1;
    this.authorityBluffUsed = false;
    this.evasionTimer = 0;
    this.lastKnownPos = null;
    this.chatScheduleTimer = 18.0;
    this.chatActiveTimer = 0;
    this.chestLockProgress = 0;
    this.chestLockedPins = 0;
    this.pickingChest = false;
    this.confront = null;
    this.gotEulsaRecord = false;
    this.gotOptionalLedger = false;
    this.checkedDocs.clear();
    this.guards = createInitialGuards();
    this.doors = createInitialDoors();
    this.lanterns = createInitialLanterns();
    this.flyingPebbles = [];
    this.checkpoint = { x: 0.0, z: 7.35 };
  }

  retryFromCheckpoint(): void {
    this.playerX = this.checkpoint.x;
    this.playerZ = this.checkpoint.z;
    this.playerYaw = this.gotEulsaRecord ? 0 : Math.PI;
    this.crouching = true;
    this.moving = false;
    this.hiddenInChestId = null;
    this.seenEnteringChest = false;
    this.phase = 'playing';
    this.caughtLine = null;
    this.calloutText = null;
    this.calloutTimer = 0;
    this.evasionTimer = 0;
    this.lastKnownPos = null;
    this.pickingChest = false;
    this.confront = null;
    this.bluffsRemaining = 1;
    this.authorityBluffUsed = false;
    this.flyingPebbles = [];
    this.guards = createInitialGuards();
    if (this.gotEulsaRecord && this.guards[1]) {
      this.guards[1].x = 4.5;
      this.guards[1].z = -1.4;
      this.guards[1].yaw = 0;
      this.guards[1].patrolIdx = 1;
    }
  }

  closeReading(): void {
    if (this.phase === 'reading') {
      this.phase = this.evasionTimer > 0 ? 'evasion' : 'playing';
    }
  }

  setPlayerPosition(x: number, z: number, crouch = false): void {
    this.playerX = x;
    this.playerZ = z;
    this.crouching = crouch;
    this.hiddenInChestId = null;
  }

  private getActiveMoveColliders(): Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> {
    const list: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [
      ...this.obstacles,
      ...this.hideChests,
    ];
    for (const d of this.doors) {
      if (!d.open) list.push(d);
    }
    return list;
  }

  previewPebbleTrajectory(targetX: number, targetZ: number): PebbleTrajectory {
    return computePebbleTrajectory(
      this.playerX,
      this.playerZ,
      targetX,
      targetZ,
      this.obstacles,
      0,
      this.doors,
    );
  }

  tossPebble(target?: Vec2, deterministicDeflection?: number): StealthEvent[] {
    if (
      (this.phase !== 'playing' && this.phase !== 'evasion') ||
      this.pebbleCooldown > 0 ||
      this.hiddenInChestId !== null
    ) {
      return [];
    }

    const desiredX = target ? target.x : this.playerX + Math.sin(this.playerYaw) * 3.8;
    const desiredZ = target ? target.z : this.playerZ + Math.cos(this.playerYaw) * 3.8;
    const deflect =
      deterministicDeflection !== undefined
        ? deterministicDeflection
        : (Math.random() - 0.5) * 0.62;

    const traj = computePebbleTrajectory(
      this.playerX,
      this.playerZ,
      desiredX,
      desiredZ,
      this.obstacles,
      deflect,
      this.doors,
    );

    const aimDx = traj.target.x - this.playerX;
    const aimDz = traj.target.z - this.playerZ;
    if (Math.hypot(aimDx, aimDz) > 0.1) {
      this.playerYaw = Math.atan2(aimDx, aimDz);
    }

    this.pebbleCooldown = 4.5;
    this.flyingPebbles.push({
      id: this.nextPebbleId++,
      trajectory: traj,
      age: 0,
      duration: traj.bounced ? 0.38 : 0.26,
      bouncePlayed: false,
    });

    return [{ type: 'pebbleThrow', bounced: traj.bounced }];
  }

  /** 단발 상호작용: 목궤 나오기/들어가기 · 문 여닫기 · 호롱불 끄기 · 열리지 않은 장부 열람 · 탈출 */
  interact(): StealthEvent[] {
    if (this.phase !== 'playing' && this.phase !== 'evasion') return [];

    // 목궤 안에 숨어 있으면 나오기!
    if (this.hiddenInChestId) {
      const cid = this.hiddenInChestId;
      const chest = this.hideChests.find((c) => c.id === cid);
      this.hiddenInChestId = null;
      this.seenEnteringChest = false;
      if (chest) {
        this.playerX = chest.entryX;
        this.playerZ = chest.entryZ;
      }
      this.crouching = true;
      return [{ type: 'hideExit', chestId: cid }];
    }

    const prompt = this.findNearbyPrompt();
    if (!prompt) return [];

    // 1) 빈 목궤 들어가기
    if (prompt.kind === 'hideChest') {
      const chest = this.hideChests.find((c) => c.id === prompt.id)!;
      // 나졸이 바로 보고 있는 중에 들어갔는지 기록!
      let seen = false;
      for (const g of this.guards) {
        const d = Math.hypot(this.playerX - g.x, this.playerZ - g.z);
        if (d <= g.visionRange && hasLineOfSight(g.x, g.z, this.playerX, this.playerZ, this.obstacles, this.doors)) {
          const ang = Math.abs(normalizeAngle(Math.atan2(this.playerX - g.x, this.playerZ - g.z) - g.yaw));
          if (ang <= g.visionHalfAngle * 1.25 || g.state === 'hunt') {
            seen = true;
            g.investigateTarget = { x: chest.entryX, z: chest.entryZ };
            g.investigateTimer = 5.0;
            g.state = 'hunt';
          }
        }
      }
      this.hiddenInChestId = chest.id;
      this.seenEnteringChest = seen;
      this.moving = false;
      this.pickingChest = false;
      return [{ type: 'hideEnter', chestId: chest.id }];
    }

    // 2) 창호지 미닫이문 여닫기
    if (prompt.kind === 'door') {
      const door = this.doors.find((d) => d.id === prompt.id)!;
      door.open = !door.open;
      if (!door.open) door.investigatedByGuard = false;
      const evs: StealthEvent[] = [{ type: 'doorToggle', id: door.id, open: door.open }];
      // 미닫이문 여닫는 미세한 소리 (2.6m)
      this.emitSound(door.cx, door.cz, 2.6, 'step', evs);
      return evs;
    }

    // 3) 벽걸이 호롱불 불어 끄기
    if (prompt.kind === 'lantern') {
      const lan = this.lanterns.find((l) => l.id === prompt.id)!;
      if (lan.lit) {
        lan.lit = false;
        this.snuffedCount += 1;
        const evs: StealthEvent[] = [{ type: 'lanternSnuff', id: lan.id }];
        if (this.snuffedCount >= 2 && !this.cautionMode) {
          this.escalateToCaution(evs);
        }
        return evs;
      }
      return [];
    }

    // 4) 문서 열람 (자물쇠 없는 5종 — 진짜 선택 단서 + 꽝 4종)
    if (prompt.kind === 'doc') {
      const doc = this.docs.find((d) => d.id === prompt.id)!;
      if (doc.locked) return []; // 을사년 문서함은 E 길게 누름으로 해제
      this.checkedDocs.add(doc.id);
      if (doc.isOptionalClue) this.gotOptionalLedger = true;
      this.phase = 'reading';
      return [
        {
          type: 'documentFound',
          id: doc.id,
          title: doc.title,
          body: doc.body,
          note: doc.note,
          isDecoy: !doc.isMainGoal && !doc.isOptionalClue,
        },
      ];
    }

    // 5) 남쪽 문 탈출
    if (prompt.kind === 'exit' && this.gotEulsaRecord) {
      this.phase = 'complete';
      return [{ type: 'missionComplete', gotOptionalLedger: this.gotOptionalLedger }];
    }

    return [];
  }

  resolveConfront(choice: ConfrontChoice): StealthEvent[] {
    if (this.phase !== 'confront' || !this.confront) return [];
    const cf = this.confront;
    const guard = this.guards.find((g) => g.id === cf.guardId);
    this.confront = null;
    const events: StealthEvent[] = [];

    if (choice === 'authority' && !this.authorityBluffUsed) {
      this.authorityBluffUsed = true;
      this.bluffsRemaining = Math.max(0, this.bluffsRemaining - 1);
      this.escalateToCaution(events);
      if (guard) {
        guard.awareness = 0;
        guard.state = 'patrol';
        guard.investigateTarget = null;
        guard.graceTimer = 3.4;
        guard.yaw = normalizeAngle(guard.yaw + Math.PI);
      }
      this.phase = 'playing';
      const line = '「…부제학 나리 명이라면 어쩔 수 없지요.」';
      this.setCallout(line, 2.8);
      events.push({ type: 'bluffSuccess', line });
      return events;
    }

    if (choice === 'distract' && !this.cautionMode) {
      this.bluffsRemaining = Math.max(0, this.bluffsRemaining - 1);
      if (guard) {
        guard.awareness = 0;
        guard.state = 'patrol';
        guard.investigateTarget = null;
        guard.graceTimer = 3.2;
        guard.yaw = normalizeAngle(guard.yaw + Math.PI * 0.75);
      }
      this.phase = 'playing';
      const line = '「어, 정말 기름이 새나…?」';
      this.setCallout(line, 2.4);
      events.push({ type: 'bluffSuccess', line });
      return events;
    }

    const line =
      choice === 'distract'
        ? '「수작 부리지 마십시오! 서십시오!」'
        : choice === 'authority'
          ? '「아까도 그 말씀이셨습니다! 서십시오!」'
          : '「거기 서십시오, 도사 나리!」';
    this.startEvasion(events, guard?.id ?? 'guard_hall', line, choice === 'flee' ? 1.35 : 1.15);
    return events;
  }

  private setCallout(text: string, sec = 2.6): void {
    this.calloutText = text;
    this.calloutTimer = sec;
  }

  private escalateToCaution(events: StealthEvent[]): void {
    if (this.cautionMode) return;
    this.cautionMode = true;
    for (const g of this.guards) {
      g.patrolIdx = 0;
      if (g.state === 'chat') g.state = 'patrol';
    }
    this.chatActiveTimer = 0;
    this.setCallout('「뭔가 이상하네… 구석구석 훑어보게!」', 2.8);
    events.push({ type: 'cautionEscalated' });
  }

  private registerDisturbance(events: StealthEvent[]): void {
    this.disturbanceCount += 1;
    if (this.disturbanceCount >= 2 && !this.cautionMode) {
      this.escalateToCaution(events);
    }
  }

  private startEvasion(
    events: StealthEvent[],
    sourceGuardId: string,
    line: string,
    graceSec = 1.2,
  ): void {
    this.phase = 'evasion';
    this.evasionTimer = 10.0;
    this.lastKnownPos = { x: this.playerX, z: this.playerZ };
    this.escalateToCaution(events);

    for (const g of this.guards) {
      g.state = 'hunt';
      g.investigateTarget = { x: this.playerX, z: this.playerZ };
      g.investigateTimer = 10.0;
      g.awareness = g.id === sourceGuardId ? 0.55 : 0.4;
      g.graceTimer = graceSec;
      g.relightLanternId = null;
    }
    this.setCallout(line, 2.8);
    events.push({ type: 'evasionStart', line });
  }

  private emitSound(
    x: number,
    z: number,
    radius: number,
    kind: 'step' | 'pebble' | 'creak' | 'lock',
    events: StealthEvent[],
  ): void {
    let alertedGuard: GuardState | null = null;
    for (const g of this.guards) {
      if (g.state === 'alerted' || g.graceTimer > 0) continue;
      // 닫힌 미닫이문을 사이에 두고 있으면 소음 반경이 45% 감쇠!
      const blockedByDoor = this.doors.some((d) => !d.open && segmentIntersectsBox(x, z, g.x, g.z, d));
      const effRadius = blockedByDoor ? radius * 0.55 : radius;
      const d = Math.hypot(x - g.x, z - g.z);
      if (d <= effRadius) {
        const wasPatrol = g.state === 'patrol' || g.state === 'chat';
        g.investigateTarget = { x, z };
        g.investigateTimer = kind === 'step' ? 2.1 : 3.8;
        g.relightLanternId = null;
        if (g.state !== 'hunt') g.state = 'investigate';
        g.awareness = Math.max(g.awareness, kind === 'step' ? 0.3 : 0.48);
        if (!alertedGuard) alertedGuard = g;
        if (wasPatrol) {
          events.push({ type: 'guardSuspicious', guardId: g.id });
        }
      }
    }

    if (alertedGuard && (kind === 'pebble' || kind === 'creak')) {
      const partner = this.guards.find((other) => other.id !== alertedGuard!.id);
      if (partner && (partner.state === 'patrol' || partner.state === 'chat') && partner.graceTimer <= 0) {
        const flankTarget =
          partner.id === 'guard_hall' ? { x: 0.0, z: 2.5 } : { x: 0.6, z: -1.4 };
        partner.state = 'investigate';
        partner.investigateTarget = flankTarget;
        partner.investigateTimer = 3.2;
        partner.awareness = Math.max(partner.awareness, 0.35);
        const shoutLine =
          partner.id === 'guard_hall'
            ? '「회랑 쪽 문 좀 막고 있게!」'
            : '「서고 쪽도 살펴보게!」';
        this.setCallout(shoutLine, 2.6);
        events.push({ type: 'guardShout', guardId: alertedGuard.id, line: shoutLine });
      }
    }
  }

  private isInExtinguishedDarkZone(x: number, z: number): boolean {
    for (const l of this.lanterns) {
      if (!l.lit && Math.hypot(x - l.x, z - l.z) <= l.radius) {
        return true;
      }
    }
    return false;
  }

  step(dt: number, input: StealthInput): StealthEvent[] {
    const events: StealthEvent[] = [];
    const safeDt = clamp(dt, 0, 0.08);

    // Smooth door slide animation
    for (const d of this.doors) {
      const target = d.open ? 1 : 0;
      d.slideT += (target - d.slideT) * (1 - Math.exp(-safeDt * 10));
    }

    // Flying stones
    for (let i = this.flyingPebbles.length - 1; i >= 0; i--) {
      const p = this.flyingPebbles[i]!;
      p.age += safeDt;
      if (p.trajectory.bounced && !p.bouncePlayed && p.age >= p.duration * 0.48) {
        p.bouncePlayed = true;
        const bp = p.trajectory.bouncePoint!;
        events.push({ type: 'pebbleBounce', x: bp.x, z: bp.z });
      }
      if (p.age >= p.duration) {
        const land = p.trajectory.landing;
        this.flyingPebbles.splice(i, 1);
        events.push({ type: 'pebble', x: land.x, z: land.z, bounced: p.trajectory.bounced });
        this.registerDisturbance(events);
        this.emitSound(land.x, land.z, 7.0, 'pebble', events);
      }
    }

    if (this.pebbleCooldown > 0) this.pebbleCooldown = Math.max(0, this.pebbleCooldown - safeDt);
    if (this.creakCooldown > 0) this.creakCooldown = Math.max(0, this.creakCooldown - safeDt);
    if (this.calloutTimer > 0) {
      this.calloutTimer = Math.max(0, this.calloutTimer - safeDt);
      if (this.calloutTimer === 0) this.calloutText = null;
    }

    if (this.phase === 'reading' || this.phase === 'caught' || this.phase === 'complete') {
      this.moving = false;
      this.pickingChest = false;
      return events;
    }

    // 1) 사극 대면 컷신
    if (this.phase === 'confront' && this.confront) {
      this.moving = false;
      this.pickingChest = false;
      this.confront.timer = Math.max(0, this.confront.timer - safeDt);
      if (this.confront.timer <= 0) {
        events.push(...this.resolveConfront('flee'));
      }
      return events;
    }

    // 2) 목궤 안 은신 중 (움직임 불가; 나졸이 들어가는 걸 봤으면 뚜껑 열림!)
    if (this.hiddenInChestId) {
      this.moving = false;
      this.pickingChest = false;
      this.crouching = true;
      const chest = this.hideChests.find((c) => c.id === this.hiddenInChestId)!;
      if (this.seenEnteringChest) {
        for (const g of this.guards) {
          if (Math.hypot(g.x - chest.entryX, g.z - chest.entryZ) <= 1.25) {
            this.hiddenInChestId = null;
            this.seenEnteringChest = false;
            this.playerX = chest.entryX;
            this.playerZ = chest.entryZ;
            this.phase = 'caught';
            this.caughtLine = '「목궤 안에 숨으신 줄 다 보았습니다! 나오십시오!」';
            events.push({ type: 'guardCaught', guardId: g.id, line: this.caughtLine });
            return events;
          }
        }
      }
    } else {
      // 3) 인월드 3D 자물쇠 해제 (E 길게 누름)
      const near = this.findNearbyPrompt();
      const canPickChest =
        !this.gotEulsaRecord &&
        near?.kind === 'doc' &&
        near.id === 'eulsa_chest' &&
        Boolean(input.holdInteract);

      if (canPickChest) {
        this.pickingChest = true;
        this.crouching = true;
        this.moving = false;
        this.playerYaw = lerpAngle(this.playerYaw, Math.PI, 1 - Math.exp(-safeDt * 12));

        this.chestLockProgress = clamp(this.chestLockProgress + safeDt / LOCK_DURATION_SEC, 0, 1);
        const reachedPin = Math.floor(this.chestLockProgress * 3);
        if (reachedPin > this.chestLockedPins && reachedPin < 3) {
          this.chestLockedPins = reachedPin;
          events.push({ type: 'lockTick', pin: reachedPin });
          this.emitSound(this.playerX, this.playerZ, 2.1, 'lock', events);
        }

        if (this.chestLockProgress >= 1) {
          this.pickingChest = false;
          this.gotEulsaRecord = true;
          this.checkedDocs.add('eulsa_chest');
          this.checkpoint = { x: -3.4, z: -6.0 };
          this.phase = 'reading';
          const doc = this.docs.find((d) => d.id === 'eulsa_chest')!;
          events.push({ type: 'lockOpen' });
          events.push({
            type: 'documentFound',
            id: 'eulsa_chest',
            title: doc.title,
            body: doc.body,
            note: doc.note,
            isDecoy: false,
          });
          return events;
        }
      } else {
        this.pickingChest = false;
        const floorPin = this.chestLockedPins / 3;
        if (this.chestLockProgress > floorPin) {
          this.chestLockProgress = Math.max(floorPin, this.chestLockProgress - safeDt * 0.25);
        }

        // 4) 일반 이동
        this.crouching = input.crouch;
        const len = Math.hypot(input.moveX, input.moveZ);
        this.moving = len > 0.05;

        if (this.moving) {
          const nx = input.moveX / len;
          const nz = input.moveZ / len;
          const speed = this.crouching ? 1.65 : this.phase === 'evasion' ? 3.25 : 2.95;
          const colliders = this.getActiveMoveColliders();
          const next = resolveCircleObstacles(
            this.playerX + nx * speed * safeDt,
            this.playerZ + nz * speed * safeDt,
            PLAYER_RADIUS,
            colliders,
          );
          this.playerX = next.x;
          this.playerZ = next.z;

          const targetYaw = Math.atan2(nx, nz);
          this.playerYaw = lerpAngle(this.playerYaw, targetYaw, 1 - Math.exp(-safeDt * 14));
          this.walkPhase += safeDt * (this.crouching ? 6.5 : 10.5);

          if (!this.crouching && this.creakCooldown <= 0) {
            for (const cb of this.creakBoards) {
              if (
                Math.abs(this.playerX - cb.x) <= cb.halfW &&
                Math.abs(this.playerZ - cb.z) <= cb.halfD
              ) {
                this.creakCooldown = 2.6;
                events.push({ type: 'creakBoard', x: cb.x, z: cb.z });
                this.registerDisturbance(events);
                this.emitSound(cb.x, cb.z, 5.8, 'creak', events);
                break;
              }
            }
          }

          const stepDist = this.crouching ? 0.95 : 0.72;
          this.stepAccum += speed * safeDt;
          if (this.stepAccum >= stepDist) {
            this.stepAccum -= stepDist;
            const loud = !this.crouching;
            events.push({ type: 'footstep', loud });
            if (loud) {
              this.emitSound(this.playerX, this.playerZ, 3.0, 'step', events);
            }
          }
        }
      }
    }

    // 5) 주기적 나졸 교대 잡담 스케줄 (평온 순찰 시 중앙 대문 앞에서 3.4초 만남!)
    if (!this.cautionMode && this.phase === 'playing') {
      if (this.chatActiveTimer > 0) {
        this.chatActiveTimer -= safeDt;
        if (this.chatActiveTimer <= 0) {
          for (const g of this.guards) {
            if (g.state === 'chat') g.state = 'patrol';
          }
          this.chatScheduleTimer = 24.0;
        }
      } else {
        this.chatScheduleTimer -= safeDt;
        if (
          this.chatScheduleTimer <= 0 &&
          this.guards.every((g) => g.state === 'patrol' && g.awareness < 0.1)
        ) {
          this.chatActiveTimer = 5.5;
          for (const g of this.guards) g.state = 'chat';
        }
      }
    }

    const inDarkZone = this.isInExtinguishedDarkZone(this.playerX, this.playerZ);
    const inShadow =
      this.hiddenInChestId !== null ||
      (this.crouching && (isNearShadowCover(this.playerX, this.playerZ, this.obstacles) || inDarkZone));

    // 6) 순찰 나졸 업데이트
    let anyGuardSeesPlayer = false;
    for (const g of this.guards) {
      if (this.updateGuard(g, safeDt, inShadow, inDarkZone, events)) break;
      if (g.awareness >= 0.7) anyGuardSeesPlayer = true;
    }

    if (this.phase === 'evasion') {
      if (anyGuardSeesPlayer) {
        this.evasionTimer = Math.min(10.0, this.evasionTimer + safeDt * 2.2);
      } else {
        this.evasionTimer = Math.max(0, this.evasionTimer - safeDt);
        if (this.evasionTimer <= 0) {
          this.phase = 'playing';
          this.lastKnownPos = null;
          for (const g of this.guards) {
            g.state = 'patrol';
            g.awareness = 0.2;
            g.investigateTarget = null;
          }
          this.setCallout('「놓쳤군… 계속 순찰하게!」', 2.4);
          events.push({ type: 'evasionClear' });
        }
      }
    }

    return events;
  }

  private triggerSpotted(guardId: string, events: StealthEvent[]): void {
    const guard = this.guards.find((g) => g.id === guardId);
    this.pickingChest = false;

    if (this.phase === 'evasion') {
      if (guard) guard.state = 'alerted';
      this.phase = 'caught';
      this.caughtLine =
        guardId === 'guard_hall'
          ? '「결국 붙잡았습니다! 이 야밤에 공문도 없이 어쩐 일이십니까?」'
          : '「꼼짝 마십시오! 을사년 서고는 허락 없이 열 수 없습니다!」';
      events.push({ type: 'guardCaught', guardId, line: this.caughtLine });
      return;
    }

    if (this.bluffsRemaining > 0) {
      this.phase = 'confront';
      this.confront = {
        guardId,
        guardName: guard?.name ?? '당직 나졸',
        timer: 5.0,
        maxTimer: 5.0,
        cautionActive: this.cautionMode,
        authorityAvailable: !this.authorityBluffUsed,
        line:
          guardId === 'guard_hall'
            ? '「윤 도사 나리? 이 밤에 어쩐 일이십니까!」'
            : '「도사 나리? 을사년 서고 앞에 어찌 계십니까!」',
      };
      events.push({ type: 'confrontStart', guardId });
      return;
    }

    this.startEvasion(events, guardId, '「또 도사 나리십니까? 이번엔 그냥 못 넘어갑니다!」');
  }

  private updateGuard(
    g: GuardState,
    dt: number,
    playerInShadow: boolean,
    playerInDarkZone: boolean,
    events: StealthEvent[],
  ): boolean {
    if (g.graceTimer > 0) {
      g.graceTimer = Math.max(0, g.graceTimer - dt);
    }

    const dx = this.playerX - g.x;
    const dz = this.playerZ - g.z;
    const dist = Math.hypot(dx, dz);

    const cautionScale = this.cautionMode ? 1.14 : 1.0;
    const speedScale = this.cautionMode ? 1.22 : 1.0;

    // 1) 플레이어 시야 판정 (목궤 안 숨어 있을 땐 불가시!)
    let seesPlayer = false;
    let isCoreHit = false;

    if (g.graceTimer <= 0 && this.hiddenInChestId === null) {
      const relightPenalty = g.state === 'relight' ? 0.45 : 1.0;
      const darkFactor = playerInDarkZone ? 0.52 : playerInShadow ? 0.46 : this.crouching ? 0.8 : 1.0;
      const coreRange = g.visionRange * darkFactor * cautionScale * relightPenalty;
      const periRange =
        this.crouching && !this.moving
          ? 0
          : g.peripheralRange * (this.crouching ? 0.72 : 1.0) * cautionScale * relightPenalty;

      const angleToPlayer = Math.atan2(dx, dz);
      const angleDiff = Math.abs(normalizeAngle(angleToPlayer - g.yaw));

      const inCore = dist <= coreRange && (angleDiff <= g.visionHalfAngle || dist < 0.9);
      const inPeri =
        !inCore &&
        periRange > 0 &&
        dist <= periRange &&
        angleDiff <= g.peripheralHalfAngle &&
        (this.moving || !this.crouching);

      if ((inCore || inPeri) && hasLineOfSight(g.x, g.z, this.playerX, this.playerZ, this.obstacles, this.doors)) {
        seesPlayer = true;
        isCoreHit = inCore;
      }
    }

    if (seesPlayer) {
      g.relightLanternId = null;
      if (this.phase === 'evasion') {
        this.lastKnownPos = { x: this.playerX, z: this.playerZ };
        g.investigateTarget = { x: this.playerX, z: this.playerZ };
        g.investigateTimer = 10.0;
        g.awareness = 0.9;
        g.yaw = lerpAngle(g.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 9));
        if (dist <= 1.15) {
          this.triggerSpotted(g.id, events);
          return true;
        }
      } else {
        const closeness = clamp(1 - dist / Math.max(1, g.visionRange * cautionScale), 0.3, 1.0);
        const baseRate = isCoreHit ? 0.85 + closeness * 1.35 : 0.48 + closeness * 0.65;
        const fillRate = baseRate * (this.cautionMode ? 1.3 : 1.0);
        const prev = g.awareness;
        g.awareness = clamp(g.awareness + fillRate * dt, 0, 1);
        g.investigateTarget = { x: this.playerX, z: this.playerZ };
        g.investigateTimer = 3.2;
        g.yaw = lerpAngle(g.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 9));

        if (prev < 0.28 && g.awareness >= 0.28) {
          events.push({ type: 'guardSuspicious', guardId: g.id });
        }
        if (g.awareness >= 1) {
          this.triggerSpotted(g.id, events);
          return true;
        }
        if (g.state !== 'hunt') {
          g.state = g.awareness >= 0.35 ? 'investigate' : 'suspicious';
        }
      }
    } else {
      g.awareness = Math.max(0, g.awareness - dt * (this.cautionMode ? 0.18 : 0.25));
    }

    // 2) 꺼진 호롱불 / 열린 미닫이문 발견 (순찰 중 똑똑한 환경 변화 감지!)
    if (g.state === 'patrol' && g.awareness < 0.2) {
      // 꺼진 호롱불 감지 → 다가가서 3.5초간 다시 점화!
      for (const lan of this.lanterns) {
        if (!lan.lit) {
          const ld = Math.hypot(lan.x - g.x, lan.z - g.z);
          if (ld <= 4.4 && hasLineOfSight(g.x, g.z, lan.x, lan.z, this.obstacles, this.doors)) {
            g.state = 'relight';
            g.relightLanternId = lan.id;
            g.relightTimer = 3.5;
            this.setCallout('「어, 호롱불이 꺼졌네…? 불을 다시 붙여야지.」', 2.6);
            events.push({ type: 'guardSuspicious', guardId: g.id });
            break;
          }
        }
      }

      // 원래 닫힌 미닫이문이 열려 있으면 의심하며 수색 + 닫기!
      if (g.state === 'patrol') {
        for (const door of this.doors) {
          if (door.open && !door.investigatedByGuard) {
            const dd = Math.hypot(door.cx - g.x, door.cz - g.z);
            if (dd <= 4.6 && hasLineOfSight(g.x, g.z, door.cx, door.cz, this.obstacles, this.doors)) {
              door.investigatedByGuard = true;
              g.state = 'investigate';
              g.investigateTarget = { x: door.cx, z: door.cz };
              g.investigateTimer = 2.6;
              g.doorToCloseId = door.id;
              g.awareness = Math.max(g.awareness, 0.32);
              this.setCallout('「분명 닫아 뒀는데… 문이 왜 열려 있지?」', 2.6);
              events.push({ type: 'guardSuspicious', guardId: g.id });
              break;
            }
          }
        }
      }
    }

    const guardColliders = [...this.obstacles, ...this.hideChests];

    // 3) 호롱불 다시 점화 행동
    if (g.state === 'relight' && g.relightLanternId) {
      const lan = this.lanterns.find((l) => l.id === g.relightLanternId);
      if (!lan || lan.lit) {
        g.relightLanternId = null;
        g.state = 'patrol';
      } else {
        const lx = lan.x - g.x;
        const lz = lan.z - g.z;
        const ldist = Math.hypot(lx, lz);
        if (ldist > 0.85) {
          const step = Math.min(ldist, g.walkSpeed * dt);
          const moved = resolveCircleObstacles(
            g.x + (lx / ldist) * step,
            g.z + (lz / ldist) * step,
            GUARD_RADIUS,
            guardColliders,
          );
          g.x = moved.x;
          g.z = moved.z;
          g.yaw = lerpAngle(g.yaw, Math.atan2(lx, lz), 1 - Math.exp(-dt * 6));
          g.walkPhase += dt * 6;
        } else {
          // 부싯돌로 3.5초간 쪼그려 점화 (등 뒤가 무방비!)
          g.yaw = lerpAngle(g.yaw, Math.atan2(lx, lz), 1 - Math.exp(-dt * 8));
          g.relightTimer -= dt;
          if (g.relightTimer <= 0) {
            lan.lit = true;
            g.relightLanternId = null;
            g.state = 'patrol';
            events.push({ type: 'lanternRelit', id: lan.id });
          }
        }
      }
      return false;
    }

    // 4) 교대 잡담 행동 (중앙 대문 앞 대면)
    if (g.state === 'chat') {
      const meet = g.id === 'guard_hall' ? { x: -0.5, z: 2.35, yaw: Math.PI } : { x: 0.5, z: 0.15, yaw: 0 };
      const mx = meet.x - g.x;
      const mz = meet.z - g.z;
      const mdist = Math.hypot(mx, mz);
      if (mdist > 0.25) {
        const step = Math.min(mdist, g.walkSpeed * dt);
        const moved = resolveCircleObstacles(
          g.x + (mx / mdist) * step,
          g.z + (mz / mdist) * step,
          GUARD_RADIUS,
          guardColliders,
        );
        g.x = moved.x;
        g.z = moved.z;
        g.yaw = lerpAngle(g.yaw, Math.atan2(mx, mz), 1 - Math.exp(-dt * 6));
        g.walkPhase += dt * 5.8;
      } else {
        g.yaw = lerpAngle(g.yaw, meet.yaw, 1 - Math.exp(-dt * 6));
        if (this.calloutTimer <= 0 && g.id === 'guard_hall') {
          this.setCallout('「별일 없나?」「쥐새끼 한 마리 없네, 얼른 교대나 왔으면…」', 2.8);
        }
      }
      return false;
    }

    // 5) 추격 / 조사 행동
    if ((g.state === 'hunt' || g.state === 'investigate') && g.investigateTarget) {
      const tx = g.investigateTarget.x;
      const tz = g.investigateTarget.z;
      const ix = tx - g.x;
      const iz = tz - g.z;
      const idist = Math.hypot(ix, iz);
      const spd =
        g.state === 'hunt' ? g.huntSpeed : g.investigateSpeed * (this.cautionMode ? 1.15 : 1.0);

      if (idist > 0.6) {
        const vx = (ix / idist) * spd * dt;
        const vz = (iz / idist) * spd * dt;
        const moved = resolveCircleObstacles(g.x + vx, g.z + vz, GUARD_RADIUS, guardColliders);
        const actualStep = Math.hypot(moved.x - g.x, moved.z - g.z);
        g.x = moved.x;
        g.z = moved.z;
        g.yaw = lerpAngle(g.yaw, Math.atan2(ix, iz), 1 - Math.exp(-dt * 7.5));
        g.walkPhase += dt * (g.state === 'hunt' ? 10.5 : 8.0);
        if (actualStep < 0.004) g.investigateTimer -= dt * 2.4;
      } else {
        g.investigateTimer -= dt;
        g.yaw = normalizeAngle(g.yaw + Math.sin(g.investigateTimer * 3.1) * dt * 1.7);
      }

      if (g.investigateTimer <= 0 && !seesPlayer && this.phase !== 'evasion') {
        if (g.doorToCloseId) {
          const d = this.doors.find((item) => item.id === g.doorToCloseId);
          if (d && d.open) {
            d.open = false;
            d.investigatedByGuard = false;
            events.push({ type: 'doorToggle', id: d.id, open: false });
          }
          g.doorToCloseId = null;
        }
        g.investigateTarget = null;
        g.state = 'patrol';
      }
      return false;
    }

    if (!seesPlayer && g.awareness < 0.15 && this.phase !== 'evasion') {
      g.state = 'patrol';
    }

    // 6) 기본 / 경계 순찰
    const route = this.cautionMode ? g.cautionPatrol : g.patrol;
    const wp = route[g.patrolIdx % route.length]!;
    const px = wp.x - g.x;
    const pz = wp.z - g.z;
    const pdist = Math.hypot(px, pz);

    if (pdist <= 0.22) {
      if (g.waitTimer <= 0) {
        g.waitTimer = wp.waitSec;
      } else {
        g.waitTimer -= dt;
        if (wp.lookYaw !== undefined) {
          g.yaw = lerpAngle(g.yaw, wp.lookYaw, 1 - Math.exp(-dt * 4.5));
        }
        if (g.waitTimer <= 0) {
          g.patrolIdx = (g.patrolIdx + 1) % route.length;
        }
      }
    } else {
      const step = Math.min(pdist, g.walkSpeed * speedScale * dt);
      const next = resolveCircleObstacles(
        g.x + (px / pdist) * step,
        g.z + (pz / pdist) * step,
        GUARD_RADIUS,
        guardColliders,
      );
      g.x = next.x;
      g.z = next.z;
      g.yaw = lerpAngle(g.yaw, Math.atan2(px, pz), 1 - Math.exp(-dt * 6.5));
      g.walkPhase += dt * (6.2 * speedScale);
    }

    return false;
  }

  private findNearbyPrompt(): NearbyPrompt | null {
    if (this.hiddenInChestId) {
      const c = this.hideChests.find((h) => h.id === this.hiddenInChestId)!;
      return {
        kind: 'hideChest',
        id: c.id,
        label: '목궤',
        actionText: '나오기',
        x: c.entryX,
        z: c.entryZ,
      };
    }

    let best: NearbyPrompt | null = null;
    let bestDist = Infinity;

    // 1) 탈출문 (을사년 기록 확보 후)
    if (this.gotEulsaRecord) {
      const d = Math.hypot(this.playerX - EXIT_DOOR_POS.x, this.playerZ - EXIT_DOOR_POS.z);
      if (d <= 1.75 && d < bestDist) {
        bestDist = d;
        best = {
          kind: 'exit',
          id: 'exit_door',
          label: '남쪽 문',
          actionText: '탈출',
          x: EXIT_DOOR_POS.x,
          z: EXIT_DOOR_POS.z,
        };
      }
    }

    // 2) 6종 문서함·장부 (정답/꽝 구분 없이 가까이 가야만 뜸!)
    for (const doc of this.docs) {
      if (this.checkedDocs.has(doc.id)) continue;
      const d = Math.hypot(this.playerX - doc.x, this.playerZ - doc.z);
      if (d <= doc.radius && d < bestDist) {
        bestDist = d;
        best = {
          kind: 'doc',
          id: doc.id,
          label: doc.label,
          actionText: doc.locked ? '열기 (꾹)' : '살펴보기',
          x: doc.x,
          z: doc.z,
          isLockedChest: Boolean(doc.locked),
        };
      }
    }

    // 3) 창호지 미닫이문
    for (const door of this.doors) {
      const d = Math.hypot(this.playerX - door.cx, this.playerZ - door.cz);
      if (d <= 1.6 && d < bestDist) {
        bestDist = d;
        best = {
          kind: 'door',
          id: door.id,
          label: door.label,
          actionText: door.open ? '닫기' : '열기',
          x: door.cx,
          z: door.cz,
        };
      }
    }

    // 4) 벽걸이 호롱불 끄기
    for (const lan of this.lanterns) {
      if (!lan.lit) continue;
      const d = Math.hypot(this.playerX - lan.x, this.playerZ - lan.z);
      if (d <= 1.65 && d < bestDist) {
        bestDist = d;
        best = {
          kind: 'lantern',
          id: lan.id,
          label: '호롱불',
          actionText: '끄기',
          x: lan.x,
          z: lan.z,
        };
      }
    }

    // 5) 빈 대형 목궤 숨기
    for (const hc of this.hideChests) {
      const d = Math.hypot(this.playerX - hc.entryX, this.playerZ - hc.entryZ);
      if (d <= 1.45 && d < bestDist) {
        bestDist = d;
        best = {
          kind: 'hideChest',
          id: hc.id,
          label: hc.label,
          actionText: '숨기',
          x: hc.entryX,
          z: hc.entryZ,
        };
      }
    }

    return best;
  }

  getSnapshot(): StealthSnapshot {
    const inDarkZone = this.isInExtinguishedDarkZone(this.playerX, this.playerZ);
    const inShadow =
      this.hiddenInChestId !== null ||
      (this.crouching && (isNearShadowCover(this.playerX, this.playerZ, this.obstacles) || inDarkZone));

    let maxAwareness = 0;
    let nearestGuardDist = Infinity;
    for (const g of this.guards) {
      if (g.awareness > maxAwareness) maxAwareness = g.awareness;
      const d = Math.hypot(this.playerX - g.x, this.playerZ - g.z);
      if (d < nearestGuardDist) nearestGuardDist = d;
    }

    let objectiveText = '을사년 기록 찾기';
    if (this.phase === 'evasion') {
      objectiveText = '몸을 숨겨라';
    } else if (this.gotEulsaRecord) {
      objectiveText = '남쪽 문 탈출';
    }

    return {
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      crouching: this.crouching,
      inShadow,
      inDarkZone,
      hiddenInChestId: this.hiddenInChestId,
      moving: this.moving,
      walkPhase: this.walkPhase,
      pebbleCooldown: this.pebbleCooldown,
      maxAwareness,
      nearestGuardDist,
      cautionMode: this.cautionMode,
      bluffsRemaining: this.bluffsRemaining,
      evasionTimer: this.evasionTimer,
      lastKnownPos: this.lastKnownPos,
      chestLockProgress: this.chestLockProgress,
      pickingChest: this.pickingChest,
      phase: this.phase,
      confront: this.confront ? { ...this.confront } : null,
      caughtLine: this.caughtLine,
      calloutText: this.calloutText,
      gotEulsaRecord: this.gotEulsaRecord,
      gotOptionalLedger: this.gotOptionalLedger,
      checkedDocs: Array.from(this.checkedDocs),
      nearbyPrompt: this.findNearbyPrompt(),
      objectiveText,
      guards: this.guards,
      doors: this.doors,
      lanterns: this.lanterns,
      hideChests: this.hideChests,
      flyingPebbles: this.flyingPebbles,
      creakBoards: this.creakBoards,
    };
  }
}
