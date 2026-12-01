/**
 * 본편 V2 자동 저장 / 불러오기 (localStorage)
 *
 * - 현재 대본 비트(beatId), 분기 플래그(ch0Spilled, askedWhy),
 *   3D 기억의 공간 추리 진행 상태(PyramidState)까지 통째로 보관.
 * - 손상된 JSON이나 구버전 데이터는 안전하게 무시(null 반환).
 */
import type { PyramidState } from '../memory/pyramidEngine';
import { BEAT_MAP } from './storyData';

export const V2_SAVE_KEY = 'byeokseo.v2.save.v1';

export interface V2Flags {
  ch0Spilled: boolean;
  askedWhy: boolean;
}

export interface V2SaveData {
  readonly version: 1;
  readonly beatId: string;
  readonly flags: V2Flags;
  readonly memoryState: PyramidState | null;
  readonly savedAt: number;
}

export function describeSaveLocation(beatId: string): string {
  if (beatId === '2_stealth_archive') return '제2장 서막 · 야간 문서방';
  if (beatId.startsWith('2_b')) return '제2장 서막 · 문서방 앞';
  if (beatId === '1_enter_memory') return '제1장 · 기억의 공간';
  if (beatId.startsWith('1_obs_')) return '제1장 · 사서 관찰';
  if (beatId === '1_return' || beatId === '1_8_out' || beatId === '1_end') return '제1장 · 솟을대문';
  if (beatId.startsWith('1_')) return '제1장 · 부제학의 다탁';
  return '제0장 · 적소의 밤';
}

export function writeV2Save(
  data: Omit<V2SaveData, 'version' | 'savedAt'>,
  storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null,
): void {
  if (!storage) return;
  const payload: V2SaveData = {
    version: 1,
    beatId: data.beatId,
    flags: {
      ch0Spilled: Boolean(data.flags.ch0Spilled),
      askedWhy: Boolean(data.flags.askedWhy),
    },
    memoryState: data.memoryState,
    savedAt: Date.now(),
  };
  try {
    storage.setItem(V2_SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function readV2Save(
  storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null,
): V2SaveData | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(V2_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<V2SaveData>;
    if (parsed.version !== 1 || typeof parsed.beatId !== 'string') return null;
    if (!BEAT_MAP.has(parsed.beatId)) return null;
    const flags: V2Flags = {
      ch0Spilled: Boolean(parsed.flags?.ch0Spilled),
      askedWhy: Boolean(parsed.flags?.askedWhy),
    };
    const memoryState =
      parsed.memoryState && typeof parsed.memoryState === 'object' && 'mid' in parsed.memoryState
        ? (parsed.memoryState as PyramidState)
        : null;
    return {
      version: 1,
      beatId: parsed.beatId,
      flags,
      memoryState,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
    };
  } catch {
    return null;
  }
}

export function clearV2Save(
  storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null,
): void {
  if (!storage) return;
  try {
    storage.removeItem(V2_SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}
