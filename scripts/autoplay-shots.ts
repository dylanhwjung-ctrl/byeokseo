// Dev tool: headless screenshots of chapter 1 at `?autoplay=<stage>` stages (src/dev/autoplay.ts).
// Needs the Vite dev server running (npm run dev) and Google Chrome.
//   npx tsx scripts/autoplay-shots.ts <outDir> [stage ...]   (default: every stage)
//   A stage written `name@query` opens `?<query>` instead (e.g. `low@lab=letter&light=10`) and saves
//   <outDir>/<name>.png; the page must set document.title to `autoplay:…` when it is ready.
// Env: URL (default http://localhost:5173/), CHROME (Chrome binary), SIZE (default 1280x720),
// WAIT (seconds a stage may take, default 30; the whole-chapter `full` stage needs about 90).
//
// It drives Chrome over the DevTools protocol in real time: `--virtual-time-budget` starves
// requestAnimationFrame (a handful of frames), so view eases would never run. For each stage it
// opens the page, waits until document.title is `autoplay:<stage>` (or `autoplay:error`), then
// saves <outDir>/<stage>.png and prints body[data-autoplay] (phase and view).
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const STAGES = ['yard', 'seated', 'pour', 'choice', 'inspect', 'notebook', 'notebook4', 'returning', 'present', 'leaving', 'gate', 'ended'];
const URL_BASE = process.env.URL ?? 'http://localhost:5173/';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [W, H] = (process.env.SIZE ?? '1280x720').split('x').map(Number) as [number, number];
const PORT = 9333;
/** Longest wait for a stage to report ready (seconds). */
const WAIT_S = Number(process.env.WAIT ?? 30);

const outDir = resolve(process.argv[2] ?? 'shots');
const stages = process.argv.length > 3 ? process.argv.slice(3) : STAGES;
mkdirSync(outDir, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main(): Promise<void> {
  const profile = mkdtempSync(join(tmpdir(), 'byeokseo-shots-'));
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--hide-scrollbars',
    `--window-size=${W},${H}`,
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ], { stdio: 'ignore' });
  try {
    let wsUrl = '';
    for (let i = 0; i < 50 && !wsUrl; i++) {
      await sleep(200);
      try {
        const list = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
        wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? '';
      } catch {
        // not up yet
      }
    }
    if (!wsUrl) throw new Error('Chrome did not start');
    const ws = new WebSocket(wsUrl);
    await new Promise((r, j) => {
      ws.onopen = r;
      ws.onerror = j;
    });
    let id = 0;
    const pending = new Map<number, (v: unknown) => void>();
    ws.onmessage = (m) => {
      const msg = JSON.parse(String(m.data)) as { id?: number; result?: unknown };
      if (msg.id !== undefined) pending.get(msg.id)?.(msg.result);
    };
    const send = <T>(method: string, params: object = {}) =>
      new Promise<T>((r) => {
        const n = ++id;
        pending.set(n, r as (v: unknown) => void);
        ws.send(JSON.stringify({ id: n, method, params }));
      });
    const evaluate = async (expr: string) =>
      ((await send<{ result: { value: unknown } }>('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value);

    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    for (const arg of stages) {
      const at = arg.indexOf('@');
      const stage = at < 0 ? arg : arg.slice(0, at);
      const query = at < 0 ? `autoplay=${arg}` : arg.slice(at + 1);
      await send('Page.navigate', { url: `${URL_BASE}?${query}` });
      let title = '';
      for (let i = 0; i < WAIT_S * 10 && !title.startsWith('autoplay:'); i++) {
        await sleep(100);
        title = String((await evaluate('document.title')) ?? '');
      }
      await sleep(300);
      const shot = await send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(outDir, `${stage}.png`), Buffer.from(shot.data, 'base64'));
      console.log(`${stage}: ${title} | ${String(await evaluate('document.body.dataset.autoplay ?? ""'))}`);
    }
    ws.close();
  } finally {
    chrome.kill();
    await sleep(300);
    rmSync(profile, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
