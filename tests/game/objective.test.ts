// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { ObjectiveLine, objectiveFor } from '../../src/game/chapter/objective';
import { CH1_TEXT } from '../../src/game/chapter/ch1Text';
import { LEDGER_BLANKS } from '../../src/game/notebook/ledgerContent';
import { LETTER_MARKS } from '../../src/game/inspect/letterContent';

const base = { momentOpen: false, halted: false, fresh: false };

describe('지금 할 일', () => {
  it('per phase: yard, inspecting (first hint while fresh), walking out; nothing else', () => {
    expect(objectiveFor({ ...base, phase: 'arrive' })).toEqual({ text: CH1_TEXT.objective.sit, hint: null });
    expect(objectiveFor({ ...base, phase: 'inspecting', fresh: true })).toEqual({ text: CH1_TEXT.objective.inspect, hint: CH1_TEXT.firstHint });
    expect(objectiveFor({ ...base, phase: 'inspecting' })!.hint).toBeNull();
    expect(objectiveFor({ ...base, phase: 'leaving' })!.text).toBe(CH1_TEXT.objective.leave);
    for (const phase of ['seated_dialogue', 'after_confirm', 'ended'] as const) expect(objectiveFor({ ...base, phase })).toBeNull();
    expect(objectiveFor({ ...base, phase: 'leaving', momentOpen: true })).toBeNull();
    expect(objectiveFor({ ...base, phase: 'arrive', halted: true })).toBeNull();
  });

  it('the first hint names no trace and no blank', () => {
    for (const m of LETTER_MARKS.filter((d) => d.region !== 'whole')) expect(CH1_TEXT.firstHint).not.toContain(m.place.split(' ')[0]!);
    const hintWords = new Set(CH1_TEXT.firstHint.split(/[\s.]+/));
    for (const b of LEDGER_BLANKS) for (const w of b.sentence.split(' ').filter((x) => x.length >= 2)) expect(hintWords.has(w)).toBe(false);
  });

  it('the DOM line shows and hides', () => {
    const host = document.createElement('div');
    const line = new ObjectiveLine(host);
    const el = host.querySelector<HTMLElement>('.objective')!;
    expect(el.dataset.state).toBe('hidden');
    line.set({ text: '가', hint: '나' });
    expect(el.dataset.state).toBe('shown');
    expect(el.textContent).toBe('가나');
    line.set(null);
    expect(el.dataset.state).toBe('hidden');
    line.dispose();
    expect(host.children).toHaveLength(0);
  });
});
