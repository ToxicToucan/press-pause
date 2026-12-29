import { createContext, use } from 'react';

import type { Journal } from '@/storage/journal';

export const JournalContext = createContext<Journal | null>(null);

export function useJournal(): Journal {
  const journal = use(JournalContext);
  if (!journal) throw new Error('useJournal needs a JournalProvider above it.');
  return journal;
}
