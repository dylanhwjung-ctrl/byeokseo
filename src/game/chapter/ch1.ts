import type { EventBus } from '../../core/eventBus';
import type { StoryEvent } from '../../story/events';
import type { StoryRuntime } from '../../story/runtime';
import type { MountedUI, StoryPort } from '../../ui/dialogue';
import type { World } from '../engine/World';
import type { Sarangchae } from '../locations/sarangchae';
import type { MarkId } from '../inspect/marks';
import type { NotebookView } from '../notebook/NotebookView';
import { abandonTableau, enterTableau, exitTableau } from '../tableau/tableau';
import { createTableau } from '../tableau/moments';
import type { TransitionScreen } from '../tableau/cardScreen';
import {
  availableTableaux,
  canConfirm,
  confirm,
  copyToSlot,
  emptyNotebook,
  removeFromSlot,
  withFound,
  type NotebookState,
  type TableauId,
} from '../notebook/notebook';
import { CH1_ACTIONS, Ch1Actions } from './actions';

/**
 * - arrive: in the yard, walking; no dialogue. Using the cushion sits down and starts the story.
 * - seated_dialogue: seated, the story runs on the player's input (s1_1 …).
 * - inspecting: the letter inspection screen is open; the story is held until it is confirmed.
 * - after_confirm: the story goes on (정언각 puts the letter away, last lines).
 * - leaving: standing, walking; the gate is enabled. Using it ends the chapter.
 * - ended: the chapter-end notice.
 */
export type Ch1Phase = 'arrive' | 'seated_dialogue' | 'inspecting' | 'after_confirm' | 'leaving' | 'ended';

/**
 * The letter inspection screen (Task 7). `onConfirm` runs when the player confirms; `onFound`
 * once per trace the first time it is found.
 */
export interface InspectionScreen {
  open(onConfirm: () => void, onFound?: (id: MarkId) => void): void;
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
  /** The black card moments are entered and left through (default: instant, no DOM). */
  tableauScreen?: TransitionScreen;
  /** Draw the letter's ink in the moments that show it (false in tests without a 2D canvas). Default true. */
  drawInk?: boolean;
  /** Mounts the dialogue UI on the given story port (the chapter gates the runtime behind it). */
  mountDialogue(story: StoryPort): MountedUI;
  onPhase?(phase: Ch1Phase): void;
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
  private readonly cleanup: (() => void)[] = [];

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

  /** Whether the notebook is open over the present layer (not during the inspection). */
  get notebookOpen(): boolean {
    return !!this.deps.notebookView?.isOpen && this.phase !== 'inspecting';
  }

  /** Mounts the dialogue, puts the player in the yard and waits for them to sit. */
  start(): void {
    const { world, loc, runtime, bus } = this.deps;
    const story: StoryPort = {
      advance: () => {
        if (this.storyOpen) runtime.advance();
      },
      choose: (index) => {
        if (this.storyOpen) runtime.choose(index);
      },
    };
    this.ui = this.deps.mountDialogue(story);
    this.ui.setHidden(true);
    this.cleanup.push(bus.on((e) => this.onStoryEvent(e)));

    loc.cushion.enabled = () => this.phase === 'arrive' && world.fp.mode === 'walk';
    loc.cushion.onUse = () => this.sit();
    loc.exitGate.onUse = () => this.leave();
    loc.setExitEnabled(false);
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
    this.setPhase('arrive');
  }

  private wireNotebook(): void {
    const view = this.deps.notebookView;
    if (!view) return;
    view.onCopy((id) => this.copyTrace(id));
    view.onRemove((i) => this.clearSlot(i));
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
    this.nb = s;
    this.deps.notebookView?.render(s);
  }

  /** Copies a found trace into the first empty slot (the notebook's "옮겨 적기"). */
  copyTrace(id: MarkId): void {
    this.setNotebook(copyToSlot(this.nb, id));
  }

  /** Clears a slot (the notebook's "지우기"). */
  clearSlot(index: number): void {
    this.setNotebook(removeFromSlot(this.nb, index));
  }

