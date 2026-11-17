import type { EventBus } from '../../core/eventBus';
import type { StoryEvent } from '../../story/events';
import type { HeldState, ShownState, StoryRuntime } from '../../story/runtime';
import type { MountedUI, StoryPort } from '../../ui/dialogue';
import type { World } from '../engine/World';
import type { Sarangchae } from '../locations/sarangchae';
import type { MarkId } from '../inspect/marks';
import { LETTER_MARKS } from '../inspect/letterContent';
import type { NotebookView } from '../notebook/NotebookView';
import { abandonTableau, enterTableau, exitTableau } from '../tableau/tableau';
import { createTableau } from '../tableau/moments';
import type { TransitionScreen } from '../tableau/cardScreen';
import {
  availableTableaux,
  confirm,
  emptyNotebook,
  isLedgerShape,
  newlyLocked,
  withAnswer,
  withFound,
  type BlankId,
  type NotebookState,
  type TableauId,
} from '../notebook/notebook';
import { CH1_ACTIONS, Ch1Actions } from './actions';
import type { Ch1Summary } from './ending';
import { controlsHintState, type ControlsHintSink } from './controlsHint';
import { objectiveFor, type ObjectiveSink } from './objective';

/**
 * - arrive: in the yard, walking; no dialogue. Using the cushion sits down and starts the story.
 * - seated_dialogue: seated, the story runs on the player's input (s1_1 …).
 * - inspecting: the letter inspection screen is open; the story is held until it is confirmed.
 * - after_confirm: the story goes on (정언각 puts the letter away, last lines).
 * - leaving: standing, walking; the gate is enabled. Using it ends the chapter.
 * - ended: the chapter-end notice.
 */
export const CH1_PHASES = ['arrive', 'seated_dialogue', 'inspecting', 'after_confirm', 'leaving', 'ended'] as const;
export type Ch1Phase = (typeof CH1_PHASES)[number];

/**
 * Chapter 1's saved state (`Ch1.snapshot`, `Ch1.start(saved)`). Plain JSON.
 * - `story`: the ink state; `held`: where the runtime was held (inspecting, leaving), so the held
 *   act is not run again; `shown`: the line (or choices) on screen, shown again on resume.
 * - `opened`: the reconstructed moments opened so far (the chapter-end screen lists them).
 * A moment open at save time is not saved: the game resumes in the present.
 */
export interface Ch1Save {
  phase: Ch1Phase;
  notebook: NotebookState;
  foundMarks: MarkId[];
  story: string;
  held: HeldState | null;
  shown: ShownState;
  opened: TableauId[];
}

const MARK_IDS: readonly string[] = LETTER_MARKS.map((m) => m.id);
const TABLEAU_IDS: readonly string[] = ['T1', 'T2', 'T3'];

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isMarkList = (x: unknown): x is MarkId[] => Array.isArray(x) && x.every((m) => MARK_IDS.includes(m as string));
const isLine = (x: unknown): boolean =>
  isObj(x) && x.type === 'line' && (x.speaker === null || typeof x.speaker === 'string') && typeof x.text === 'string' && typeof x.system === 'boolean';
const isAct = (x: unknown): boolean =>
  isObj(x) && x.type === 'act' && typeof x.name === 'string' && (x.arg === undefined || typeof x.arg === 'string');

/**
 * Whether `x` has the shape of a `Ch1Save` (a save read back from storage), and holds together:
 * inspecting and leaving are held positions; from after_confirm on the notebook is locked; the
 * traces found are all in the notebook's list.
 */
