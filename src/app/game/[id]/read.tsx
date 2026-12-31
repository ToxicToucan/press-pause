/** Opens anything the player wrote, to read. What it shows is in src/components/read. */

import { useLocalSearchParams } from 'expo-router';

import { ReadEntry } from '@/components/read/read-entry';
import {
  ReadAchievement,
  ReadConnection,
  ReadEvent,
  ReadNotepad,
  ReadReview,
  ReadScript,
  ReadSession,
  ReadThought,
} from '@/components/read/read-others';
import { Screen } from '@/components/page/screen';
import type { ReadParams } from '@/components/journal/game-routes';
import { useGame } from '@/state/records';

/** One thing the player wrote, whole, with Listen and Edit at the top. See `openRead`. */
export default function ReadScreen() {
  const params = useLocalSearchParams<ReadParams>();
  const { id, entry, session, thought, achievement, event, connection, about, play, board } = params;
  const game = useGame(id);
  if (!game) return <Screen />;
  const shared = { game, startsItself: play === 'yes' };
  if (session) return <ReadSession {...shared} record={session} />;
  if (thought) return <ReadThought {...shared} record={thought} />;
  if (achievement) return <ReadAchievement {...shared} record={achievement} />;
  if (event) return <ReadEvent {...shared} record={event} />;
  if (connection) return <ReadConnection {...shared} record={connection} fromBoard={board === 'yes'} />;
  if (about === 'review') return <ReadReview {...shared} />;
  if (about === 'script') return <ReadScript {...shared} />;
  if (about === 'notepad') return <ReadNotepad {...shared} />;
  return <ReadEntry {...shared} record={entry ?? ''} />;
}