  /**
   * A "장면 열기": enters the reconstructed moment over the present (the 사랑채 stays as it is
   * underneath). Only once the notebook is confirmed, only for a moment its slots open, and only
   * while the conversation after the inspection (or the walk out) is going on. The notebook closes;
   * the dialogue and the 수첩 tab hide until the player leaves the moment.
   */
  async openTableau(id: TableauId): Promise<void> {
    const { world } = this.deps;
    if (this.moment || !this.nb.confirmed || !availableTableaux(this.nb).includes(id)) return;
    if (this.phase !== 'after_confirm' && this.phase !== 'leaving') return;
    const location = world.location;
    if (!location) return;
    this.closeNotebook();
    this.deps.notebookView?.setTabEnabled(false);
    this.moment = { id, uiWasHidden: this.ui?.hidden ?? true, leaving: false };
    this.ui?.setHidden(true);
    this.deps.onOpenTableau?.(id);
    const t = createTableau(id, { slots: this.nb.slots, identified: new Set(), drawInk: this.deps.drawInk });
    try {
      await enterTableau(world, t, { location, fp: world.fp.snapshot() }, {
        screen: this.deps.tableauScreen,
        onLeave: () => void this.leaveTableau(),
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

  private restoreAfterMoment(): void {
    const m = this.moment;
    this.moment = null;
    if (!m) return;
    this.ui?.setHidden(m.uiWasHidden);
    this.deps.notebookView?.setTabEnabled(this.nb.confirmed && this.phase !== 'ended');
  }

  /** N or the tab: opens the confirmed notebook over the present layer, or closes it. */
  toggleNotebook(): void {
    const view = this.deps.notebookView;
    if (!view || !this.nb.confirmed || this.moment || this.phase === 'inspecting' || this.phase === 'ended') return;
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
  }

  private closeNotebook(): void {
    const { world, notebookView: view } = this.deps;
    if (!view?.isOpen) return;
    view.hide();
    if (this.nbPrevMode === 'fp' && this.phase !== 'ended') world.setInputMode('fp');
  }

  /** The cushion: sit facing 정언각 and start the story. */
  sit(): void {
    const { world, loc, runtime } = this.deps;
    if (this.phase !== 'arrive' || world.fp.mode !== 'walk') return;
    world.fp.sit(loc.seat.pos, loc.seat.yaw);
    this.actions.look('sit');
    this.setPhase('seated_dialogue');
    runtime.jumpTo('1-1');
    runtime.advance();
  }

  /** The gate: resume the story (it ends the chapter with `chapter_end`). */
  leave(): void {
    if (this.phase !== 'leaving') return;
    this.deps.runtime.advance();
    if (this.phase === 'leaving') this.end(); // an ink without chapter_end still ends here
  }

  onAct(name: string, arg?: string): void {
    const { world, loc, runtime } = this.deps;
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
        this.setPhase('inspecting');
        this.ui?.setHidden(true);
        world.setInputMode('inspect');
        // The investigator holds the letter: the copy on the table is gone until it is put back.
        this.letter.visible = false;
        this.deps.notebookView?.setTabEnabled(false);
        this.setNotebook(this.nb);
        this.deps.notebookView?.show();
        this.deps.inspection.open(
          () => this.onInspectConfirmed(),
          (id) => {
            this.found.add(id);
            this.setNotebook(withFound(this.nb, id));
          },
        );
        return;
      case 'return_letter':
        this.actions.returnLetter();
        return;
      case 'enable_exit':
        runtime.hold();
        this.ui?.setHidden(true);
        world.fp.stand();
        this.actions.look('gate', CH1_ACTIONS.gateLookSeconds);
        loc.setExitEnabled(true);
        this.setPhase('leaving');
        return;
      case 'chapter_end':
        this.end();
        return;
      default:
        console.warn(`[ch1] unknown act: ${name}${arg !== undefined ? `:${arg}` : ''}`);
    }
  }

  /** The inspection was confirmed: close it and let the story go on. */
  onInspectConfirmed(): void {
    // Structural lock: the letter goes back only with all four slots filled.
    if (this.phase !== 'inspecting' || !canConfirm(this.nb)) return;
    // The original goes back into the chest: the notebook is locked as it stands.
    this.setNotebook(confirm(this.nb));
    const view = this.deps.notebookView;
    view?.hide();
    view?.setTabEnabled(this.nb.confirmed);
    this.deps.inspection.close();
    this.deps.world.setInputMode('fp');
    this.letter.visible = true;
    this.setPhase('after_confirm');
    this.deps.runtime.advance();
  }

  /** Per-frame: timed actions (run from the location's update). */
  update(dt: number): void {
    this.actions.update(dt);
  }

  dispose(): void {
    if (this.moment) abandonTableau(this.deps.world);
    this.moment = null;
    for (const off of this.cleanup.splice(0)) off();
    this.actions.dispose();
  }

  /** Player input may advance the story only while a conversation is going on. */
  private get storyOpen(): boolean {
    return (this.phase === 'seated_dialogue' || this.phase === 'after_confirm') && !this.notebookOpen && !this.moment;
  }

  private end(): void {
    this.closeNotebook();
    this.deps.notebookView?.setTabEnabled(false);
    this.deps.loc.setExitEnabled(false);
    this.deps.world.setInputMode('inspect'); // pointer free, no crosshair over the end notice
    this.setPhase('ended');
  }

  private setPhase(p: Ch1Phase): void {
    this.phase = p;
    this.deps.onPhase?.(p);
  }

  private onStoryEvent(e: StoryEvent): void {
    if (e.type === 'act') this.onAct(e.name, e.arg);
    else if (e.type === 'choices') this.deps.world.fp.unlock(); // the player clicks the choices (digits work too)
  }

  /** A click on the view with nothing hovered: "next" on a waiting line. While choosing, leave the pointer free. */
  private onCanvasClick(): boolean {
    if (this.ui?.choosing) return false;
    if (this.storyOpen && this.ui?.waiting) this.ui.advance();
    return true;
  }
}
