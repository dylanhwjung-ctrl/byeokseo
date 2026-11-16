// Shared by scripts/subset-fonts.ts, tests/build/fonts.test.ts and scripts/check-fonts.ts.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

export const ROOT = new URL('..', import.meta.url).pathname;

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (['.ts', '.css', '.json', '.html'].includes(extname(p))) out.push(p);
  }
  return out;
}

export function usedChars(): Set<number> {
  const set = new Set<number>();
  const add = (s: string) => { for (const ch of s) set.add(ch.codePointAt(0)!); };
  for (let c = 0x20; c < 0x7f; c++) set.add(c);
  add('·…—–‘’“”「」『』《》〈〉※▶◀●○■□◆◇★☆→←↑↓×÷±°℃');
  for (const f of walk(join(ROOT, 'src'))) add(readFileSync(f, 'utf8'));
  add(readFileSync(join(ROOT, 'index.html'), 'utf8'));
  set.delete(0x0a); set.delete(0x0d); set.delete(0x09);
  return set;
}


/** Code points covered by the unicode-range lists in the generated fonts.css. */
export function coveredByFontsCss(): Set<number> {
  const css = readFileSync(join(ROOT, 'src/assets/fonts/fonts.css'), 'utf8');
  const set = new Set<number>();
  for (const m of css.matchAll(/unicode-range:([^;]+);/g)) {
    for (const t of m[1]!.split(',')) {
      const [a, b] = t.trim().replace(/^U\+/i, '').split('-');
      const lo = parseInt(a!, 16);
      const hi = b ? parseInt(b, 16) : lo;
      for (let c = lo; c <= hi; c++) set.add(c);
    }
  }
  return set;
}

/**
 * Glyphs the story uses that Noto Serif KR / Sans KR do not contain (verified: no @fontsource
 * unicode-range shard, in any used weight, covers them). They fall back to a system font.
 * - 雞 U+96DE: in the letter's 한문 (K03 牝雞司晨, src/game/inspect/letterContent.ts, verbatim from
 *   the 현대어본 table). The KR shards carry only the variant 鷄 U+9DC4. The ink canvas draws 雞 in
 *   the system's CJK serif. (Plan 1's 芑 U+8291 was in the converted 벽서 hanja text; re-add if it returns.)
 */
export const FONT_LACKS_ALLOWLIST = new Set<number>([0x96de]);

export function missingChars(): number[] {
  const covered = coveredByFontsCss();
  return [...usedChars()].filter((c) => !covered.has(c) && !FONT_LACKS_ALLOWLIST.has(c));
}
