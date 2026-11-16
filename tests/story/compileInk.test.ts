// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileInkFile } from '../../scripts/compile-ink';

describe('compileInkFile (story/ch1.ink)', () => {
  it('compiles ch1.ink without errors', () => {
    expect(compileInkFile('story/ch1.ink').errors).toEqual([]);
  });

  it('story.json is fresh', () => {
    const fresh = compileInkFile('story/ch1.ink').json;
    expect(JSON.parse(readFileSync('src/story/story.json', 'utf8'))).toEqual(fresh);
  });

  it('has knots s1_1..s1_8', () => {
    const root = (compileInkFile('story/ch1.ink').json as { root: unknown[] }).root;
    const knots = root[root.length - 1] as Record<string, unknown>;
    for (let i = 1; i <= 8; i++) expect(knots).toHaveProperty(`s1_${i}`);
  });
});
