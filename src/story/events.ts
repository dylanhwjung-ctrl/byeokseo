export type StoryEvent =
  | { type: 'line'; speaker: string | null; text: string; system: boolean }
  | { type: 'clue'; id: string }
  | { type: 'stage'; bg?: string; cam?: string; light?: string; sfx?: string }
  /**
   * `# act:<name>` / `# act:<name>:<arg>`: something the game does (sit, look, pour, open a screen).
   * Never a visible line of its own; on a content line it comes before that line.
   */
  | { type: 'act'; name: string; arg?: string }
  | { type: 'choices'; options: { index: number; text: string }[] }
  | { type: 'end' };
