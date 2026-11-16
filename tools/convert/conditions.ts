import { readFileSync, existsSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export class UnknownConditionError extends Error {
  constructor(raw: string, where: { file: string; line: number }) {
    super(`Unknown condition at ${where.file}:${where.line}: ${raw}`);
    this.name = 'UnknownConditionError';
  }
}

const clues = Object.fromEntries(
  Array.from({ length: 31 }, (_, i) => [`K${String(i + 1).padStart(2, '0')}`, 'bool' as const]),
);

/** Every Ink global the resolved expressions (and clue/state logic) may reference. */
export const INK_VARIABLES: Record<string, 'bool' | 'string' | 'int'> = {
  ...clues,
  key: 'string',
  ending: 'string',
  ch2_shield: 'string',
  ch3_choice: 'string',
  ch4_hypothesis: 'string',
  asked_why: 'bool',
  ch2_asked_back: 'bool',
  report_scope_noted: 'bool',
  report_author: 'string',
  report_truthful: 'bool',
  axes_solved: 'int',
  axis1_solved: 'bool',
  axis2_solved: 'bool',
  axis3_solved: 'bool',
  axis4_solved: 'bool',
  report_evidence_K08: 'bool',
  ch2_read_K02: 'bool',
};

const DEFAULT_MAP_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '../../story/conditions.map.yaml');
let cachedMap: Record<string, string> | undefined;
function defaultMap(): Record<string, string> {
  if (!cachedMap) {
    cachedMap = existsSync(DEFAULT_MAP_PATH)
      ? ((parseYaml(readFileSync(DEFAULT_MAP_PATH, 'utf8')) as Record<string, string> | null) ?? {})
      : {};
  }
  return cachedMap;
}

type Kind = 'key' | 'ending' | 'expr';
interface Item { kind: Kind; expr: string }

/**
 * Allowed literal values of the enumerated string variables. A condition comparing one of them with
 * anything else is a typo (or a new value nobody wired up) and must fail the conversion.
 * `ch2_shield = broken_*` is the prefix form of the two broken_* values.
 */
export const ALLOWED_VALUES: Record<string, readonly string[]> = {
  key: ['S1', 'S2', 'O1', 'O2', 'R1', 'R2', 'X'],
  ending: ['A', 'B'],
  ch2_shield: ['held', 'broken_by_player', 'broken_by_doegyeom'],
  ch3_choice: ['clerk', 'park'],
  ch4_hypothesis: ['preplanned', 'opportunistic', 'none'],
};

/** A parenthetical with one of these is itself a condition: dropping it would silently widen the branch. */
const CONDITION_IN_PARENS = /`|보유|없음|분기\s*키|결말/;

/**
 * Removes parentheticals (innermost first) — they are descriptions. Returns undefined when a removed
 * parenthetical carries condition syntax; such phrases need an exact entry in story/conditions.map.yaml.
 */
const stripParens = (s: string): string | undefined => {
  let prev: string;
  let carriesCondition = false;
  do {
    prev = s;
    s = s.replace(/\([^()]*\)/g, (m) => {
      if (CONDITION_IN_PARENS.test(m)) carriesCondition = true;
      return '';
    });
  } while (s !== prev);
  return carriesCondition ? undefined : s.trim();
};

const clean = (v: string) => v.trim().replace(/^[`"'“”]+|[`"'“”]+$/g, '');

function literal(name: string, v: string): string {
  const type = INK_VARIABLES[name];
  if (!type) return JSON.stringify(v);
  if (type === 'bool') return v;
  if (type === 'int') return v;
  return JSON.stringify(v);
}

function parseBacktick(body: string): string | undefined {
  const b = body.trim();
  let m = b.match(/^(K\d{2})\s+(not\s+in|in)\s+report\.evidence$/);
  if (m) return m[2] === 'in' ? `report_evidence_${m[1]}` : `not report_evidence_${m[1]}`;
  m = b.match(/^([\w.]+)\s*(==|=|!=)\s*(.+)$/);
  if (!m) return undefined;
  const name = m[1].replace(/\./g, '_');
  if (!(name in INK_VARIABLES)) return undefined;
  const op = m[2] === '!=' ? '!=' : '==';
  const val = clean(m[3]);
  if (name === 'ch2_shield' && val === 'broken_*') return op === '==' ? 'ch2_shield ? "broken"' : 'not (ch2_shield ? "broken")';
  const allowed = ALLOWED_VALUES[name];
  if (allowed && !allowed.includes(val)) return undefined;
  const range = val.match(/^(\d+)~(\d+)$/);
  if (range && INK_VARIABLES[name] === 'int') return `${name} >= ${range[1]} && ${name} <= ${range[2]}`;
  if (INK_VARIABLES[name] === 'bool' && !/^(true|false)$/.test(val)) return undefined;
  if (INK_VARIABLES[name] === 'int' && !/^\d+$/.test(val)) return undefined;
  return `${name} ${op} ${literal(name, val)}`;
}

function parseItem(item: string): Item[] | undefined {
  const t = item.trim();
  if (t === '항상 표시') return [{ kind: 'expr', expr: 'true' }];
  let m = t.match(/^`([^`]+)`$/);
  if (m) {
    const e = parseBacktick(m[1]);
    return e ? [{ kind: 'expr', expr: e }] : undefined;
  }
  m = t.match(/^(?:분기\s*키\s+)?(S[12]|O[12]|R[12]|X)$/);
  if (m) return [{ kind: 'key', expr: `key == "${m[1]}"` }];
  m = t.match(/^결말\s+([AB])$/);
  if (m) return [{ kind: 'ending', expr: `ending == "${m[1]}"` }];
  m = t.match(/^(K\d{2})\s*보유$/);
  if (m) return [{ kind: 'expr', expr: m[1] }];
  m = t.match(/^(K\d{2})\s*없음$/);
  if (m) return [{ kind: 'expr', expr: `not ${m[1]}` }];
  return undefined;
}

export function resolveCondition(
  raw: string,
  where: { file: string; line: number },
  map: Record<string, string> = defaultMap(),
): string {
  const fail = () => new UnknownConditionError(raw, where);
  const text = raw.trim();
  if (Object.prototype.hasOwnProperty.call(map, text)) return map[text];

  const stripped = stripParens(text);
  if (stripped === undefined) throw fail();
  // "분기 키 S1 · S2" : the prefix applies to following bare keys too
  const parts = stripped.split('·').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) throw fail();
  const items: Item[] = [];
  for (let p of parts) {
    // trailing commas / stray punctuation
    p = p.replace(/[,.]+$/, '').trim();
    const r = parseItem(p);
    if (!r) throw fail();
    items.push(...r);
  }

  const groups: Item[][] = [];
  for (const kind of ['key', 'ending', 'expr'] as Kind[]) {
    const g = items.filter((i) => i.kind === kind);
    if (g.length) groups.push(g);
  }
  const join = (g: Item[], wrap: boolean) => {
    const s = g.map((i) => i.expr).join(' || ');
    return wrap && (g[0].kind === 'key' || g.length > 1) ? `(${s})` : s;
  };
  if (groups.length === 1) return join(groups[0], false);
  return groups.map((g) => join(g, true)).join(' && ');
}
