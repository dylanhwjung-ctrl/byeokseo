export type ChoiceOption = { index: number; text: string };

export class ChoiceList {
  readonly el: HTMLElement;
  private options: ChoiceOption[] = [];
  private onPick: (index: number) => void;

  constructor(onPick: (index: number) => void) {
    this.onPick = onPick;
    this.el = document.createElement('div');
    this.el.className = 'choices';
    this.el.hidden = true;
  }

  get visible(): boolean {
    return !this.el.hidden;
  }

  show(options: ChoiceOption[]): void {
    this.options = options;
    this.el.replaceChildren();
    options.forEach((opt, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice';
      btn.dataset.index = String(opt.index);
      const num = document.createElement('span');
      num.className = 'choice-num';
      num.textContent = `${i + 1}`;
      const label = document.createElement('span');
      label.textContent = opt.text;
      btn.append(num, label);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.pick(i);
      });
      this.el.append(btn);
    });
    this.el.hidden = false;
  }

  hide(): void {
    this.options = [];
    this.el.hidden = true;
    this.el.replaceChildren();
  }

  /** Pick by 0-based position in the displayed list. */
  pick(position: number): void {
    const opt = this.options[position];
    if (!opt) return;
    this.hide();
    this.onPick(opt.index);
  }
}
