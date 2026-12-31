/**
 * Going back and forth through what was done on Home. Everything there that offers Undo is remembered, so
 * nothing can forget to be a step. The two buttons are beside the names of the bookcases.
 */

import {
  createContext,
  use,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type PropsWithChildren,
} from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Listeners } from '@/domain/basics/listeners';
import { TabGlyph } from '@/components/tabs/tab-box';
import { HearsOffers, lookBeforeUndo, useUndo, type OfferUndo } from '@/components/ui/undo';
import { buzz } from '@/state/haptics';
import { useShortcut } from '@/state/shortcuts';
import { borderWidth, useTheme } from '@/theme';

type Step = {
  words: string;
  undo: () => Promise<unknown>;
  again?: () => unknown;
  key?: string;
  /** The bookcase that was open. */
  where: string;
};
type Place = { where: string; visit: (where: string) => void };

/** Enough for one evening of tidying up. */
const mostSteps = 30;
/** Screens have read the journal again within this time, and doing something again is saved by then. */
const settlesMs = 1500;

/** What was done on Home, and what was taken back. */
export class Steps {
  private done: Step[] = [];
  private undone: Step[] = [];
  private listeners = new Listeners();
  private shown = { undo: null as string | null, redo: null as string | null };
  private offerOutside: OfferUndo = () => undefined;
  private place: Place = { where: 'all', visit: () => undefined };
  private stamp: string | null = null;
  /** When something here changed the journal last. */
  private ownAt = 0;
  private isBusy = false;
  /** Set while something is done again, until its offer comes. Nothing else goes back or forth meanwhile. */
  private again: ReturnType<typeof setTimeout> | null = null;
  private forgets: ReturnType<typeof setTimeout> | undefined;

  subscribe = this.listeners.add;
  /** What each button would do, in words. Null when there is nothing. */
  get = () => this.shown;
  /** Tells the two buttons what they would do now, but only when that changed. */
  private tell() {
    const [undo, redo] = [this.done.at(-1)?.words ?? null, this.undone.at(-1)?.words ?? null];
    if (undo === this.shown.undo && redo === this.shown.redo) return;
    this.shown = { undo, redo };
    this.listeners.tell();
  }
  setOffer(offer: OfferUndo) {
    this.offerOutside = offer;
  }
  setPlace(place: Place) {
    this.place = place;
  }
  /** What Home shows, as text. When it changed by something from elsewhere, older steps don't fit any more. */
  saw(stamp: string) {
    const isNew = this.stamp !== null && this.stamp !== stamp;
    this.stamp = stamp;
    if (!isNew || this.isBusy || Date.now() - this.ownAt < settlesMs) return;
    // What was done here is saved first and offered right after.
    clearTimeout(this.forgets);
    this.forgets = setTimeout(() => {
      this.done = [];
      this.undone = [];
      this.tell();
    }, settlesMs);
  }
  private own() {
    this.ownAt = Date.now();
    clearTimeout(this.forgets);
  }
  /** Every offer on Home comes through here on its way to the message. */
  offer: OfferUndo = (message, undo, more) => {
    const about = typeof more === 'string' ? { label: more } : (more ?? {});
    if ((about.label ?? 'Undo') !== 'Undo') return this.offerOutside(message, undo, more);
    this.own();
    const { again, key } = about;
    const step: Step = { words: message, undo, again, key, where: this.place.where };
    const last = this.done.at(-1);
    this.done = [...(key && last?.key === key ? this.done.slice(0, -1) : this.done), step].slice(-mostSteps);
    if (this.again === null) this.undone = [];
    this.isDoneAgain();
    this.tell();
    this.offerOutside(message, async () => (this.done.at(-1) === step ? this.back() : undo()), about);
  };
  private isDoneAgain = () => {
    if (this.again !== null) clearTimeout(this.again);
    this.again = null;
  };
  private goTo({ where }: Step) {
    if (where !== this.place.where) this.place.visit(where);
  }
  back = async () => {
    const step = this.done.at(-1);
    if (!step || this.isBusy || this.again !== null) return;
    this.isBusy = true;
    lookBeforeUndo();
    this.goTo(step);
    try {
      await step.undo();
      this.done = this.done.filter((one) => one !== step);
      this.undone = step.again ? [...this.undone, step] : [];
      if (step.again) this.offerOutside(`Undid: ${step.words}`, this.forward, 'Redo');
    } catch {
      this.offerOutside("That didn't work", this.back, 'Try again');
    }
    this.isBusy = false;
    this.own();
    this.tell();
  };
  forward = async () => {
    const step = this.undone.at(-1);
    if (!step || this.isBusy || this.again !== null) return;
    this.own();
    this.undone = this.undone.slice(0, -1);
    this.again = setTimeout(this.isDoneAgain, settlesMs);
    lookBeforeUndo();
    this.goTo(step);
    this.tell();
    try {
      await step.again?.();
    } catch {
      this.isDoneAgain();
      this.undone = [...this.undone, step];
      this.tell();
      this.offerOutside("That didn't work", this.forward, 'Try again');
    }
  };
  stop = () => {
    clearTimeout(this.forgets);
    this.isDoneAgain();
  };
}

const StepsContext = createContext<Steps | null>(null);

/** Around Home. */
export function HomeHistory({ children }: PropsWithChildren) {
  const offer = useUndo();
  const [steps] = useState(() => new Steps());
  useLayoutEffect(() => steps.setOffer(offer), [steps, offer]);
  useEffect(() => steps.stop, [steps]);
  return (
    <StepsContext value={steps}>
      <HearsOffers value={steps.offer}>{children}</HearsOffers>
    </StepsContext>
  );
}

/** Tells it which bookcase is open and what Home shows. */
export function useHomeSteps(where: string, visit: (where: string) => void, stamp: string | null) {
  const steps = use(StepsContext);
  useLayoutEffect(() => steps?.setPlace({ where, visit }));
  useEffect(() => {
    if (stamp !== null) steps?.saw(stamp);
  }, [steps, stamp]);
}

const nothing = { undo: null, redo: null };
const never = () => () => undefined;

/** Undo and Redo. Each is only there while there is something for it. */
export function StepButtons({ isApart }: { isApart?: boolean }) {
  const { colors } = useTheme();
  const steps = use(StepsContext);
  const { undo, redo } = useSyncExternalStore(steps?.subscribe ?? never, steps?.get ?? (() => nothing));
  useShortcut('undo', undo !== null && steps ? () => void steps.back() : null);
  if (!steps || (undo === null && redo === null)) return null;
  const button = (icon: 'undo' | 'redo', name: string, words: string | null, go: () => Promise<void>) =>
    words !== null && (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}: ${words}`}
        accessibilityShowsLargeContentViewer
        accessibilityLargeContentTitle={name}
        onPress={() => {
          buzz('tick');
          void go();
        }}
        style={({ pressed }) => [
          styles.button,
          isApart && styles.apart,
          { borderColor: colors.line, backgroundColor: colors.surfaceRaised },
          pressed && styles.pressed,
        ]}>
        <TabGlyph name={icon} color={colors.onSurfaceRaised} />
      </Pressable>
    );
  return (
    <View style={styles.row}>
      {button('undo', 'Undo', undo, steps.back)}
      {button('redo', 'Redo', redo, steps.forward)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  button: {
    width: 46,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: borderWidth,
  },
  apart: { borderWidth },
  pressed: { opacity: 0.6 },
});
