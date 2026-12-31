/** The story of a game itself: events the player wrote down, with the game's own dates, in the player's order. */

import { useState } from 'react';
import { View } from 'react-native';

import { placeId } from '@/domain/basics/boxes';
import { moveBy } from '@/domain/games/library';
import type { GameEvent } from '@/domain/journal/event';
import { titleOf } from '@/domain/writing/markdown';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';

import { openRead, writeEvent } from '@/components/journal/game-routes';
import { useReorderLines } from '@/components/page/page-scroll';
import { ArrangeSlot } from '@/components/touch/arrange';
import { AppText } from '@/components/ui/app-text';
import { Menu, type MenuItem } from '@/components/ui/menu';
import { useUndo } from '@/components/ui/undo';
import { OnLine, MilestoneCard } from './timeline-day';

type Props = { gameId: string; story: GameEvent[] };

/** What can be done to the events of a story, in both ways to look at it. */
export function useStory({
  gameId,
  story,
  moves = ['Move up', 'Move down'],
}: Props & { moves?: [earlier: string, later: string] }) {
  const { events } = useJournal();
  const offer = useUndo();
  const [held, setHeld] = useState<GameEvent | null>(null);
  const order = story.map(({ id }) => id);
  // Says whether anything changed, so a drop in the same place isn't saved.
  const save = (next: string[]) => {
    if (next.join() === order.join()) return false;
    const put = () => events.order(gameId, next);
    put().catch(() => offer("That didn't save", put, 'Try again'));
    return true;
  };
  const eventOf = (id: string) => story.find((event) => event.id === id)!;
  const remove = ({ id, title }: GameEvent) => {
    const drop = async () => {
      await events.remove(id);
      offer(`Deleted “${title}”`, () => events.restore(id));
    };
    drop().catch(() => offer("That didn't delete", drop, 'Try again'));
  };
  // What a drag does is in the menu as well, for VoiceOver and for a finger that would rather tap.
  const movesOf = ({ id }: GameEvent): MenuItem[] => {
    const index = order.indexOf(id);
    return [
      ...(index > 0 ? [{ label: moves[0], onPress: () => void save(moveBy(order, id, -1)) }] : []),
      ...(index < order.length - 1
        ? [{ label: moves[1], onPress: () => void save(moveBy(order, id, 1)) }]
        : []),
    ];
  };
  const itemsOf = (event: GameEvent): MenuItem[] => [
    ...movesOf(event),
    { label: 'Edit', onPress: () => writeEvent(gameId, { event: event.id }) },
    { label: 'Delete', onPress: () => remove(event) },
  ];

  const menu = held && (
    <Menu title="Event" onClose={() => setHeld(null)} items={itemsOf(held)}>
      <AppText numberOfLines={3}>{held.title}</AppText>
    </Menu>
  );
  return { order, save, eventOf, remove, itemsOf, openMenu: setHeld, menu };
}

/** Holding an event lets it be dragged to where it belongs, or opens its menu. */
export function StoryTimeline({ gameId, story }: Props) {
  const { order, save, eventOf, remove, itemsOf, openMenu, menu } = useStory({ gameId, story });
  const arranger = useReorderLines(
    order.join(),
    (id, spot) => save(placeId(order, id, spot)),
    (id) => ({ label: 'Delete', onDrop: () => remove(eventOf(id)) }),
  );

  return (
    <View>
      {story.map((event, index) => {
        const { id, title, storyDate, notes, icon } = event;
        const goesOn = index > 0 && storyDate !== null && storyDate === story[index - 1].storyDate;
        const about = notes && titleOf(notes);
        return (
          <ArrangeSlot key={id} id={id} arranger={arranger}>
            <OnLine name={goesOn ? undefined : (storyDate ?? 'Some time')} isFirst={index === 0}>
              <MilestoneCard
                title={title}
                about={about}
                mark={{ emoji: icon, isEvent: true }}
                label={[storyDate, title, about].filter(Boolean).join('. ')}
                onPress={() => openRead({ id: gameId, event: id })}
                onHold={() => {
                  buzz('hold');
                  arranger.lift(id, () => openMenu(event));
                }}
                actions={itemsOf(event)}
              />
            </OnLine>
          </ArrangeSlot>
        );
      })}
      {menu}
    </View>
  );
}
