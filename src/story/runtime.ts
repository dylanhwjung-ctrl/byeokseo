import { Story } from 'inkjs';
import type { EventBus } from '../core/eventBus';
import type { StoryEvent } from './events';
import { knotName } from './knotName';

export type PresetValue = string | number | boolean;

const STAGE_KEYS = ['bg', 'cam', 'light', 'sfx'] as const;

export class StoryRuntime {
  private story: Story;
  private bus: EventBus<StoryEvent>;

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
    } catch (err) {
      story.state.LoadJson(before);
      throw err;
    }
  }

  /** Emits exactly one `line`, or `choices`, or `end` (plus any stage/clue events before it). */
  advance(): void {
    const story = this.story;
    while (story.canContinue) {
      const raw = story.Continue() ?? '';
      const tags = story.currentTags ?? [];
      const stage: Record<string, string> = {};
      let speaker: string | null = null;
      let system = false;
      let clue: string | null = null;
      for (const tag of tags) {
        const i = tag.indexOf(':');
        const key = (i < 0 ? tag : tag.slice(0, i)).trim();
        const value = i < 0 ? '' : tag.slice(i + 1).trim();
        if (key === 'speaker') speaker = value;
        else if (key === 'system') system = true;
        else if (key === 'clue') clue = value;
        else if ((STAGE_KEYS as readonly string[]).includes(key)) stage[key] = value;
      }
      if (Object.keys(stage).length > 0) this.bus.emit({ type: 'stage', ...stage });
      if (clue) this.bus.emit({ type: 'clue', id: clue });
      const text = raw.replace(/\r?\n$/, '');
      if (text.trim() === '') continue; // tag-only / empty line: stage-only event
      this.bus.emit({ type: 'line', speaker, text, system });
      return;
    }
    if (story.currentChoices.length > 0) {
      this.bus.emit({
        type: 'choices',
        options: story.currentChoices.map((c) => ({ index: c.index, text: c.text })),
      });
    } else {
      this.bus.emit({ type: 'end' });
    }
  }

  choose(index: number): void {
    this.story.ChooseChoiceIndex(index);
  }

  save(): string {
    return this.story.state.ToJson();
  }

  load(json: string): void {
    this.story.state.LoadJson(json);
  }
}
