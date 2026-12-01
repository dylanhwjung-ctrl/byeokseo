import { describe, expect, it } from 'vitest';
import { MID_SLOTS } from '../../src/game/memory/ch1Data';
import { emptyState, placeMid } from '../../src/game/memory/pyramidEngine';
import {
  V2_SAVE_KEY,
  clearV2Save,
  describeSaveLocation,
  readV2Save,
  writeV2Save,
} from '../../src/game/v2/saveV2';

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
  };
}

describe('V2 Save / Load Persistence', () => {
  it('round-trips beatId, flags, and 3D Memory Space PyramidState', () => {
    const store = makeMemoryStorage();
    const optA = MID_SLOTS.whoStruck.rules[0].options![0];
    const mem = placeMid(emptyState(), 'whoStruck', ['C3', 'C4'], optA);

    writeV2Save(
      {
        beatId: '1_enter_memory',
        flags: { ch0Spilled: true, askedWhy: false },
        memoryState: mem,
      },
      store,
    );

    const loaded = readV2Save(store);
    expect(loaded).not.toBeNull();
    expect(loaded?.beatId).toBe('1_enter_memory');
    expect(loaded?.flags).toEqual({ ch0Spilled: true, askedWhy: false });
    expect(loaded?.memoryState?.mid.whoStruck?.answerId).toBe('A');

    clearV2Save(store);
    expect(readV2Save(store)).toBeNull();
  });

  it('rejects corrupt JSON and unknown beatIds safely', () => {
    const store = makeMemoryStorage();
    store.setItem(V2_SAVE_KEY, '{not-valid-json');
    expect(readV2Save(store)).toBeNull();

    store.setItem(
      V2_SAVE_KEY,
      JSON.stringify({ version: 1, beatId: 'nonexistent_beat', flags: {}, memoryState: null }),
    );
    expect(readV2Save(store)).toBeNull();
  });

  it('produces clean Korean chapter labels without internal IDs', () => {
    expect(describeSaveLocation('0_pour')).toBe('제0장 · 적소의 밤');
    expect(describeSaveLocation('1_4_oh')).toBe('제1장 · 부제학의 다탁');
    expect(describeSaveLocation('1_obs_2a')).toBe('제1장 · 사서 관찰');
    expect(describeSaveLocation('1_enter_memory')).toBe('제1장 · 기억의 공간');
    expect(describeSaveLocation('1_8_out')).toBe('제1장 · 솟을대문');
  });
});