export function isCh1Save(x: unknown): x is Ch1Save {
  if (!isObj(x)) return false;
  const nb = x.notebook;
  if (!CH1_PHASES.includes(x.phase as Ch1Phase)) return false;
  if (!isObj(nb) || !isMarkList(nb.found) || typeof nb.confirmed !== 'boolean') return false;
  if (!isLedgerShape(nb.answers, nb.locked)) return false;
  if (!isMarkList(x.foundMarks) || typeof x.story !== 'string') return false;
  const held = x.held;
  if (held !== null && !(isObj(held) && Array.isArray(held.acts) && held.acts.every(isAct) && (held.line === null || isLine(held.line)))) return false;
  const shown = x.shown;
  if (shown !== null && !(isLine(shown) || (isObj(shown) && shown.type === 'choices'))) return false;
  if (!Array.isArray(x.opened) || !x.opened.every((t) => TABLEAU_IDS.includes(t as string))) return false;
  const phase = x.phase as Ch1Phase;
  if ((phase === 'inspecting' || phase === 'leaving') && held === null) return false;
  if ((phase === 'after_confirm' || phase === 'leaving' || phase === 'ended') && nb.confirmed !== true) return false;
  return x.foundMarks.every((m) => (nb.found as MarkId[]).includes(m));
}

/**
 * The letter inspection screen (Task 7). `onConfirm` runs when the player confirms; `onFound`
 * once per trace the first time it is found.
 */
export interface InspectionScreen {
  /** `alreadyFound`: traces found before (a resumed save): they count as found, without a flash. */
  open(onConfirm: () => void, onFound?: (id: MarkId) => void, alreadyFound?: ReadonlySet<MarkId>): void;
  close(): void;
}

export interface Ch1Deps {
  world: World;
  loc: Sarangchae;
  runtime: StoryRuntime;
  bus: EventBus<StoryEvent>;
  inspection: InspectionScreen;
  /**
   * The notebook sheet (mounted by the caller). Shown during the inspection to copy traces into
   * the four slots; afterwards a read-only view in the present layer (N or the 수첩 tab).
   */
  notebookView?: NotebookView;
  /** A reconstructed moment is being opened (after the checks; the chapter enters it itself). */
  onOpenTableau?(id: TableauId): void;
  /**
   * The controls line at the bottom of the present layer (see `controlsHintState`): shown in the
   * yard, faded on the walk out, hidden whenever something else has the screen.
   */
  controlsHint?: ControlsHintSink;
  /** The 지금 할 일 line (top left) and the first hint. */
  objective?: ObjectiveSink;
  /** The black card moments are entered and left through (default: instant, no DOM). */
  tableauScreen?: TransitionScreen;
  /** Draw the letter's ink in the moments that show it (false in tests without a 2D canvas). Default true. */
  drawInk?: boolean;
  /** Mounts the dialogue UI on the given story port (the chapter gates the runtime behind it). */
  mountDialogue(story: StoryPort): MountedUI;
  onPhase?(phase: Ch1Phase): void;
  /**
   * Writes a save (e.g. `saveGame`). Called once things settle after a phase change, a found
   * trace, a notebook change, a moment opened or a new line on screen; and at once by `saveNow`.
   */
  persist?(save: Ch1Save): void;
  /** The chapter is over (the gate was used): show the chapter-end screen. */
  onEnded?(summary: Ch1Summary): void;
  /**
   * The story threw while the player moved it on (e.g. a stale ink path), or leaving a moment
   * left the world broken. The chapter has stopped (no more input, no save); show a notice.
   * Without it the error is only logged.
   */
  onStoryError?(err: unknown): void;
}

/**
 * Chapter 1 in the 사랑채: from the yard to the gate. The story only advances on the player's
 * input: a "next" (Space / Enter / a click on the box or, with nothing hovered, on the view), a
 * choice, sitting down, confirming the inspection, using the gate. Time passing never advances it.
 *
 * Ink `act` tags (StoryEvent `act`) it understands:
 * - `look:jeong` / `look:letter`: ease the view to 정언각's face / the letter on the table.
 * - `pour`: 정언각 pours tea, sets the pot down ~2 s later.
 * - `inspect_letter`: holds the story and opens the inspection screen (until confirmed).
 * - `return_letter`: 정언각 puts the letter back in the 문갑 (door opens, closes).
 * - `enable_exit`: holds the story, stands the player up facing the gate, enables the gate.
 * - `chapter_end`: the end (the ink emits it after the gate is used: the gate resumes the story).
 * `sit_prompt` (in the plan's act list) is not used: the chapter starts the story itself when the
 * player sits.
 */
