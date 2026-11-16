import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, posix } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { Compiler, CompilerOptions } from 'inkjs/full';
import { parseChapter } from './parse.ts';
import { prepareChapter, type StructurePatch, StructurePatchError } from './normalize.ts';
import { emitChapter, emitGlobals, emitMain, effectKey, type ChoiceEffects, EmitError } from './emit.ts';
import { loadStaging } from './staging.ts';
import { OVERRIDE_SCENES } from './overrides.ts';
import { knotName } from '../../../src/story/knotName.ts';
import type { Scene } from './types.ts';

export const DEFAULT_SCRIPT_DIR =
  '/Users/jeonghyeon-ug/SynologyDrive/03_dgu/26-2/06_문학콘텐츠팩션/04_과제발표/벽서 게임 프로젝트/01_시나리오/본문/현대어본';
export const CHAPTER_FILES = ['01장_현대어.md', '02장_현대어.md', '03장_현대어.md', '04장_현대어.md', '05장_결말_현대어.md'];

export class ConvertError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConvertError';
  }
}

function readYaml<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  return (parseYaml(readFileSync(path, 'utf8')) as T | null) ?? fallback;
}

/** sceneId → next sceneId (null = END): file order, chapter end → next chapter's first scene, flow.yaml overrides. */
export function computeFlow(chapters: Scene[][], flow: Record<string, string>): Map<string, string | null> {
  const all = chapters.flat();
  const ids = new Set(all.map((s) => s.id));
  const next = new Map<string, string | null>();
  for (const s of all) if (next.has(s.id)) throw new ConvertError(`duplicate scene id ${s.id}`);
  chapters.forEach((scenes, c) => {
    scenes.forEach((s, i) => {
      next.set(s.id, scenes[i + 1]?.id ?? chapters[c + 1]?.[0]?.id ?? null);
    });
  });
  for (const [from, to] of Object.entries(flow)) {
    if (!ids.has(String(from))) throw new ConvertError(`story/flow.yaml: unknown scene id ${from}`);
    if (!ids.has(String(to))) throw new ConvertError(`story/flow.yaml: unknown scene id ${to} (next of ${from})`);
    next.set(String(from), String(to));
  }
  return next;
}

export interface BuildOptions {
  scriptDir: string;
  /** directory holding flow.yaml, staging/, overrides/, … (the `story` folder) */
  storyDir: string;
}

export interface BuildResult {
  /** story-relative path → content: globals.ink, generated/chN.ink, main.ink, overrides/*.ink */
  files: Map<string, string>;
  /** files produced by the converter (to be written to disk) */
  generated: string[];
}

