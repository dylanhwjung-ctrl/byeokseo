// @vitest-environment node
// "single-file build" suite: builds the single file once (vite build --mode single, a few seconds) into a
// temp dir and checks it is fully self-contained and a production build. Filter with: npx vitest run tests/build
// It never touches dist-single/ (that is what `npm run build:copy` ships).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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

  it('inlines fonts and images as data URIs', () => {
    expect(html).toContain('data:font/woff2');
    expect(html).toContain('data:image/svg+xml');
  });

  it('is under 15MB', () => {
    expect(statSync(OUT).size).toBeLessThan(15 * 1024 * 1024);
  });

  it('is a production build: dev-only lab code is stripped', () => {
    for (const name of ['runLightsLab', 'runCorridorLab', 'labScene']) expect(html.includes(name), name).toBe(false);
  });

  it('contains the story and the corridor scene code', () => {
    expect(html).toContain('s4_9');
    expect(html).toContain('corridor_night');
  });
});
