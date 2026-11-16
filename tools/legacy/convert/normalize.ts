import type { Block, Scene } from './types.ts';

/** A hand-written fix to the parsed tree for source structure the parser can't infer (story/structure-patches.yaml). */
export interface StructurePatch {
  file: string;
  scene: string;
  /** close the enclosing `### [조건]` section right before the block whose text starts with this anchor */
  closeSectionBefore?: string;
  /** a standalone `[조건: …]` block-conditional whose first block starts with `anchor` covers `blocks` blocks */
  extendBlockConditional?: { anchor: string; blocks: number };
}

export class StructurePatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StructurePatchError';
  }
}

type Cond = Extract<Block, { kind: 'conditional' }>;
type ChoiceList = Extract<Block, { kind: 'choiceList' }>;

const textOf = (b: Block | undefined): string | undefined =>
  b && (b.kind === 'narration' || b.kind === 'dialogue' || b.kind === 'system' || b.kind === 'clue') ? b.text : undefined;

const lineOf = (b: Block): number => (b.kind === 'choiceList' ? b.choices[0].line : b.line);

interface Hit {
  list: Block[];
  index: number;
  parent?: Block;
  parentList?: Block[];
  parentIndex?: number;
}

function findAll(list: Block[], pred: (b: Block) => boolean, out: Hit[] = [], up?: Omit<Hit, 'list' | 'index'>): Hit[] {
  list.forEach((b, index) => {
    if (pred(b)) out.push({ list, index, ...up });
    if (b.kind === 'conditional' || b.kind === 'choiceBranch') findAll(b.body, pred, out, { parent: b, parentList: list, parentIndex: index });
  });
  return out;
}

function single(hits: Hit[], file: string, op: string, anchor: string): Hit {
  if (hits.length === 0) throw new StructurePatchError(`${file}: structure patch ${op}: anchor not found: "${anchor}"`);
  if (hits.length > 1) throw new StructurePatchError(`${file}: structure patch ${op}: anchor ambiguous (${hits.length} matches): "${anchor}"`);
  return hits[0];
}

function applyPatch(scene: Scene, p: StructurePatch): void {
  if (p.closeSectionBefore !== undefined) {
    const anchor = p.closeSectionBefore;
    const h = single(findAll(scene.blocks, (b) => textOf(b)?.startsWith(anchor) ?? false), p.file, 'closeSectionBefore', anchor);
    if (!h.parent || h.parent.kind !== 'conditional' || h.parent.standalone === 'block' || !h.parentList) {
      throw new StructurePatchError(`${p.file}: structure patch closeSectionBefore: anchor is not inside a conditional section: "${anchor}"`);
    }
    const moved = h.list.splice(h.index);
    h.parentList.splice(h.parentIndex! + 1, 0, ...moved);
  } else if (p.extendBlockConditional) {
    const { anchor, blocks } = p.extendBlockConditional;
    const h = single(
      findAll(scene.blocks, (b) => b.kind === 'conditional' && b.standalone === 'block' && (textOf(b.body[0])?.startsWith(anchor) ?? false)),
      p.file,
      'extendBlockConditional',
      anchor,
    );
    const c = h.list[h.index] as Cond;
    const need = blocks - c.body.length;
    const following = h.list.slice(h.index + 1, h.index + 1 + need);
    if (need < 0 || following.length < need || following.some((b) => b.kind === 'conditional' || b.kind === 'choiceList' || b.kind === 'choiceBranch')) {
      throw new StructurePatchError(`${p.file}: structure patch extendBlockConditional: cannot extend to ${blocks} plain blocks: "${anchor}"`);
    }
    c.body.push(...h.list.splice(h.index + 1, need));
  } else {
    throw new StructurePatchError(`${p.file}: structure patch for ${p.scene} has no operation`);
  }
}

const HEADING_RE = /^#{1,4} /;

/**
 * 3-6 style: consecutive single-option choice lists, each followed by its body blocks and the run terminated
 * by a heading (e.g. `### (합류)`), become one choice list + one choiceBranch per choice.
 */
function mergeInlineChoices(list: Block[], sourceLines: string[], where: string): Block[] {
  const out: Block[] = [];
  let i = 0;
  const isSingle = (b: Block | undefined): b is ChoiceList => b?.kind === 'choiceList' && b.choices.length === 1;
  const plain = (b: Block | undefined) => b !== undefined && b.kind !== 'choiceList' && b.kind !== 'choiceBranch';
  while (i < list.length) {
    const b = list[i];
    if (b.kind === 'conditional' || b.kind === 'choiceBranch') b.body = mergeInlineChoices(b.body, sourceLines, where);
    if (!(isSingle(b) && plain(list[i + 1]))) {
      out.push(b);
      i++;
      continue;
    }
    // collect the run
    const run: { choice: ChoiceList['choices'][number]; body: Block[] }[] = [];
    let j = i;
    while (isSingle(list[j]) && plain(list[j + 1])) {
      const choice = (list[j] as ChoiceList).choices[0];
      const body: Block[] = [];
      j++;
      while (j < list.length && plain(list[j])) body.push(list[j++]);
      run.push({ choice, body });
    }
    if (run.length < 2) {
      out.push(b);
      i++;
      continue;
    }
    // the last body ends at the first heading after the last choice
    const last = run[run.length - 1];
    let h = last.choice.line; // 1-based line of the choice; scan the lines after it
    while (h < sourceLines.length && !HEADING_RE.test(sourceLines[h])) h++;
    if (h >= sourceLines.length) throw new StructurePatchError(`${where}:${last.choice.line}: inline choice bodies are not terminated by a heading`);
    const end = h + 1; // heading line number (1-based)
    // a block on the heading line itself (e.g. a `### [조건: …]` section) belongs after the run
    const rest = last.body.filter((x) => lineOf(x) >= end);
    last.body = last.body.filter((x) => lineOf(x) < end);
    out.push({ kind: 'choiceList', choices: run.map((r) => r.choice) });
    for (const r of run) out.push({ kind: 'choiceBranch', choiceText: r.choice.text, body: r.body, line: r.choice.line });
    out.push(...rest);
    i = j;
  }
  return out;
}

export interface PrepareOptions {
  file: string;
  patches?: StructurePatch[];
  /** scene IDs left alone (hand-written overrides) */
  skip?: ReadonlySet<string>;
}

/** Apply structure patches and normalizations to a parsed chapter (mutates and returns `scenes`). */
export function prepareChapter(scenes: Scene[], markdown: string, opts: PrepareOptions): Scene[] {
  const sourceLines = markdown.split(/\r?\n/);
  for (const p of opts.patches ?? []) {
    if (p.file !== opts.file) continue;
    const scene = scenes.find((s) => s.id === p.scene);
    if (!scene) throw new StructurePatchError(`${p.file}: structure patch: scene not found: ${p.scene}`);
    applyPatch(scene, p);
  }
  for (const s of scenes) {
    if (opts.skip?.has(s.id)) continue;
    s.blocks = mergeInlineChoices(s.blocks, sourceLines, opts.file);
  }
  return scenes;
}