export class Ch1 {
  phase: Ch1Phase = 'arrive';
  readonly actions: Ch1Actions;
  private readonly deps: Ch1Deps;
  private ui: MountedUI | null = null;
  private readonly found = new Set<MarkId>();
  private nb: NotebookState = emptyNotebook();
  private nbPrevMode: 'fp' | 'inspect' = 'fp';
  /** The reconstructed moment open over the present, and what to put back on the way out. */
  private moment: { id: TableauId; uiWasHidden: boolean; leaving: boolean } | null = null;
  private readonly openedSet = new Set<TableauId>();
  private readonly cleanup: (() => void)[] = [];
  /** The gate is resuming the story: hidden system lines may skip through the gated port. */
  private passThrough = false;
  private saveQueued = false;
  /** After a fatal error (`halt`) or `dispose`: no more input to the story, no more saves. */
  private halted = false;
  /** The player has sat down at least once (the controls line only comes back faded). */
  private seatedOnce = false;

  constructor(deps: Ch1Deps) {
    this.deps = deps;
    this.actions = new Ch1Actions(deps.world, deps.loc);
  }

  /** The folded letter on the table. */
  get letter() {
    return this.actions.letter;
  }

  get dialogue(): MountedUI | null {
    return this.ui;
  }

  /** Traces found on the original letter, in the order found (the notebook's list, Task 8). */
  get foundMarks(): ReadonlySet<MarkId> {
    return this.found;
  }

  /** The notebook (found traces, the four slots, the lock): Tasks 9 and 10 read it. */
  get notebook(): NotebookState {
    return this.nb;
  }

  /** The reconstructed moment open over the present (entering, inside or leaving), if any. */
  get tableauOpen(): TableauId | null {
    return this.moment?.id ?? null;
  }

  /** The reconstructed moments opened so far, in order T1 · T2 · T3. */
  get opened(): TableauId[] {
    return [...this.openedSet].sort();
  }

  /** Whether the notebook is open over the present layer (not during the inspection). */
  get notebookOpen(): boolean {
    return !!this.deps.notebookView?.isOpen && this.phase !== 'inspecting';
  }

  /**
   * Mounts the dialogue, puts the player in the yard and waits for them to sit. With `saved`
   * (a `snapshot`, e.g. after a reload) it continues from there instead; a save that does not
   * load starts in the yard.
   */
  start(saved?: Ch1Save | null): void {
    const { world, loc, runtime, bus } = this.deps;
    const story: StoryPort = {
      advance: () => {
        if (this.storyOpen) this.guardStory(() => runtime.advance());
      },
      choose: (index) => {
        if (this.storyOpen) this.guardStory(() => runtime.choose(index));
      },
    };
    this.ui = this.deps.mountDialogue(story);
    this.ui.setHidden(true);
    this.cleanup.push(bus.on((e) => this.onStoryEvent(e)));

    const { cushion, exitGate } = loc;
    const was = { enabled: cushion.enabled, sit: cushion.onUse, exit: exitGate.onUse };
    cushion.enabled = () => this.phase === 'arrive' && world.fp.mode === 'walk';
    cushion.onUse = () => this.sit();
    exitGate.onUse = () => this.leave();
    loc.setExitEnabled(false);
    this.cleanup.push(() => {
      cushion.enabled = was.enabled;
      cushion.onUse = was.sit;
      exitGate.onUse = was.exit;
      loc.setExitEnabled(false);
    });
    const locUpdate = loc.update;
    loc.update = (dt) => {
      locUpdate?.call(loc, dt);
      this.update(dt);
    };
    this.cleanup.push(() => (loc.update = locUpdate));
    world.setClickHandler(() => this.onCanvasClick());
    this.cleanup.push(() => world.setClickHandler(null));

    this.wireNotebook();
    world.setLocation(loc);
    if (!saved || !this.restore(saved)) this.setPhase('arrive');
  }

