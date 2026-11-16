// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { FONT_LACKS_ALLOWLIST, coveredByFontsCss, missingChars, usedChars } from '../../scripts/fontChars';

describe('font subset coverage', () => {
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
