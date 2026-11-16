import type { InspectionScreen } from '../game/chapter/ch1';

/**
 * Stand-in for the letter inspection screen (Task 7 replaces it): an ink overlay with a paper
 * card and a "확정" button that confirms. Enter / Space on the focused button confirm too.
 */
export function createInspectPlaceholder(root: HTMLElement): InspectionScreen {
  let overlay: HTMLDivElement | null = null;
  return {
    open(onConfirm) {
      this.close();
      overlay = document.createElement('div');
      overlay.className = 'inspect-placeholder';
      const card = document.createElement('div');
      card.className = 'inspect-card';
      const title = document.createElement('p');
      title.className = 'inspect-title';
      title.textContent = '[임시] 원본 감식';
      const note = document.createElement('p');
      note.className = 'inspect-note';
      note.textContent = '감식 화면 자리표시';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'inspect-confirm';
      button.textContent = '확정';
      button.addEventListener('click', () => onConfirm());
      card.append(title, note, button);
      overlay.append(card);
      root.append(overlay);
      button.focus();
    },
    close() {
      overlay?.remove();
      overlay = null;
    },
  };
}
