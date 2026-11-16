/**
 * A small warning strip at the top of the screen, for the presenter (e.g. a typo in `?preset=`).
 * Click to dismiss; disappears on its own after `ms` (0 = stays).
 */
export function showBanner(root: HTMLElement, text: string, ms = 10_000): HTMLElement {
  const el = document.createElement('div');
  el.className = 'warn-banner';
  el.setAttribute('role', 'alert');
  el.textContent = text;
  const remove = () => {
    clearTimeout(timer);
    el.remove();
  };
  const timer = ms > 0 ? setTimeout(remove, ms) : undefined;
  el.addEventListener('click', remove);
  root.append(el);
  return el;
}
