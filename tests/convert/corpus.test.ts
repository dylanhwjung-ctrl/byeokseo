import { describe, it, expect } from 'vitest';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseChapter } from '../../tools/convert/parse.ts';
import { escapeText } from '../../tools/convert/emit.ts';
import { buildStory, compileInk, staleOutputs, CHAPTER_FILES, DEFAULT_SCRIPT_DIR } from '../../tools/convert/build.ts';
import { OVERRIDE_SCENES } from '../../tools/convert/overrides.ts';
import type { Block } from '../../tools/convert/types.ts';

const scriptDir = process.env.BYEOKSEO_SCRIPT_DIR ?? DEFAULT_SCRIPT_DIR;
const haveSource = existsSync(scriptDir);
if (!haveSource) console.warn(`corpus tests skipped: scenario folder not found (${scriptDir}); set BYEOKSEO_SCRIPT_DIR`);

function textLines(blocks: Block[], out: string[]): void {
  for (const b of blocks) {
    if (b.kind === 'narration' || b.kind === 'dialogue' || b.kind === 'system' || b.kind === 'clue') out.push(...b.text.split('\n').map((l) => l.trim()));
    else if (b.kind === 'conditional' || b.kind === 'choiceBranch') textLines(b.body, out);
  }
}

const count = <T,>(xs: T[]) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>());

describe.skipIf(!haveSource)('real chapters: corpus', () => {
  const built = haveSource ? buildStory({ scriptDir, storyDir: 'story' }) : undefined;

  it('every source text line of every non-override scene is emitted exactly as often as it occurs', () => {
    CHAPTER_FILES.forEach((f, i) => {
      // expected: freshly parsed tree (before patches / inline-choice merge), override scenes excluded
      const want: string[] = [];
      for (const s of parseChapter(readFileSync(join(scriptDir, f), 'utf8'), f)) {
        if (!OVERRIDE_SCENES.includes(s.id)) textLines(s.blocks, want);
      }
      const ink = built!.files.get(`generated/ch${i + 1}.ink`)!.split('\n').map((l) => l.trim());
      const got = (esc: string) => ink.filter((l) => l === esc || l.startsWith(`${esc} # `)).length;
      const mismatches: string[] = [];
      for (const [line, n] of count(want)) {
        const g = got(escapeText(line));
        if (g !== n) mismatches.push(`${f}: source ${n} × / ink ${g} × : ${line.slice(0, 60)}`);
      }
      expect(mismatches).toEqual([]);
      expect(want.length).toBeGreaterThan(50);
    });
  });

  it('committed outputs are fresh (equal a new in-memory build; run `npm run convert` if this fails)', () => {
    for (const rel of built!.generated) {
      expect(readFileSync(join('story', rel), 'utf8'), `story/${rel} is stale`).toBe(built!.files.get(rel));
    }
    expect(readFileSync('src/story/story.json', 'utf8'), 'src/story/story.json is stale').toBe(compileInk(built!.files).json);
    // The same comparison guards `npm run build:single` (scripts/check-story.ts).
    expect(staleOutputs(built!, 'story', 'src/story/story.json')).toEqual([]);
  });

  it('staleOutputs names every committed output that differs from the build', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'byeokseo-stale-'));
    try {
      cpSync('story', join(tmp, 'story'), { recursive: true });
      cpSync('src/story/story.json', join(tmp, 'story.json'));
      writeFileSync(join(tmp, 'story/generated/ch4.ink'), 'stale');
      writeFileSync(join(tmp, 'story.json'), '{}');
      expect(staleOutputs(built!, join(tmp, 'story'), join(tmp, 'story.json'))).toEqual([
        'story/generated/ch4.ink',
        'src/story/story.json',
      ]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