/** parse → patch/normalize → emit every chapter, globals and main (in memory). */
export function buildStory(opts: BuildOptions): BuildResult {
  const { scriptDir, storyDir } = opts;
  const files = new Map<string, string>();

  // overrides
  const overrideDir = join(storyDir, 'overrides');
  const overrideFiles = existsSync(overrideDir) ? readdirSync(overrideDir).filter((f) => f.endsWith('.ink')).sort() : [];
  const overrides = new Set<string>();
  for (const f of overrideFiles) {
    const knot = f.replace(/\.ink$/, '');
    const src = readFileSync(join(overrideDir, f), 'utf8');
    if (!new RegExp(`^===\\s*${knot}\\s*===`, 'm').test(src)) throw new ConvertError(`story/overrides/${f}: must define knot === ${knot} ===`);
    overrides.add(knot);
    files.set(`overrides/${f}`, src);
  }
  for (const id of OVERRIDE_SCENES) {
    if (!overrides.has(knotName(id))) throw new ConvertError(`override scene ${id} needs story/overrides/${knotName(id)}.ink`);
  }

  const patches = readYaml<StructurePatch[]>(join(storyDir, 'structure-patches.yaml'), []);
  const effects = readYaml<ChoiceEffects>(join(storyDir, 'choice-effects.yaml'), {});
  const flow = readYaml<Record<string, string>>(join(storyDir, 'flow.yaml'), {});
  const staging = loadStaging(join(storyDir, 'staging'));

  // parse + prepare
  const chapters: Scene[][] = [];
  const sources: string[] = [];
  for (const f of CHAPTER_FILES) {
    const path = join(scriptDir, f);
    if (!existsSync(path)) throw new ConvertError(`scenario file not found: ${path} (set BYEOKSEO_SCRIPT_DIR)`);
    const md = readFileSync(path, 'utf8');
    sources.push(md);
    const scenes = parseChapter(md, f);
    const skip = new Set(scenes.filter((s) => overrides.has(knotName(s.id))).map((s) => s.id));
    for (const p of patches) if (p.file === f && skip.has(p.scene)) throw new ConvertError(`story/structure-patches.yaml: ${p.scene} is an override scene`);
    chapters.push(prepareChapter(scenes, md, { file: f, patches, skip }));
  }
  for (const p of patches) {
    if (!CHAPTER_FILES.includes(p.file)) throw new StructurePatchError(`story/structure-patches.yaml: unknown file ${p.file}`);
  }

  // cross-chapter validation
  const ids = new Set(chapters.flat().map((s) => s.id));
  for (const k of overrides) {
    if (![...ids].some((id) => knotName(id) === k)) throw new ConvertError(`story/overrides/${k}.ink: no scene with knot name ${k}`);
  }
  for (const id of Object.keys(staging)) if (!ids.has(id)) throw new ConvertError(`staging: unknown scene id ${id}`);
  for (const id of Object.keys(effects)) {
    if (!ids.has(id)) throw new ConvertError(`story/choice-effects.yaml: unknown scene id ${id}`);
    if (overrides.has(knotName(id))) throw new ConvertError(`story/choice-effects.yaml: ${id} is an override scene`);
  }
  const next = computeFlow(chapters, flow);

  // emit
  const consumed = new Set<string>();
  const generated: string[] = ['globals.ink'];
  files.set('globals.ink', emitGlobals());
  chapters.forEach((scenes, i) => {
    const path = `generated/ch${i + 1}.ink`;
    files.set(path, emitChapter(scenes, { file: CHAPTER_FILES[i], overrides, staging, next, effects, consumedEffects: consumed }));
    generated.push(path);
  });
  for (const [scene, m] of Object.entries(effects)) {
    for (const choice of Object.keys(m)) {
      if (!consumed.has(effectKey(scene, choice))) throw new EmitError(`story/choice-effects.yaml: [${scene}] choice not found: "${choice}"`);
    }
  }
  const start = knotName(chapters[0][0].id);
  const includes = ['globals.ink', ...generated.slice(1), ...overrideFiles.map((f) => `overrides/${f}`)];
  files.set('main.ink', emitMain(start, includes));
  generated.push('main.ink');
  return { files, generated };
}

/**
 * Committed converter outputs that differ from `built` (or are missing): `story/<rel>` for the Ink
 * files under `storyDir`, `src/story/story.json` for the compiled story at `storyJsonPath`.
 * Empty = fresh. Used by the corpus test and by `npm run build:single` (scripts/check-story.ts).
 */
export function staleOutputs(built: BuildResult, storyDir: string, storyJsonPath: string): string[] {
  const read = (p: string) => (existsSync(p) ? readFileSync(p, 'utf8') : undefined);
  const stale = built.generated.filter((rel) => read(join(storyDir, rel)) !== built.files.get(rel)).map((rel) => `story/${rel}`);
  if (read(storyJsonPath) !== compileInk(built.files).json) stale.push('src/story/story.json');
  return stale;
}

export interface CompileResult {
  json: string;
  warnings: string[];
}

/** Compile in-memory Ink files (`main` includes the others by story-relative path) with the inkjs compiler. */
export function compileInk(files: ReadonlyMap<string, string>, main = 'main.ink'): CompileResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fileHandler = {
    ResolveInkFilename: (name: string) => posix.normalize(name),
    LoadInkFileContents: (name: string) => {
      const src = files.get(name);
      if (src === undefined) throw new ConvertError(`INCLUDE not found: ${name}`);
      return src;
    },
  };
  const options = new CompilerOptions(main, [], false, (message: string, type: number) => {
    if (type === 2) errors.push(message);
    else if (type === 1) warnings.push(message);
  }, fileHandler);
  const compiler = new Compiler(files.get(main) ?? '', options);
  let story;
  try {
    story = compiler.Compile();
  } catch (e) {
    if (!errors.length) throw e;
  }
  if (errors.length || !story) throw new ConvertError(`ink compile failed (${errors.length} errors):\n${errors.join('\n')}`);
  return { json: story.ToJson()!, warnings };
}
