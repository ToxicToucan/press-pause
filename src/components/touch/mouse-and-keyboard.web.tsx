/**
 * What a mouse and a keyboard can do, on a PC and in the browser preview: shortcuts, pulling a row
 * sideways, and scrollbars in the colors of the theme. The bundler picks it because of `.web` in its name.
 */

import { router } from 'expo-router';
import { useEffect } from 'react';

import { desktop } from '@/config/desktop';
import { findShortcut, isBrowserKey, type Shortcut } from '@/domain/app/shortcuts';
import { usePlayerOn } from '@/state/preferences';
import { runShortcut } from '@/state/shortcuts';
import { borderWidth, useTheme, type Theme } from '@/theme';

import { boxHoldMs } from './motion';

const isTyping = (target: EventTarget | null) =>
  target instanceof Element && target.closest('input, textarea, [contenteditable="true"]') !== null;

/** A menu or a list to pick from closes by itself with Escape, and the page under it has to stay. */
const hasMenu = () => document.querySelector('[aria-modal="true"]') !== null;

/** Whether it did something. */
function press(shortcut: Shortcut, hasPlayer: boolean): boolean {
  if ('page' in shortcut) {
    if (hasMenu() || (shortcut.page === '/player' && !hasPlayer)) return false;
    // Twice would put the same page on top of itself.
    if (location.pathname !== shortcut.page) router.navigate(shortcut.page as '/');
    return true;
  }
  if (shortcut.does === 'full') {
    void desktop?.ask('window_fill').catch(() => undefined);
    return true;
  }
  return !hasMenu() && runShortcut(shortcut.does);
}

/** The keys and side buttons for the whole window. What each key does is in `shortcuts.ts`. */
function useKeys() {
  const hasPlayer = usePlayerOn();
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      // Letters that are being put together, such as Japanese ones, use the same keys.
      if (event.defaultPrevented || event.isComposing) return;
      const shortcut = findShortcut(event);
      const isUndoOfWords =
        shortcut && 'does' in shortcut && shortcut.does === 'undo' && isTyping(event.target);
      const isDone = shortcut && !isUndoOfWords && press(shortcut, hasPlayer);
      if (isDone || (desktop && isBrowserKey(event))) event.preventDefault();
    };
    // The buttons at the side of a mouse.
    const side = (event: MouseEvent) => {
      if (event.button !== 3 && event.button !== 4) return;
      event.preventDefault();
      if (event.type === 'mouseup' && event.button === 3 && !hasMenu()) runShortcut('back');
    };
    const menu = (event: MouseEvent) => {
      // The browser's own menu is about web pages. In words it has Copy and Paste.
      const hasWords = (getSelection()?.toString() ?? '') !== '';
      if (desktop && !isTyping(event.target) && !hasWords) event.preventDefault();
    };
    // First, because a text box keeps its keys to itself.
    window.addEventListener('keydown', listen, true);
    // A browser would carry a copy of a picture along.
    const carry = (event: DragEvent) => !isTyping(event.target) && event.preventDefault();
    window.addEventListener('dragstart', carry);
    window.addEventListener('mousedown', side);
    window.addEventListener('mouseup', side);
    window.addEventListener('contextmenu', menu);
    return () => {
      window.removeEventListener('keydown', listen, true);
      window.removeEventListener('dragstart', carry);
      window.removeEventListener('mousedown', side);
      window.removeEventListener('mouseup', side);
      window.removeEventListener('contextmenu', menu);
    };
  }, [hasPlayer]);
}

/** A row that goes on past its edge. */
function rowOf(target: EventTarget | null): Element | null {
  for (let one = target instanceof Element ? target : null; one; one = one.parentElement) {
    if (one.scrollWidth > one.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(one).overflowX))
      return one;
  }
  return null;
}

/** Farther than a hand moves in a click. */
const pullsAt = 5;
/** What is left of the speed after each picture on the screen. */
const slows = 0.94;

/** A finger pulls a row sideways, and so does a mouse. Held for longer first, it picks up what is under it. */
function usePulling() {
  useEffect(() => {
    let pull: { row: Element; x: number; y: number; at: number; from: number; isOn: boolean } | null = null;
    let last = { x: 0, at: 0, speed: 0 };
    let gliding = 0;
    // Lets the mouse pull a row sideways, as a finger would. It only starts after a few points, and not
    // when the player waited, since that is how a box is picked up.
    const down = (event: MouseEvent) => {
      cancelAnimationFrame(gliding);
      const row = event.button === 0 && !isTyping(event.target) && rowOf(event.target);
      const { clientX: x, clientY: y } = event;
      pull = row ? { row, x, y, at: event.timeStamp, from: row.scrollLeft, isOn: false } : null;
      last = { x, at: event.timeStamp, speed: 0 };
    };
    const move = (event: MouseEvent) => {
      if (!pull) return;
      const { clientX: x, clientY: y, timeStamp: at } = event;
      if (!pull.isOn) {
        const [across, along] = [Math.abs(x - pull.x), Math.abs(y - pull.y)];
        if (Math.max(across, along) < pullsAt) return;
        if (along > across || at - pull.at > boxHoldMs) {
          pull = null;
          return;
        }
        pull.isOn = true;
      }
      pull.row.scrollLeft = pull.from - (x - pull.x);
      const speed = (x - last.x) / Math.max(1, at - last.at);
      last = { x, at, speed: last.speed * 0.5 + speed * 0.5 };
      event.preventDefault();
    };
    const up = (event: MouseEvent) => {
      const done = pull;
      pull = null;
      if (!done?.isOn) return;
      // It was no click on what is under it.
      const swallow = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }));
      if (event.timeStamp - last.at > 60 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      // Let go while moving, the row glides on and gets slower.
      let speed = last.speed * 16;
      const glide = () => {
        speed *= slows;
        if (Math.abs(speed) < 0.4) return;
        done.row.scrollLeft -= speed;
        gliding = requestAnimationFrame(glide);
      };
      glide();
    };
    window.addEventListener('mousedown', down, true);
    window.addEventListener('mousemove', move, true);
    window.addEventListener('mouseup', up, true);
    return () => {
      cancelAnimationFrame(gliding);
      window.removeEventListener('mousedown', down, true);
      window.removeEventListener('mousemove', move, true);
      window.removeEventListener('mouseup', up, true);
    };
  }, []);
}

/** Square like everything else, and nothing the mouse passes over by accident gets selected. */
const looksOf = ({ colors }: Theme) => `
  body { user-select: none; -webkit-user-select: none; }
  input, textarea, [contenteditable="true"] { user-select: text; -webkit-user-select: text; }
  img { -webkit-user-drag: none; }
  ::-webkit-scrollbar { width: 14px; height: 14px; }
  ::-webkit-scrollbar-track { background: ${colors.background}; }
  ::-webkit-scrollbar-thumb { background: ${colors.surfaceRaised}; border: ${borderWidth}px solid ${colors.line}; }
  ::-webkit-scrollbar-thumb:hover { background: ${colors.accent}; }
  ::-webkit-scrollbar-corner { background: ${colors.background}; }
  :focus-visible { outline: 2px solid ${colors.accent}; outline-offset: 2px; }
  input:focus-visible, textarea:focus-visible { outline-offset: -2px; }
`;

/** Everything the PC and the browser need for a mouse and a keyboard, in one place at the top of the app. */
export function MouseAndKeyboard() {
  useKeys();
  usePulling();
  const theme = useTheme();
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = looksOf(theme);
    document.head.append(style);
    return () => style.remove();
  }, [theme]);
  return null;
}
