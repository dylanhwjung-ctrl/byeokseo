export type StoryEvent =
  | { type: 'line'; speaker: string | null; text: string; system: boolean }
  | { type: 'clue'; id: string }
  | { type: 'stage'; bg?: string; cam?: string; light?: string; sfx?: string }
  | { type: 'choices'; options: { index: number; text: string }[] }
  | { type: 'end' };