  /**
   * Puts the chapter back as `s` left it, in the present (a moment open at save time is not
   * reopened). The ink state, the held position and the line on screen come back as they were;
   * no act runs again. False (nothing changed) when the story state does not load.
   */
  private restore(s: Ch1Save): boolean {
    const { world, loc, runtime } = this.deps;
    try {
      runtime.load(s.story);
    } catch (err) {
      console.error('[ch1] the saved story does not load; starting in the yard', err);
      return false;
    }
    runtime.restoreHeld(s.held);
    this.seatedOnce = s.phase !== 'arrive';
    this.nb = { found: [...s.notebook.found], answers: { ...s.notebook.answers }, locked: [...s.notebook.locked], confirmed: s.notebook.confirmed };
    for (const id of s.foundMarks) this.found.add(id);
    for (const id of s.opened) this.openedSet.add(id);
    this.deps.notebookView?.render(this.nb);
    const seatDown = () => {
      world.fp.sit(loc.seat.pos, loc.seat.yaw);
      this.actions.look('sit', 0);
    };
    const putAway = () => {
      this.letter.visible = false;
      world.requestShadowUpdate();
    };
    switch (s.phase) {
      case 'arrive':
        this.setPhase('arrive');
        break;
      case 'seated_dialogue':
      case 'after_confirm':
        seatDown();
        if (s.phase === 'after_confirm') {
          putAway();
          this.deps.notebookView?.setTabEnabled(this.nb.confirmed);
        }
        this.setPhase(s.phase);
        this.ui?.setHidden(false);
        if (s.shown) runtime.replay(s.shown);
        else runtime.advance();
        break;
      case 'inspecting':
        seatDown();
        this.openInspection();
        break;
      case 'leaving':
        seatDown();
        putAway();
        this.standForGate(0);
        this.deps.notebookView?.setTabEnabled(this.nb.confirmed);
        break;
      case 'ended':
        putAway();
        this.end();
        break;
    }
    return true;
  }

  /** The chapter's state as a save (see `Ch1Save`). */
  snapshot(): Ch1Save {
    const { runtime } = this.deps;
    return {
      phase: this.phase,
      notebook: { found: [...this.nb.found], answers: { ...this.nb.answers }, locked: [...this.nb.locked], confirmed: this.nb.confirmed },
      foundMarks: [...this.found],
      story: runtime.save(),
      held: runtime.heldState(),
      shown: runtime.shownState(),
      opened: this.opened,
    };
  }

  /** Writes a save now (`persist`). Never throws. */
  saveNow(): void {
    if (!this.deps.persist || this.halted) return;
    try {
      this.deps.persist(this.snapshot());
    } catch (err) {
      console.warn('[ch1] cannot save', err);
    }
  }

  /** A fatal error: save at once, then stop (no more story input, no more saves). */
  halt(): void {
    this.saveNow();
    this.freeze();
  }

  /** Stops without saving (the page is about to reload, e.g. "처음부터" after the save was cleared). */
  freeze(): void {
    this.halted = true;
    this.syncHint();
  }

  /** Shows, fades or hides the controls line for the state the chapter is in now. */
  private syncHint(): void {
    this.deps.objective?.set(
      objectiveFor({
        phase: this.phase,
        momentOpen: this.moment !== null,
        halted: this.halted,
        fresh: this.nb.found.length === 0 && Object.keys(this.nb.answers).length === 0,
      }),
    );
    const hint = this.deps.controlsHint;
    if (!hint) return;
    hint.set(
      controlsHintState({
        phase: this.phase,
        walking: this.deps.world.fp.mode === 'walk',
        seatedOnce: this.seatedOnce,
        momentOpen: this.moment !== null,
        notebookOpen: !!this.deps.notebookView?.isOpen,
        halted: this.halted,
      }),
    );
  }

