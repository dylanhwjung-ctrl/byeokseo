import type { Block, Scene } from './types.ts';
import { knotName } from '../../../src/story/knotName.ts';
import { resolveCondition, INK_VARIABLES } from './conditions.ts';
import { tagsOf, type StagingMap } from './staging.ts';

export class EmitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmitError';
  }
}

/** sceneId → exact choice text → Ink assignments (without `~`) */
export type ChoiceEffects = Record<string, Record<string, string[]>>;
export const effectKey = (scene: string, choice: string): string => `${scene}\u0000${choice}`;

const ALWAYS = new Set(['\\', '{', '}', '[', ']', '|', '#', '~', '<', '>']);
const LEADING = new Set(['*', '+', '-', '=']);
const KEYWORD_RE = /^(VAR|CONST|LIST|INCLUDE|EXTERNAL|TODO)\b/;

/**
 * Escape one line of text so Ink prints it verbatim. `\x` is a literal `x` for any x, except that the
 * comment stripper runs before escapes are read, so `//` and `/*` are broken up as `/\/` and `/\*`.
 */
export function escapeText(s: string): string {
  const t = s.trim();
  let out = '';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    const prev = t[i - 1];
    if (ALWAYS.has(c) || (i === 0 && LEADING.has(c)) || (prev === '/' && (c === '/' || c === '*'))) out += `\\${c}`;
    else out += c;
  }
  return KEYWORD_RE.test(out) ? `\\${out}` : out;
}

