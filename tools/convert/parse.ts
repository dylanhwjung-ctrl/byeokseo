import type { Block, Scene } from './types.ts';

interface Frame {
  /** 3 / 4 = heading depth, 0 = standalone `[조건: …]` line */
  depth: 0 | 3 | 4;
  body: Block[];
}

const SCENE_RE = /^## \[([^\]]+)\]\s*(.*)$/;
const HEADING_RE = /^(#{1,4}) (.*)$/;
const COND_LINE_RE = /^\[조건: (.*)\]$/;
const SYSTEM_RE = /^\[시스템: (.*)\]$/;
const CLUE_RE = /^⟦(K\d+)⟧ ?(.*)$/;
const SPEAKER_RE = /^\*\*([^*]+)\*\*$/;

function unbold(s: string): string {
  const m = /^\*\*(.*)\*\*$/s.exec(s);
  return m && !m[1].includes('**') ? m[1] : s;
}

/** Split a choice's raw text into text + optional condition (two source forms). */
function parseChoice(raw: string): { text: string; condition?: string } {
  const s = raw.trim();
  // form B: **[조건: …] "text"**  or  [조건: …] "text"
  const b = /^(\*\*)?\[조건: (.*?)\] (.*)$/.exec(s);
  if (b) {
    let text = b[3];
    if (b[1] && text.endsWith('**')) text = text.slice(0, -2);
    return { text: text.trim(), condition: b[2] };
  }
  // form A: text `[조건: …]`
  const a = /^(.*?)\s*`\[조건: (.*)\]`$/.exec(s);
  if (a) return { text: unbold(a[1].trim()), condition: a[2] };
  return { text: unbold(s) };
}

export function parseChapter(markdown: string, file: string): Scene[] {
  const lines = markdown.split(/\r?\n/);

  // chapter number from the first scene id (for the prologue id)
  let chapter = '0';
  for (const l of lines) {
    const m = SCENE_RE.exec(l);
    if (m) {
      chapter = m[1].split('-')[0];
      break;
    }
  }

  const scenes: Scene[] = [];
  let scene: Scene | null = null;
  let prologue: Scene | null = null;
  let stack: Frame[] = [];
  let para: { text: string[]; line: number } | null = null;
  let choices: { text: string; condition?: string; line: number }[] | null = null;

  const cur = (): Block[] => (stack.length ? stack[stack.length - 1].body : (scene ?? prologue!).blocks);
  const emit = (b: Block): void => {
    cur().push(b);
  };
  const flushPara = (): void => {
    if (para) {
      emit({ kind: 'narration', text: para.text.join('\n'), line: para.line });
      para = null;
    }
  };
  const flushChoices = (): void => {
    if (choices) {
      emit({ kind: 'choiceList', choices });
      choices = null;
    }
  };
  const flushAll = (): void => {
    flushPara();
    flushChoices();
  };
  const closeStandalone = (): void => {
    while (stack.length && stack[stack.length - 1].depth === 0) stack.pop();
  };
  const closeHeading = (depth: number): void => {
    closeStandalone();
    while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop();
  };

  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const lineNo = i + 1;
    const line = raw.trimEnd();

    if (line.trim() === '') {
      flushAll();
      i++;
      continue;
    }

    // ---- headings & separators ----
    if (line === '---') {
      flushAll();
      closeStandalone();
      i++;
      continue;
    }
    const sm = SCENE_RE.exec(line);
    if (sm) {
      flushAll();
      stack = [];
      scene = { id: sm[1], title: sm[2].trim(), file, line: lineNo, blocks: [] };
      scenes.push(scene);
      i++;
      continue;
    }
    const hm = HEADING_RE.exec(line);
    if (hm) {
      flushAll();
      const level = hm[1].length;
      const text = hm[2];
      if (level === 3 || level === 4) {
        const depth = level as 3 | 4;
        closeHeading(depth);
        const cm = /^\[조건: (.*)\]$/.exec(text);
        if (cm) {
          const body: Block[] = [];
          emit({ kind: 'conditional', condition: cm[1], depth, body, line: lineNo });
          stack.push({ depth, body });
        } else if (text.startsWith('▶')) {
          const { text: choiceText } = parseChoice(text.replace(/^▶\s*/, ''));
          const body: Block[] = [];
          emit({ kind: 'choiceBranch', choiceText, body, line: lineNo });
          stack.push({ depth, body });
        }
        // other ###/#### headings: text dropped, content stays unconditional
      } else {
        // `#` (chapter title / 결말 A…) and `##` non-scene: structural only
        closeHeading(3);
      }
      i++;
      continue;
    }

    // before the first scene, only quote blocks (chapter header card) matter
    if (!scene && !line.startsWith('>')) {
      i++;
      continue;
    }

    // ---- standalone conditional ----
    const cm = COND_LINE_RE.exec(line);
    if (cm) {
      flushAll();
      closeStandalone();
      const body: Block[] = [];
      emit({ kind: 'conditional', condition: cm[1], depth: 3, standalone: true, body, line: lineNo });
      stack.push({ depth: 0, body });
      i++;
      continue;
    }

    // ---- system ----
    const sy = SYSTEM_RE.exec(line);
    if (sy) {
      flushAll();
      emit({ kind: 'system', text: sy[1], line: lineNo });
      i++;
      continue;
    }

    // ---- clue ----
    const cl = CLUE_RE.exec(line);
    if (cl) {
      flushAll();
      emit({ kind: 'clue', id: cl[1], text: cl[2], line: lineNo });
      i++;
      continue;
    }

    // ---- choice ----
    if (line.startsWith('▶')) {
      flushPara();
      if (!choices) choices = [];
      const c = parseChoice(line.replace(/^▶\s*/, ''));
      choices.push({ ...c, line: lineNo });
      i++;
      continue;
    }

    // ---- quote block ----
    if (line.startsWith('>')) {
      flushAll();
      if (!scene) {
        if (!prologue) prologue = { id: `${chapter}-0`, title: '', file, line: lineNo, blocks: [] };
      }
      const chunks: { text: string[]; line: number }[] = [];
      let c: { text: string[]; line: number } | null = null;
      while (i < lines.length && lines[i].trimEnd().startsWith('>')) {
        const t = lines[i].trimEnd().replace(/^> ?/, '');
        if (t.trim() === '') {
          c = null;
        } else {
          if (!c) {
            c = { text: [], line: i + 1 };
            chunks.push(c);
          }
          c.text.push(t);
        }
        i++;
      }
      for (const ch of chunks) {
        const sp = SPEAKER_RE.exec(ch.text[0]);
        // a speaker line is followed by quoted speech (or is a `(독백)` monologue). Bold time cards
        // (`**1547년…**`) and document labels (`**빈청 논의 사본…**` + 「…」) stay narration.
        if (sp && !sp[1].startsWith('《') && ch.text.length > 1 && (/^["“]/.test(ch.text[1]) || /\(독백\)$/.test(sp[1]))) {
          emit({ kind: 'dialogue', speaker: sp[1], text: ch.text.slice(1).join('\n'), line: ch.line });
        } else {
          emit({ kind: 'narration', text: ch.text.join('\n'), line: ch.line });
        }
      }
      continue;
    }

    // ---- plain paragraph line ----
    flushChoices();
    if (!para) para = { text: [], line: lineNo };
    para.text.push(line);
    i++;
  }
  flushAll();

  return prologue ? [prologue, ...scenes] : scenes;
}
