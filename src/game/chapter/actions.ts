import * as THREE from 'three';
import type { World } from '../engine/World';
import { SARANGCHAE, type Sarangchae } from '../locations/sarangchae';

/** Chapter 1 action timing (seconds) and look tuning. */
export const CH1_ACTIONS = {
  /** View ease for `look` acts and sitting down. */
  lookSeconds: 0.8,
  /** Turning toward the gate after standing up. */
  gateLookSeconds: 1.2,
  /** 정언각 holds the pot over the guest cup this long, then sets it down. */
  pourHold: 2,
  /** return_letter: the 문갑 door opens, stays open (the letter goes in), closes. */
  doorOpen: 1,
  doorHold: 1,
  doorClose: 1,
  /** Face target: this far above the head joint. */
  faceAbove: 0.08,
  /**
   * Sitting: aim this far from the face toward the letter (0 = face, 1 = letter). 0.7 is a pitch
   * of about −22°: the face near the top and the table (and the pour) above the dialogue box,
   * which covers the bottom quarter of the view.
   */
  sitBlend: 0.7,
  /** Gate target height (the brass rings). */
  gateY: 1.2,
} as const;

export type LookTarget = 'jeong' | 'letter' | 'sit' | 'gate';

type Step = { at: number; dur: number; fn: (u: number) => void };

/** A sequence of timed steps on its own clock. Each step's `fn` gets 0..1 and is always called with 1 at its end. */
class Track {
  private t = 0;
  private steps: Step[];
  constructor(steps: Step[]) {
    this.steps = steps.slice().sort((a, b) => a.at - b.at);
  }
  get done(): boolean {
    return this.steps.length === 0;
  }
  update(dt: number): void {
    this.t += dt;
    this.steps = this.steps.filter((s) => {
      if (this.t < s.at) return true;
      const u = s.dur > 0 ? Math.min(1, (this.t - s.at) / s.dur) : 1;
      s.fn(u);
      return u < 1;
    });
  }
  /** Runs every remaining step to its end (u = 1), in order. */
  finish(): void {
    for (const s of this.steps) s.fn(1);
    this.steps = [];
  }
}

const smooth = (u: number) => u * u * (3 - 2 * u);

/**
 * What chapter 1's `act` tags do in the 사랑채: view eases, 정언각 pouring tea, the letter on the
 * table and its return to the 문갑. Timed motions run in `update(dt)` (the chapter calls it every
 * frame). Shadow casters move only through `setJeongPose` / `setMungapOpen` (both mark the static
 * shadow map dirty) or with `world.requestShadowUpdate()`.
 */
export class Ch1Actions {
  /** The folded letter (원본) on the table. Placeholder prop until the inspection screen (Task 7). */
  readonly letter: THREE.Mesh;
  private readonly world: World;
  private readonly loc: Sarangchae;
  private pourTrack: Track | null = null;
  private letterTrack: Track | null = null;

  constructor(world: World, loc: Sarangchae) {
    this.world = world;
    this.loc = loc;
    const g = new THREE.BoxGeometry(0.15, 0.008, 0.21);
    g.translate(0, 0.004, 0);
    this.letter = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: new THREE.Color(0.92, 0.92, 0.92) }));
    this.letter.name = 'letter';
    this.letter.rotation.y = 8 * (Math.PI / 180);
    this.letter.receiveShadow = true;
    loc.letterAnchor.add(this.letter);
  }

  /** World point for a look target. */
  target(which: LookTarget): THREE.Vector3 {
    const loc = this.loc;
    loc.jeong.root.updateMatrixWorld(true);
    const face = () => loc.jeong.joints.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, CH1_ACTIONS.faceAbove, 0));
    const letter = () => loc.letterAnchor.getWorldPosition(new THREE.Vector3());
    switch (which) {
      case 'jeong':
        return face();
      case 'letter':
        return letter();
      case 'sit':
        return face().lerp(letter(), CH1_ACTIONS.sitBlend);
      case 'gate':
        return new THREE.Vector3(0, CH1_ACTIONS.gateY, SARANGCHAE.yard.gateZ);
    }
  }

  look(which: LookTarget, seconds: number = CH1_ACTIONS.lookSeconds): void {
    this.world.fp.lookToward(this.target(which), seconds);
  }

  /** 정언각 pours into the guest cup, then sets the pot down after `pourHold` seconds. */
  pour(): void {
    this.pourTrack?.finish();
    this.loc.setJeongPose('pouringTea');
    this.pourTrack = new Track([{ at: CH1_ACTIONS.pourHold, dur: 0, fn: () => this.loc.setJeongPose('seatedTea') }]);
  }

  /** 정언각 puts the letter away: the 문갑 door opens, the letter goes in, the door closes. */
  returnLetter(): void {
    this.letterTrack?.finish();
    const { doorOpen, doorHold, doorClose } = CH1_ACTIONS;
    this.letterTrack = new Track([
      { at: 0, dur: doorOpen, fn: (u) => this.loc.setMungapOpen(smooth(u)) },
      {
        at: doorOpen,
        dur: 0,
        fn: () => {
          this.letter.visible = false;
          this.world.requestShadowUpdate();
        },
      },
      { at: doorOpen + doorHold, dur: doorClose, fn: (u) => this.loc.setMungapOpen(1 - smooth(u)) },
    ]);
  }

  update(dt: number): void {
    for (const track of [this.pourTrack, this.letterTrack]) track?.update(dt);
    if (this.pourTrack?.done) this.pourTrack = null;
    if (this.letterTrack?.done) this.letterTrack = null;
  }

  dispose(): void {
    this.pourTrack = this.letterTrack = null;
    this.letter.removeFromParent();
    this.letter.geometry.dispose();
    (this.letter.material as THREE.Material).dispose();
  }
}