const TAG_SAFE_RE = /^[^\\{}[\]|#~<>\n]+$/;
function tag(name: string, value?: string): string {
  const t = value === undefined ? name : `${name}:${value}`;
  if (!TAG_SAFE_RE.test(t) || t.includes('//') || t.includes('/*')) throw new EmitError(`tag contains ink-special characters: ${t}`);
  return t.trim();
}

// ---------------------------------------------------------------- IR

interface Line { text: string; tags: string[] }
type Node =
  | { t: 'line'; line: Line }
  | { t: 'set'; stmt: string }
  | { t: 'cond'; expr: string; stitch: string }
  | { t: 'choices'; items: { expr?: string; text: string; effects: string[]; stitch?: string }[] };

interface Stitch { name: string; nodes: Node[] }

interface SceneCtx {
  scene: Scene;
  file: string;
  stitches: Stitch[];
  /** every text line in source order (for staging) */
  lines: Line[];
  resolve: (raw: string, line: number) => string;
  effects: Record<string, string[]>;
  consumed?: Set<string>;
}

const ASSIGN_RE = /^(\w+) = (true|false|\d+|"[^"\\]*")$/;
export function checkAssignment(stmt: string, where: string): string {
  const m = ASSIGN_RE.exec(stmt.trim());
  if (!m) throw new EmitError(`${where}: invalid assignment "${stmt}" (expected: name = true|false|123|"text")`);
  const type = INK_VARIABLES[m[1]];
  if (!type) throw new EmitError(`${where}: unknown variable "${m[1]}" (not in INK_VARIABLES)`);
  const ok = type === 'bool' ? /^(true|false)$/.test(m[2]) : type === 'int' ? /^\d+$/.test(m[2]) : m[2].startsWith('"');
  if (!ok) throw new EmitError(`${where}: "${stmt}" does not match the ${type} type of ${m[1]}`);
  return `${m[1]} = ${m[2]}`;
}

function textLines(ctx: SceneCtx, nodes: Node[], text: string, tags: string[], where: number): void {
  const parts = text.split('\n').map((l) => l.trim());
  if (parts.some((p) => p === '')) throw new EmitError(`${ctx.file}:${where} [${ctx.scene.id}]: empty text line`);
  for (const p of parts) {
    const line = { text: p, tags: [...tags] };
    ctx.lines.push(line);
    nodes.push({ t: 'line', line });
  }
}

function newStitch(ctx: SceneCtx): Stitch {
  const s = { name: `c${ctx.stitches.length + 1}`, nodes: [] };
  ctx.stitches.push(s);
  return s;
}

function walk(ctx: SceneCtx, blocks: Block[], nodes: Node[]): void {
  const consumed = new Set<Block>();
  blocks.forEach((b, i) => {
    switch (b.kind) {
      case 'narration':
        textLines(ctx, nodes, b.text, [], b.line);
        break;
      case 'dialogue':
        textLines(ctx, nodes, b.text, [tag('speaker', b.speaker)], b.line);
        break;
      case 'system':
        textLines(ctx, nodes, b.text, ['system'], b.line);
        break;
      case 'clue':
        nodes.push({ t: 'set', stmt: `${b.id} = true` });
        textLines(ctx, nodes, b.text, [tag('clue', b.id)], b.line);
        break;
      case 'conditional': {
        const expr = ctx.resolve(b.condition, b.line);
        const st = newStitch(ctx);
        nodes.push({ t: 'cond', expr, stitch: st.name });
        walk(ctx, b.body, st.nodes);
        break;
      }
      case 'choiceList': {
        const where = `${ctx.file}:${b.choices[0].line} [${ctx.scene.id}]`;
        const branches: Extract<Block, { kind: 'choiceBranch' }>[] = [];
        for (let j = i + 1; j < blocks.length && blocks[j].kind !== 'choiceList'; j++) {
          const x = blocks[j];
          if (x.kind === 'choiceBranch') branches.push(x);
        }
        const byText = branches.filter((br) => b.choices.some((c) => c.text === br.choiceText));
        let branchFor: (idx: number) => (typeof branches)[number] | undefined;
        if (byText.length === branches.length) {
          branchFor = (idx) => branches.find((br) => br.choiceText === b.choices[idx].text);
        } else if (byText.length === 0 && branches.length === b.choices.length) {
          branchFor = (idx) => branches[idx]; // e.g. 1-5: `▶ "어찌…"` ↔ `### ▶ 묻는다`
        } else {
          throw new EmitError(
            `${where}: choices [${b.choices.map((c) => c.text).join(' | ')}] do not match branches [${branches.map((x) => x.choiceText).join(' | ')}]`,
          );
        }
        const items = b.choices.map((c, idx) => {
          const effects = (ctx.effects[c.text] ?? []).map((e) => checkAssignment(e, where));
          if (ctx.effects[c.text]) ctx.consumed?.add(effectKey(ctx.scene.id, c.text));
          const item: (Node & { t: 'choices' })['items'][number] = {
            expr: c.condition ? ctx.resolve(c.condition, c.line) : undefined,
            text: c.text,
            effects,
          };
          const br = branchFor(idx);
          if (br) {
            consumed.add(br);
            const st = newStitch(ctx);
            item.stitch = st.name;
            walk(ctx, br.body, st.nodes);
          }
          return item;
        });
        nodes.push({ t: 'choices', items });
        break;
      }
      case 'choiceBranch':
        if (!consumed.has(b)) throw new EmitError(`${ctx.file}:${b.line} [${ctx.scene.id}]: branch "▶ ${b.choiceText}" has no choice list before it`);
        break;
    }
  });
}

function render(nodes: Node[], indent: string, out: string[]): void {
  const lineInk = (l: Line) => `${indent}${escapeText(l.text)}${l.tags.map((t) => ` # ${t}`).join('')}`;
  for (const n of nodes) {
    if (n.t === 'line') out.push(lineInk(n.line));
    else if (n.t === 'set') out.push(`${indent}~ ${n.stmt}`);
    else if (n.t === 'cond') out.push(`${indent}{ ${n.expr}:`, `${indent}    -> ${n.stitch} ->`, `${indent}}`);
    else {
      for (const it of n.items) {
        out.push(`${indent}* ${it.expr ? `{${it.expr}} ` : ''}[${escapeText(it.text)}]`);
        for (const e of it.effects) out.push(`${indent}    ~ ${e}`);
        if (it.stitch) out.push(`${indent}    -> ${it.stitch} ->`);
      }
      out.push(`${indent}-`);
    }
  }
}

function applyStaging(ctx: SceneCtx, top: Node[], staging: StagingMap | undefined): void {
  const s = staging?.[ctx.scene.id];
  if (!s) return;
  const sceneTags = tagsOf(s);
  if (sceneTags.length) {
    const first = top[0];
    if (first?.t === 'line') first.line.tags.push(...sceneTags);
    // Tag-only line. inkjs turns it into an empty-text line that carries the tags.
    // The runtime treats that line as a staging-only event and shows no visible line.
    else top.unshift({ t: 'line', line: { text: '', tags: sceneTags } });
  }
  for (const a of s.at ?? []) {
    const hit = ctx.lines.find((l) => l.text.includes(a.match));
    if (!hit) throw new EmitError(`staging: scene ${ctx.scene.id}: match not found: "${a.match}"`);
    hit.tags.push(...tagsOf(a));
  }
}

export interface EmitOptions {
  /** source file name (for messages and the header comment) */
  file: string;
  /** knot names written by hand in story/overrides; these scenes are not emitted */
  overrides?: ReadonlySet<string>;
  staging?: StagingMap;
  /** sceneId → next sceneId (null = END). Default: file order, last scene → END */
  next?: ReadonlyMap<string, string | null>;
  effects?: ChoiceEffects;
  /** receives effectKey(scene, choice) for every effect applied */
  consumedEffects?: Set<string>;
  conditionMap?: Record<string, string>;
}

/** Emit one chapter as Ink: one knot per scene, conditionals and choice branches as stitches called as tunnels. */
export function emitChapter(scenes: Scene[], opts: EmitOptions): string {
  const out: string[] = [`// 자동 생성 파일 — 직접 고치지 말 것. 원본: ${opts.file}. 다시 만들기: npm run convert`, ''];
  const ids = new Set(scenes.map((s) => s.id));
  for (const id of Object.keys(opts.staging ?? {})) {
    if (ids.has(id) && opts.overrides?.has(knotName(id))) throw new EmitError(`staging: scene ${id} is an override; stage it in the override file`);
  }
  scenes.forEach((scene, idx) => {
    const name = knotName(scene.id);
    if (opts.overrides?.has(name)) return;
    const nextId = opts.next ? opts.next.get(scene.id) : (scenes[idx + 1]?.id ?? null);
    if (nextId === undefined) throw new EmitError(`no next scene for ${scene.id}`);
    const ctx: SceneCtx = {
      scene,
      file: opts.file,
      stitches: [],
      lines: [],
      resolve: (raw, line) => resolveCondition(raw, { file: opts.file, line }, opts.conditionMap),
      effects: opts.effects?.[scene.id] ?? {},
      consumed: opts.consumedEffects,
    };
    const top: Node[] = [];
    walk(ctx, scene.blocks, top);
    applyStaging(ctx, top, opts.staging);

    out.push(`// [${scene.id}] ${scene.title}`.trimEnd(), `=== ${name} ===`);
    const body: string[] = [];
    render(top, '', body);
    out.push(...body.map((l) => (l.startsWith(' #') ? l.trimStart() : l)));
    out.push(nextId === null ? '-> END' : `-> ${knotName(nextId)}`);
    for (const st of ctx.stitches) {
      out.push('', `= ${st.name}`);
      render(st.nodes, '', out);
      out.push('->->');
    }
    out.push('');
  });
  return out.join('\n');
}

/** `VAR` declarations for every Ink global, generated from INK_VARIABLES. */
export function emitGlobals(): string {
  const def = { bool: 'false', string: '""', int: '0' } as const;
  return [
    '// 자동 생성 파일 — tools/convert/conditions.ts 의 INK_VARIABLES 에서 만든다. 다시 만들기: npm run convert',
    ...Object.entries(INK_VARIABLES).map(([k, t]) => `VAR ${k} = ${def[t]}`),
    '',
  ].join('\n');
}

/** main.ink: start divert first, then INCLUDEs. */
export function emitMain(start: string, includes: string[]): string {
  return [
    '// 자동 생성 파일 — 다시 만들기: npm run convert',
    `-> ${start}`,
    '',
    ...includes.map((f) => `INCLUDE ${f}`),
    '',
  ].join('\n');
}
