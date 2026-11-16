import { Story } from 'inkjs';
import type { EventBus } from '../core/eventBus';
import type { StoryEvent } from './events';
import { knotName } from './knotName';

export type PresetValue = string | number | boolean;

const STAGE_KEYS = ['bg', 'cam', 'light', 'sfx'] as const;

type ActEvent = Extract<StoryEvent, { type: 'act' }>;
/** A line whose acts were not all emitted yet (an act listener held). */
type Pending = { acts: ActEvent[]; line: Extract<StoryEvent, { type: 'line' }> | null };

/** `look:jeong` → { name: 'look', arg: 'jeong' }; `pour` → { name: 'pour' }. */
function parseAct(value: string): ActEvent {
  const i = value.indexOf(':');
  if (i < 0) return { type: 'act', name: value };
  return { type: 'act', name: value.slice(0, i).trim(), arg: value.slice(i + 1).trim() };
}

export class StoryRuntime {
  private story: Story;
  private bus: EventBus<StoryEvent>;
  /** Where a held `advance()` stopped (see `hold`). */
  private held: Pending | null = null;
  private holding = false;
  private inAdvance = false;

  constructor(storyJson: object, bus: EventBus<StoryEvent>) {
    this.bus = bus;
    this.story = new Story(JSON.stringify(storyJson));
  }

  /**
   * Restarts the story at a scene with optional variable values. Atomic: the scene and every
   * preset entry are validated first, so a typo (debug panel, `?scene=` URL) throws and leaves
   * the current story state untouched.
   */
  jumpTo(sceneId: string, preset?: Record<string, PresetValue>): void {
    const story = this.story;
    const knot = knotName(sceneId);
    if (!story.KnotContainerWithName(knot)) throw new Error(`Unknown scene: ${sceneId}`);
    const vars = story.variablesState;
    const entries = Object.entries(preset ?? {});
    for (const [name, value] of entries) {
      if (!vars.GlobalVariableExistsWithName(name)) {
        throw new Error(`Unknown story variable: ${name}`);
      }
      // Ink variables keep the type of their declared default.
      const current: unknown = vars[name];
      if (typeof current !== typeof value) {
        throw new Error(
          `Wrong type for story variable ${name}: expected ${typeof current}, got ${typeof value}`,
        );
      }
    }
    // Validation passed. Should the engine still throw, restore the previous state and rethrow.
    const before = story.state.ToJson();
    try {
      story.ResetState(); // replaces variablesState: assign on the new one
      const fresh = story.variablesState;
      for (const [name, value] of entries) fresh[name] = value;
      story.ChoosePathString(knot);
      this.held = null;
    } catch (err) {
      story.state.LoadJson(before);
      throw err;
    }
  }

  /**
   * Emits exactly one `line`, or `choices`, or `end` (plus any stage / clue / act events before
   * it), unless an `act` listener calls `hold()`: then it stops right after that act, and the next
   * `advance()` carries on from there (the line's remaining acts, then the line itself).
   */
  advance(): void {
    this.holding = false;
    this.inAdvance = true;
    try {
      if (this.held && this.resume(this.held)) return;
      this.held = null;
      const story = this.story;
      while (story.canContinue) {
        const raw = story.Continue() ?? '';
        const tags = story.currentTags ?? [];
        const stage: Record<string, string> = {};
        let speaker: string | null = null;
        let system = false;
        let clue: string | null = null;
        const acts: ActEvent[] = [];
        for (const tag of tags) {
          const i = tag.indexOf(':');
          const key = (i < 0 ? tag : tag.slice(0, i)).trim();
          const value = i < 0 ? '' : tag.slice(i + 1).trim();
          if (key === 'speaker') speaker = value;
          else if (key === 'system') system = true;
          else if (key === 'clue') clue = value;
          else if (key === 'act') acts.push(parseAct(value));
          else if ((STAGE_KEYS as readonly string[]).includes(key)) stage[key] = value;
        }
        if (Object.keys(stage).length > 0) this.bus.emit({ type: 'stage', ...stage });
        if (clue) this.bus.emit({ type: 'clue', id: clue });
        const text = raw.replace(/\r?\n$/, '');
        const line: Extract<StoryEvent, { type: 'line' }> | null =
          text.trim() === '' ? null : { type: 'line', speaker, text, system };
        if (this.resume({ acts, line })) return;
      }
      if (story.currentChoices.length > 0) {
        this.bus.emit({
          type: 'choices',
          options: story.currentChoices.map((c) => ({ index: c.index, text: c.text })),
        });
      } else {
        this.bus.emit({ type: 'end' });
      }
    } finally {
      this.inAdvance = false;
      this.holding = false;
    }
  }

  /**
   * Called from an `act` listener: stop the current `advance()` right after this act. The next
   * `advance()` resumes there. Does nothing outside an act listener.
   */
  hold(): void {
    if (this.inAdvance) this.holding = true;
  }

  /** Current value of a story variable (throws for an unknown name). */
  variable(name: string): unknown {
    const vars = this.story.variablesState;
    if (!vars.GlobalVariableExistsWithName(name)) throw new Error(`Unknown story variable: ${name}`);
    return vars[name];
  }

  /**
   * Emits a parsed line's acts, then the line. Returns true when `advance()` is done: the line was
   * emitted, or a listener held (the rest is kept in `held`). False: a tag-only line, go on.
   */
  private resume(p: Pending): boolean {
    while (p.acts.length > 0) {
      this.bus.emit(p.acts.shift()!);
      if (this.holding) {
        this.held = p;
        return true;
      }
    }
    this.held = null;
    if (!p.line) return false;
    this.bus.emit(p.line);
    return true;
  }

  choose(index: number): void {
    this.story.ChooseChoiceIndex(index);
  }

  save(): string {
    return this.story.state.ToJson();
  }

  load(json: string): void {
    this.story.state.LoadJson(json);
    this.held = null;
  }
}
