export type StageState = { bg?: string; cam?: string; light?: string };

export type CharacterSlot = { id: string; portrait: string; slot: 'left' | 'center' | 'right' };

export interface Renderer {
  mount(canvasHost: HTMLElement): Promise<void>;
  /** Resolves when the camera move has finished. */
  applyStage(e: StageState): Promise<void>;
  setCharacters(chars: CharacterSlot[]): void;
  dispose(): void;
  /** Fatal errors such as WebGL context loss. */
  onFatal(cb: (err: Error) => void): void;
}
