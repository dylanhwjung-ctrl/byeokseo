import { readFileSync } from 'node:fs';
import { parseChapter } from './parse.ts';
import { resolveCondition, UnknownConditionError } from './conditions.ts';
import { OVERRIDE_SCENES } from './overrides.ts';
import type { Block } from './types.ts';

const dir =
  process.env.BYEOKSEO_SCRIPT_DIR ??
  '/Users/jeonghyeon-ug/SynologyDrive/03_dgu/26-2/06_문학콘텐츠팩션/04_과제발표/벽서 게임 프로젝트/01_시나리오/본문/현대어본';
const files = ['01장_현대어.md', '02장_현대어.md', '03장_현대어.md', '04장_현대어.md', '05장_결말_현대어.md'];

interface Found { scene: string; file: string; line: number; raw: string }

function collect(blocks: Block[], scene: string, file: string, out: Found[]) {
  for (const b of blocks) {
    if (b.kind === 'conditional') {
      out.push({ scene, file, line: b.line, raw: b.condition });
      collect(b.body, scene, file, out);
    } else if (b.kind === 'choiceList') {
      for (const c of b.choices) if (c.condition) out.push({ scene, file, line: c.line, raw: c.condition });
    } else if (b.kind === 'choiceBranch') collect(b.body, scene, file, out);
  }
}

const resolved = new Map<string, string>();
const unresolved: Found[] = [];
const overridden: Found[] = [];
for (const f of files) {
  for (const s of parseChapter(readFileSync(`${dir}/${f}`, 'utf8'), f)) {
    const found: Found[] = [];
    collect(s.blocks, s.id, f, found);
    for (const x of found) {
      if (OVERRIDE_SCENES.includes(x.scene)) { overridden.push(x); continue; }
      try { resolved.set(x.raw, resolveCondition(x.raw, { file: x.file, line: x.line })); }
      catch (e) { if (e instanceof UnknownConditionError) unresolved.push(x); else throw e; }
    }
  }
}

console.log('resolved:');
for (const [raw, ink] of resolved) console.log(`  ${raw}\n    => ${ink}`);
console.log('\noverride scenes (not resolved):');
for (const x of overridden) console.log(`  [${x.scene}] ${x.file}:${x.line}  ${x.raw}`);
console.log('\nunresolved:');
for (const x of unresolved) console.log(`  [${x.scene}] ${x.file}:${x.line}  ${x.raw}`);
console.log(`\n${resolved.size} distinct resolved, ${overridden.length} in override scenes, ${unresolved.length} unresolved`);
process.exit(unresolved.length ? 1 : 0);
