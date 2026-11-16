/**
 * npm run convert — scenario markdown → Ink → story JSON.
 * parse all five chapters → resolve conditions → emit story/generated/ch1–5.ink, story/globals.ink, story/main.ink
 * → compile with inkjs → src/story/story.json. Exits non-zero on any parse/condition/staging/compile error.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildStory, compileInk, DEFAULT_SCRIPT_DIR } from './build.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const storyDir = join(root, 'tools/legacy/story');
const scriptDir = process.env.BYEOKSEO_SCRIPT_DIR ?? DEFAULT_SCRIPT_DIR;
const out = join(root, 'src/story/story.json');

try {
  const { files, generated } = buildStory({ scriptDir, storyDir });
  for (const rel of generated) {
    const path = join(storyDir, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, files.get(rel)!);
  }
  const { json, warnings } = compileInk(files);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, json);
  console.log(`convert: wrote ${generated.map((g) => `story/${g}`).join(', ')}, src/story/story.json`);
  if (warnings.length) {
    console.warn(`convert: ${warnings.length} ink warning(s):`);
    for (const w of warnings) console.warn(`  ${w}`);
  }
} catch (e) {
  console.error(`convert failed: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
  process.exit(1);
}
