// @vitest-environment node
// "single-file build" suite: builds the single file once (vite build --mode single, a few seconds) into a
// temp dir and checks it is fully self-contained and a production build. Filter with: npx vitest run tests/build
// It never touches dist-single/ (that is what `npm run build:copy` ships).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEV_ONLY } from '../../src/dev/sentinel';
import { storyFingerprint } from '../../src/story/storyId';

const ROOT = new URL('../../', import.meta.url).pathname;
const OUT_DIR = mkdtempSync(join(tmpdir(), 'byeokseo-single-'));
const OUT = join(OUT_DIR, 'index.html');
let html = '';

describe('single-file build', () => {
  beforeAll(() => {
    // vitest sets NODE_ENV=test, which would make vite build in dev mode (import.meta.env.DEV === true).
    execFileSync('npx', ['vite', 'build', '--mode', 'single', '--outDir', OUT_DIR, '--emptyOutDir'], {
      cwd: ROOT,
      stdio: 'pipe',
      env: { ...process.env, NODE_ENV: 'production' },
    });
    html = readFileSync(OUT, 'utf8');
  }, 120_000);

  afterAll(() => rmSync(OUT_DIR, { recursive: true, force: true }));

  it('has no external or root-absolute references', () => {
    expect(html).not.toMatch(/\ssrc=["']\//);
    expect(html).not.toMatch(/\shref=["']\//);
    expect(html).not.toMatch(/\ssrc=["']https?:/);
    expect(html).not.toMatch(/\shref=["']https?:/);
    expect(html).not.toMatch(/url\(\s*["']?\//);
    expect(html).not.toMatch(/import\(\s*["'`]\//);
    expect(html).not.toMatch(/import\(\s*["'`]\.\//); // lazy chunks must be inlined, not fetched
    // http(s) URLs: only inert XML namespace identifiers (SVG/XHTML) are allowed.
    const urls = [...html.matchAll(/https?:\/\/[^"'\s)`<>\\]+/g)].map((m) => m[0]);
    const unexpected = urls.filter((u) => !/^https?:\/\/www\.w3\.org\/(2000\/svg|1999\/xhtml|1999\/xlink)$/.test(u));
    expect(unexpected).toEqual([]);
    expect(html.match(/<script[^>]*\ssrc=/g)).toBeNull();
    expect(html.match(/<link[^>]*rel=["']stylesheet/g)).toBeNull();
  });

  it('inlines fonts as data URIs', () => {
    expect(html).toContain('data:font/woff2');
  });

  it('is under 15MB', () => {
    const size = statSync(OUT).size;
    expect(size, `single html is ${size} bytes`).toBeLessThan(15 * 1024 * 1024);
  });

  it('is a production build: no DEV-only code (sentinel, autoplay, nowebgl)', () => {
    for (const lit of [DEV_ONLY, 'autoplay', 'nowebgl']) expect(html.includes(lit), lit).toBe(false);
    // identifiers are mangled by the minifier, so these only guard unminified leftovers
    for (const name of ['corridorScene', 'runCorridorLab', 'runLightsLab', 'labScene', 'labOneBit', 'labWalk', 'labFigures', 'labSarangchae'])
      expect(html.includes(name), name).toBe(false);
  });

  it('the check is not vacuous: a development build of the same sources does carry the sentinel', () => {
    const dir = mkdtempSync(join(tmpdir(), 'byeokseo-devbuild-'));
    try {
      execFileSync('npx', ['vite', 'build', '--mode', 'single', '--minify', 'esbuild', '--outDir', dir, '--emptyOutDir'], {
        cwd: ROOT, stdio: 'pipe', env: { ...process.env, NODE_ENV: 'development' },
      });
      const dev = readFileSync(join(dir, 'index.html'), 'utf8');
      expect(dev.includes(DEV_ONLY)).toBe(true);
      expect(dev.includes('autoplay')).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);

  it('contains the chapter 1 story and no plan-1 corridor code', () => {
    expect(html).toContain('s1_8');
    expect(html).not.toContain('corridor_night');
  });

  it('bundles the story whose fingerprint is the dev STORY_ID (dev and single builds agree)', () => {
    const want = storyFingerprint(JSON.parse(readFileSync(join(ROOT, 'src/story/story.json'), 'utf8')));
    // The bundle holds story.json as a JS object literal (`{inkVersion:21,root:...}`); STORY_ID is computed
    // from it at load by the same storyFingerprint code, so evaluating that literal gives the bundled id.
    const start = html.indexOf('{inkVersion:');
    expect(start).toBeGreaterThan(0);
    let depth = 0;
    let end = -1;
    for (let i = start, q = ''; i < html.length; i++) {
      const c = html[i]!;
      if (q) {
        if (c === '\\') i++;
        else if (c === q) q = '';
      } else if (c === '`' || c === '"' || c === "'") q = c;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) { end = i + 1; break; }
    }
    expect(end).toBeGreaterThan(start);
    const bundled = new Function(`return (${html.slice(start, end)});`)() as object;
    expect(storyFingerprint(bundled)).toBe(want);
  });
});