  /** Runs a story step from player input; a throw stops the chapter and is reported (`onStoryError`). */
  private guardStory(fn: () => void): void {
    try {
      fn();
    } catch (err) {
      console.error('[ch1] the story failed', err);
      this.stop(err);
    }
  }

  /** The chapter cannot go on: stop (no input, no save) and report it (`onStoryError`). */
  private stop(err: unknown): void {
    if (this.halted) return;
    this.freeze();
    try {
      this.deps.onStoryError?.(err);
    } catch (e) {
      console.error('[ch1] onStoryError failed', e);
    }
  }

  /** Saves once the current input has been handled (several changes in one go save once). */
  private scheduleSave(): void {
    if (!this.deps.persist || this.halted || this.saveQueued) return;
    this.saveQueued = true;
    queueMicrotask(() => {
      this.saveQueued = false;
      this.saveNow();
    });
  }

  private wireNotebook(): void {
    const view = this.deps.notebookView;
    if (!view) return;
    view.onAnswer((id, option) => this.answer(id, option));
    view.onConfirm(() => this.onInspectConfirmed());
    view.onOpenTableau((id) => {
      this.openTableau(id).catch((err) => console.error('[ch1] cannot open the moment', err));
    });
    view.onToggle(() => this.toggleNotebook());
    view.render(this.nb);
    this.cleanup.push(() => {
      this.closeNotebook();
      view.setTabEnabled(false);
    });
  }

  private setNotebook(s: NotebookState): void {
    const changed = s !== this.nb;
    this.nb = s;
    this.deps.notebookView?.render(s);
    if (changed) {
      this.scheduleSave();
      this.syncHint();
    }
  }

  /**
   * Picks an option for a blank (null clears it): while the original is open, and after it is
   * closed until the chapter ends. A batch of three right answers sets in ink (`playLock`).
   */
  answer(id: BlankId, option: string | null): void {
    if (this.halted || this.phase === 'ended' || this.moment) return;
    if (this.phase !== 'inspecting' && this.phase !== 'after_confirm' && this.phase !== 'leaving') return;
    const prev = this.nb;
    const next = withAnswer(prev, id, option);
    this.setNotebook(next);
    this.deps.notebookView?.playLock(newlyLocked(prev, next));
  }

  /**
   * A "장면 열기": enters the reconstructed moment over the present (the 사랑채 stays as it is
   * underneath). Only once the notebook is confirmed, only for a moment its slots open, and only
   * while the conversation after the inspection (or the walk out) is going on. The notebook closes;
   * the dialogue and the 수첩 tab hide until the player leaves the moment.
   */
  async openTableau(id: TableauId): Promise<void> {
    const { world } = this.deps;
    if (this.moment || !this.nb.confirmed || !availableTableaux(this.nb.found).includes(id)) return;
    if (this.phase !== 'after_confirm' && this.phase !== 'leaving') return;
    const location = world.location;
    if (!location) return;
    this.closeNotebook();
    this.deps.notebookView?.setTabEnabled(false);
    this.moment = { id, uiWasHidden: this.ui?.hidden ?? true, leaving: false };
    this.ui?.setHidden(true);
    this.syncHint();
    this.openedSet.add(id);
    this.scheduleSave();
    this.deps.onOpenTableau?.(id);
    const t = createTableau(id, { found: this.nb.found, identified: new Set(), drawInk: this.deps.drawInk });
    try {
      await enterTableau(world, t, { location, fp: world.fp.snapshot() }, {
        screen: this.deps.tableauScreen,
        onLeave: () => {
          this.leaveTableau().catch((err) => this.onLeaveFailed(err));
        },
      });
    } catch (err) {
      this.restoreAfterMoment();
      throw err;
    }
  }

  /** Leaves the moment (walking into its edge, Esc): back to the present exactly as it was. */
  async leaveTableau(): Promise<void> {
    const m = this.moment;
    if (!m || m.leaving) return;
    m.leaving = true;
    try {
      await exitTableau(this.deps.world);
    } finally {
      this.restoreAfterMoment();
    }
  }

