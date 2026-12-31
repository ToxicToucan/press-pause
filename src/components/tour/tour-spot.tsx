/** Which step the tour is at, and the spot on the page it talks about. */

import {
  createContext,
  use,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';

import { tourTabs, type TourStep } from '@/domain/app/tour';
import { isMotionReduced } from '@/state/haptics';
import { useTheme } from '@/theme';

export type Tour = {
  step: TourStep;
  gameId: string;
  /** Where it began. From the game's own page it skips the Library. */
  first: TourStep;
  /** The tour put the made-up game there, so stopping early takes it away again. */
  added: boolean;
};

export const TourContext = createContext<{ tour: Tour | null; setTour: (tour: Tour | null) => void }>({
  tour: null,
  setTour: () => undefined,
});

/** Holds where the tour is. It isn't saved, so closing the app ends it. */
export function TourProvider({ children }: PropsWithChildren) {
  const [tour, setTour] = useState<Tour | null>(null);
  const value = useMemo(() => ({ tour, setTour }), [tour]);
  return <TourContext value={value}>{children}</TourContext>;
}

/** The tab the tour is talking about on this game's page, and the step, which changes when it moves on. */
export function useTourTab(gameId: string) {
  const { tour } = use(TourContext);
  if (tour?.gameId !== gameId) return null;
  const tab = tourTabs[tour.step];
  return tab ? { step: tour.step, tab } : null;
}

/** Tells the tour that the player held a box. */
export function useTourHold() {
  const { tour, setTour } = use(TourContext);
  return () => {
    if (tour?.step === 'hold') setTour({ ...tour, step: 'end' });
  };
}

/** Draws a blinking outline around what a step is about. The page doesn't move for it. */
export function TourSpot({
  step,
  gameId,
  inside,
  fills,
  children,
}: {
  step: TourStep | TourStep[];
  /** Only on this game's page. */
  gameId?: string;
  /** Inside the edge, for something with others right next to it. */
  inside?: boolean;
  /** What is in it can take the room left on the page. */
  fills?: boolean;
  children: ReactNode;
}) {
  const { tour } = use(TourContext);
  const isHere = tour !== null && [step].flat().includes(tour.step) && (!gameId || gameId === tour.gameId);
  return (
    <View style={(inside || fills) && styles.grow}>
      {children}
      {isHere && <Outline key={tour.step} inside={inside} />}
    </View>
  );
}

/** The blinking line around what the tour is about. */
function Outline({ inside }: { inside?: boolean }) {
  const { colors } = useTheme();
  const [isOn, setIsOn] = useState(true);
  useEffect(() => {
    if (isMotionReduced()) return;
    const timer = setInterval(() => setIsOn((on) => !on), 600);
    return () => clearInterval(timer);
  }, []);
  return (
    <View
      pointerEvents="none"
      testID="tour-spot"
      style={[
        styles.outline,
        inside && styles.inside,
        { borderColor: colors.text, opacity: isOn ? 1 : 0.25 },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  outline: { position: 'absolute', top: -5, left: -5, right: -5, bottom: -5, borderWidth: 3 },
  inside: { top: 0, left: 0, right: 0, bottom: 0 },
  grow: { flexGrow: 1 },
});
