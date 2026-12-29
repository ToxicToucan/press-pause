/** Whether a hold began with the right button of a mouse. A PC opens a menu with that, and at once. */

let clickedAt = 0;

if (typeof document !== 'undefined') {
  document.addEventListener('contextmenu', () => void (clickedAt = Date.now()), true);
}

/** The hold is told right after the click, in the same moment. */
export const isRightClick = (): boolean => Date.now() - clickedAt < 50;
