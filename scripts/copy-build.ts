// Copies dist-single/index.html to the synced course folder as byeokseo_YYYYMMDD.html (local date).
// Writes exactly one file; never copies node_modules or dist.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(new URL('..', import.meta.url).pathname, 'dist-single/index.html');
const PROJECT_DIR =
  '/Users/jeonghyeon-ug/SynologyDrive/03_dgu/26-2/06_문학콘텐츠팩션/04_과제발표/벽서 게임 프로젝트';
const DEST_DIR = join(PROJECT_DIR, '04_빌드');

if (!existsSync(SRC)) throw new Error(`missing ${SRC}; run npm run build:single first`);
const d = new Date();
const pad = (n: number) => String(n).padStart(2, '0');
const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
if (!existsSync(PROJECT_DIR)) {
  throw new Error(`sync folder not found (unmounted?): ${PROJECT_DIR}`);
}
mkdirSync(DEST_DIR, { recursive: true }); // creates only 04_빌드 (parent verified above)
const dest = join(DEST_DIR, `byeokseo_${stamp}.html`);
copyFileSync(SRC, dest);
console.log(`copied -> ${dest}`);
