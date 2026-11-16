export type Block =
  | { kind: 'narration'; text: string; line: number }
  | { kind: 'dialogue'; speaker: string; text: string; line: number }
  | { kind: 'system'; text: string; line: number } // [시스템: …]
  | { kind: 'clue'; id: string; text: string; line: number } // ⟦K07⟧ …
  | {
      kind: 'conditional';
      condition: string;
      depth: 3 | 4;
      /**
       * Set when written as a standalone `[조건: …]` line (not a ###/#### heading):
       * 'section' = first content under a heading, wraps that whole section;
       * 'block' = wraps exactly the next block (paragraph or one `>` quote block).
       */
      standalone?: 'section' | 'block';
      body: Block[];
      line: number;
    }
  | { kind: 'choiceList'; choices: { text: string; condition?: string; line: number }[] }
  | { kind: 'choiceBranch'; choiceText: string; body: Block[]; line: number }; // ### ▶ …

export interface Scene {
  id: string;
  title: string;
  file: string;
  line: number;
  blocks: Block[];
}
