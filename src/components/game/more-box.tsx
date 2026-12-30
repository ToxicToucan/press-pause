/** The More box on a game's page: a line for each box that isn't on the page itself. */

import { StyleSheet, View } from 'react-native';

import { linesOf } from '@/domain/journal/controls';
import { goalsOf } from '@/domain/journal/entry';
import { guidesOf, isGuide } from '@/domain/journal/link';
import { stateOf } from '@/domain/games/kinds';
import { describeStars } from '@/domain/games/score';
import { sections, type SectionId } from '@/domain/games/sections';
import { genres, type Game } from '@/domain/games/game';
import {
  useControls,
  useEntries,
  useEvents,
  useLinks,
  useMaps,
  usePhotos,
  useSessions,
} from '@/state/records';
import { space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { LinkRow } from '@/components/ui/link-row';
import { openTimeline } from '@/components/journal/world-links';
import { Panel } from '@/components/page/panel';
import { TabGlyph } from '@/components/tabs/tab-box';
import type { TabIcon } from '@/components/tabs/tab-icons';
import { aboutControls, photosAbout, wholeGame } from '@/domain/pictures/photo';

const icons: Record<SectionId | 'timeline', TabIcon> = {
  goals: 'done',
  stops: 'forward',
  guides: 'notes',
  journal: 'journal',
  maps: 'place',
  photos: 'covers',
  status: 'select',
  rating: 'achievement',
  timeline: 'list',
  links: 'search',
  details: 'box',
  controls: 'pad',
};

/** "2 maps", or that there are none, so nobody opens an empty box to find that out. */
const count = (many: number | undefined) =>
  many === undefined ? undefined : many > 0 ? String(many) : 'None yet';

/** What is in each of them, in a word or two. */
function useValues(game: Game): Partial<Record<SectionId | 'timeline', string>> {
  const { id, hidesProgress, story, overall, rating, partRatings, review, platform, genre } = game;
  const entries = useEntries(id);
  const links = useLinks(id);
  const photos = usePhotos(id);
  const events = useEvents(id);
  const buttons = linesOf(useControls(id)).length;
  const pictured = photos && photosAbout(photos, aboutControls).length;
  const progress = hidesProgress ? null : (overall ?? story);
  const rated = [progress !== null && `${progress}%`, rating && describeStars(rating)].filter(Boolean);
  const about = links?.filter((link) => !link.personId && !link.placeId && !link.entryId);
  return {
    goals: count(entries && goalsOf(entries, '').filter(({ doneAt }) => !doneAt).length),
    stops: count(useSessions(id)?.length),
    guides: count(links && guidesOf(links).length),
    maps: count(useMaps(id)?.length),
    photos: count(photos && photosAbout(photos, wholeGame).length),
    status: stateOf(game),
    rating: rated.join(', ') || (partRatings.length > 0 ? 'Parts rated' : review ? 'Reviewed' : 'Not set'),
    timeline: events?.length ? `${events.length} ${events.length === 1 ? 'event' : 'events'}` : undefined,
    links: count(about?.filter((link) => !isGuide(link)).length),
    details: platform ?? (genre ? genres[genre] : undefined),
    // A photo of them is enough by itself.
    controls:
      buttons === 0 && pictured ? `${pictured} ${pictured === 1 ? 'photo' : 'photos'}` : count(buttons),
  };
}

type Props = {
  game: Game;
  /** What isn't on the page, in order. */
  ids: readonly SectionId[];
  onOpen: (id: SectionId) => void;
};

/** What is used less, one line each. A tap opens the box over the page. */
export function MoreBox({ game, ids, onOpen }: Props) {
  const { colors } = useTheme();
  const values = useValues(game);
  // The timeline has a page and no box, so its line is always here, before the wiki.
  const at = ids.indexOf('links');
  const lines =
    at < 0 ? [...ids, 'timeline' as const] : [...ids.slice(0, at), 'timeline' as const, ...ids.slice(at)];
  return (
    <Panel label="More">
      <View>
        {lines.map((id) => (
          <LinkRow
            key={id}
            label={id === 'timeline' ? 'Timeline' : sections[id]}
            value={values[id]}
            spoken={[`Open ${id === 'timeline' ? 'Timeline' : sections[id]}`, values[id]]
              .filter(Boolean)
              .join(', ')}
            picture={
              <View style={styles.icon}>
                <TabGlyph name={icons[id]} color={colors.text} />
              </View>
            }
            onPress={() => (id === 'timeline' ? openTimeline(game.id) : onOpen(id))}
          />
        ))}
      </View>
      <AppText variant="small">The X on a box puts it here. Nothing in it is lost.</AppText>
    </Panel>
  );
}

const styles = StyleSheet.create({ icon: { width: 22, marginRight: space.xs, alignItems: 'center' } });
