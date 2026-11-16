// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FONT_LACKS_ALLOWLIST, coveredByFontsCss, missingChars, usedChars } from '../../scripts/fontChars';

describe('font subset coverage', () => {
  it('fonts cover letterContent hanmun and gugyeok (every glyph, or allowlisted)', () => {
    const src = readFileSync(new URL('../../src/game/inspect/letterContent.ts', import.meta.url), 'utf8');
    const covered = coveredByFontsCss();
    const hanja = [...src].map((ch) => ch.codePointAt(0)!).filter((c) => c >= 0x4e00 && c <= 0x9fff);
    expect(hanja.length).toBeGreaterThan(20);
    const lacking = [...new Set([...src].map((ch) => ch.codePointAt(0)!))]
      .filter((c) => c > 0x20 && !'\n\r\t'.includes(String.fromCodePoint(c)))
      .filter((c) => !covered.has(c) && !FONT_LACKS_ALLOWLIST.has(c));
    expect(lacking.map((c) => `${String.fromCodePoint(c)} U+${c.toString(16)}`)).toEqual([]);
  });

  it('covers every character used in story.json, src and index.html (run `npm run fonts` if this fails)', () => {
    expect(missingChars().map((c) => `${String.fromCodePoint(c)} U+${c.toString(16)}`)).toEqual([]);
  });

  it('allowlist only contains characters the story really uses and the subset really lacks', () => {
    const used = usedChars();
    const covered = coveredByFontsCss();
    for (const c of FONT_LACKS_ALLOWLIST) {
      expect(used.has(c)).toBe(true);
      expect(covered.has(c)).toBe(false);
    }
  });
});
