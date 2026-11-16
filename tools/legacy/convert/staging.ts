import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

/** Staging tag keys, in the order they are written on a line. */
export const STAGING_KEYS = ['bg', 'cam', 'light', 'sfx'] as const;
export type StagingKey = (typeof STAGING_KEYS)[number];
export type StagingTags = Partial<Record<StagingKey, string>>;

/**
 * Per-scene staging. Scene-level keys become tags on the scene's first content line.
 * Each `at` entry becomes tags on the first line (source order) whose text CONTAINS `match`.
 */
export interface SceneStaging extends StagingTags {
  at?: (StagingTags & { match: string })[];
}
export type StagingMap = Record<string, SceneStaging>;

export class StagingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StagingError';
  }
}

const ID_RE = /^[A-Za-z0-9_.-]+$/;

function checkTags(obj: Record<string, unknown>, where: string, allowed: readonly string[]): void {
  for (const [k, v] of Object.entries(obj)) {
    if (!allowed.includes(k)) throw new StagingError(`${where}: unknown staging key "${k}"`);
    if (k === 'at' || k === 'match') continue;
    if (typeof v !== 'string' || !ID_RE.test(v)) throw new StagingError(`${where}: ${k} must be an id ([A-Za-z0-9_.-]), got ${JSON.stringify(v)}`);
  }
}

/** Validate a parsed staging document. */
export function validateStaging(doc: unknown, where: string): StagingMap {
  if (doc == null) return {};
  if (typeof doc !== 'object' || Array.isArray(doc)) throw new StagingError(`${where}: top level must be a map of scene IDs`);
  const map = doc as Record<string, Record<string, unknown>>;
  for (const [scene, s] of Object.entries(map)) {
    const w = `${where} [${scene}]`;
    if (!s || typeof s !== 'object') throw new StagingError(`${w}: must be a map`);
    checkTags(s, w, [...STAGING_KEYS, 'at']);
    if (s.at !== undefined) {
      if (!Array.isArray(s.at)) throw new StagingError(`${w}: at must be a list`);
      for (const a of s.at as Record<string, unknown>[]) {
        if (typeof a?.match !== 'string' || a.match === '') throw new StagingError(`${w}: every at entry needs a match string`);
        checkTags(a, w, [...STAGING_KEYS, 'match']);
      }
    }
  }
  return map as StagingMap;
}

/** Load and merge every `*.yaml` in the staging directory. A scene defined twice is an error. */
export function loadStaging(dir: string): StagingMap {
  const out: StagingMap = {};
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml')).sort()) {
    const where = join(dir, f);
    const m = validateStaging(parseYaml(readFileSync(where, 'utf8')), where);
    for (const [scene, s] of Object.entries(m)) {
      if (out[scene]) throw new StagingError(`${where}: scene ${scene} is staged in more than one file`);
      out[scene] = s;
    }
  }
  return out;
}

export function tagsOf(t: StagingTags): string[] {
  return STAGING_KEYS.filter((k) => t[k] !== undefined).map((k) => `${k}:${t[k]}`);
}