  /**
   * Leaving a moment threw. If the present is back anyway (only the black card failed), it is
   * logged and play goes on; if the world is left inside or half way, the chapter stops and the
   * failure notice shows (`onStoryError`), as for a story error.
   */
  private onLeaveFailed(err: unknown): void {
    console.error('[ch1] cannot leave the moment', err);
    const { world, loc } = this.deps;
    if (world.location === loc && world.locationDepth === 0) return;
    this.stop(err);
  }

  private restoreAfterMoment(): void {
    const m = this.moment;
    this.moment = null;
    if (!m) return;
    this.ui?.setHidden(m.uiWasHidden);
    this.deps.notebookView?.setTabEnabled(this.nb.confirmed && this.phase !== 'ended');
    this.syncHint();
  }

  /** N or the tab: opens the confirmed notebook over the present layer, or closes it. */
  toggleNotebook(): void {
    const view = this.deps.notebookView;
    if (!view || this.halted || !this.nb.confirmed || this.moment || this.phase === 'inspecting' || this.phase === 'ended') return;
    if (view.isOpen) this.closeNotebook();
    else this.openNotebook();
  }

  private openNotebook(): void {
    const { world, notebookView: view } = this.deps;
    if (!view || view.isOpen) return;
    // The view stops moving and the pointer is released while the notebook is open.
    this.nbPrevMode = world.inputMode;
    world.setInputMode('inspect');
    view.render(this.nb);
    view.show();
    this.syncHint();
  }

  private closeNotebook(): void {
    const { world, notebookView: view } = this.deps;
    if (!view?.isOpen) return;
    view.hide();
    if (this.nbPrevMode === 'fp' && this.phase !== 'ended') world.setInputMode('fp');
    this.syncHint();
  }

  /** The cushion: sit facing 정언각 and start the story. */
  sit(): void {
    const { world, loc, runtime } = this.deps;
    if (this.phase !== 'arrive' || world.fp.mode !== 'walk') return;
    world.fp.sit(loc.seat.pos, loc.seat.yaw);
    this.seatedOnce = true;
    this.actions.look('sit');
    this.setPhase('seated_dialogue');
    this.guardStory(() => {
      runtime.jumpTo('1-1');
      runtime.advance();
    });
  }

  /**
   * The gate: resume the story (it ends the chapter with `chapter_end`). While it runs, a hidden
   * system line may skip on through the gated port (the dialogue's own "next"); a visible line
   * after `enable_exit` would wait with nobody to answer it, so ch1.ink has none (tested).
   */
  leave(): void {
    if (this.phase !== 'leaving' || this.halted) return;
    this.passThrough = true;
    try {
      this.guardStory(() => this.deps.runtime.advance());
    } finally {
      this.passThrough = false;
    }
    if (this.halted) return;
    if (this.phase === 'leaving') this.end(); // an ink without chapter_end still ends here
  }

  onAct(name: string, arg?: string): void {
    const { runtime } = this.deps;
    switch (name) {
      case 'look':
        if (arg === 'jeong' || arg === 'letter') this.actions.look(arg);
        else console.warn(`[ch1] unknown look target: ${arg}`);
        return;
      case 'pour':
        this.actions.pour();
        return;
      case 'inspect_letter':
        runtime.hold();
        this.openInspection();
        return;
      case 'return_letter':
        this.actions.returnLetter();
        return;
      case 'enable_exit':
        runtime.hold();
        this.standForGate(CH1_ACTIONS.gateLookSeconds);
        return;
      case 'chapter_end':
        // Held for good: the story's own end ("— 끝 —") never shows; the chapter-end screen does.
        runtime.hold();
        this.end();
        return;
      default:
        console.warn(`[ch1] unknown act: ${name}${arg !== undefined ? `:${arg}` : ''}`);
    }
  }

  /**
   * The inspection screen opens (the story is held): the letter is in hand, the notebook beside
   * it. Traces found before (a resumed save) count as found already.
   */
  private openInspection(): void {
    const view = this.deps.notebookView;
    this.setPhase('inspecting');
    this.ui?.setHidden(true);
    this.deps.world.setInputMode('inspect');
    // The investigator holds the letter: the copy on the table is gone until it is put back.
    this.letter.visible = false;
    view?.setTabEnabled(false);
    view?.render(this.nb);
    view?.show();
    this.deps.inspection.open(
      () => this.onInspectConfirmed(),
      (id) => {
        // After the lock the notebook takes no more traces; neither does the found list.
        if (this.halted || this.nb.confirmed) return;
        this.found.add(id);
        this.setNotebook(withFound(this.nb, id));
        this.scheduleSave();
      },
      new Set(this.found),
    );
  }

  /** `enable_exit`: stand up facing the gate, the gate enabled. */
  private standForGate(lookSeconds: number): void {
    const { world, loc } = this.deps;
    this.ui?.setHidden(true);
    world.fp.stand();
    this.actions.look('gate', lookSeconds);
    loc.setExitEnabled(true);
    this.setPhase('leaving');
  }

  /** The inspection was confirmed: close it and let the story go on. */
  onInspectConfirmed(): void {
    // The original goes back whenever the player says so (nothing found is allowed too).
    if (this.phase !== 'inspecting' || this.nb.confirmed) return;
    // The original goes back into the chest: the notebook is locked as it stands.
    this.setNotebook(confirm(this.nb));
    const view = this.deps.notebookView;
    view?.hide();
    view?.setTabEnabled(this.nb.confirmed);
    this.deps.inspection.close();
    this.deps.world.setInputMode('fp');
    this.letter.visible = true;
    this.setPhase('after_confirm');
    this.guardStory(() => this.deps.runtime.advance());
  }

  /** Per-frame: timed actions (run from the location's update). */
  update(dt: number): void {
    this.actions.update(dt);
  }

  /**
   * Takes the chapter down: an open moment is abandoned, an open inspection closed, the dialogue
   * disposed, the cushion and gate handlers put back as they were. Saves nothing more.
   */
  dispose(): void {
    this.halted = true;
    if (this.moment) abandonTableau(this.deps.world);
    this.moment = null;
    if (this.phase === 'inspecting') this.deps.inspection.close();
    for (const off of this.cleanup.splice(0)) off();
    this.ui?.dispose();
    this.ui = null;
    this.actions.dispose();
  }

  /** Player input may advance the story only while a conversation is going on. */
  private get storyOpen(): boolean {
    if (this.halted) return false;
    if (this.passThrough) return true;
    return (this.phase === 'seated_dialogue' || this.phase === 'after_confirm') && !this.notebookOpen && !this.moment;
  }

  private end(): void {
    this.closeNotebook();
    this.deps.notebookView?.setTabEnabled(false);
    this.deps.loc.setExitEnabled(false);
    this.deps.world.setInputMode('inspect'); // pointer free, no crosshair over the end screen
    this.setPhase('ended');
    this.deps.onEnded?.({ notebook: this.nb, opened: this.opened });
  }

  private setPhase(p: Ch1Phase): void {
    this.phase = p;
    this.syncHint();
    this.deps.onPhase?.(p);
    this.scheduleSave();
  }

  private onStoryEvent(e: StoryEvent): void {
    if (e.type === 'act') this.onAct(e.name, e.arg);
    else if (e.type === 'choices') this.deps.world.fp.unlock(); // the player clicks the choices (digits work too)
    if (e.type === 'line' || e.type === 'choices') this.scheduleSave();
  }

  /**
   * A click on the view with nothing hovered. Unlocked, it only grabs the mouse again (the World
   * locks the pointer after this); locked, it is "next" on a waiting line. While choosing, leave
   * the pointer free.
   */
  private onCanvasClick(): boolean {
    if (this.ui?.choosing) return false;
    if (!this.deps.world.fp.locked) return true;
    if (this.storyOpen && this.ui?.waiting) this.ui.advance();
    return true;
  }
}
