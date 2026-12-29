/** The words for the part of a record that was written on two devices at once. */

const parts: Record<string, string> = {
  title: 'Title',
  official_title: 'Official title',
  name: 'Name',
  official_name: 'Official name',
  aliases: 'Other names',
  text: 'What it says',
  details: 'Details',
  needs: 'What it needs',
  clues: 'Facts and clues',
  solution: 'How it turned out',
  count: 'Count',
  unit: 'What is counted',
  drawing: 'Words on the map',
  notes: 'Notes',
  controls: 'Controls',
  review: 'Review',
  description: 'Description',
  affiliation: 'Side',
  status: 'Status',
  first_met: 'First met',
  last_seen: 'Last seen',
  label: 'Label',
  url: 'Address',
  place: 'Where you stopped',
  doing: 'What you were doing',
  next_step: 'What’s next',
  accomplished: 'What you got done',
  save_slot: 'Which save',
  story_date: 'When it was in the story',
};

/** What the record is, where its part alone would leave you guessing. */
const records: Record<string, string> = {
  library_entries: 'Game',
  games: 'Game',
  playthroughs: 'Playthrough',
  collections: 'Collection',
  places: 'Place',
  people: 'Character',
  own_tabs: 'Tab',
  entries: 'Note or to-do',
  reminders: 'Reminder at a count',
  connections: 'Connection',
  thoughts: 'Note without a game',
  photos: 'Photo',
  maps: 'Map',
  achievements: 'Achievement',
  events: 'Event',
  reviews: 'Thoughts',
  scripts: 'Script',
  script_parts: 'Part of a script',
  sessions: 'Session',
  goings: 'Where you’re going',
  links: 'Link',
};

export const keptWords = {
  nameOf: (record: string, part: string) =>
    `${records[record] ?? record}: ${record === 'entries' && part === 'place' ? 'Place' : (parts[part] ?? part)}`,

  /** Clues and other names are saved as a list. */
  say(part: string, value: string | number | null): string {
    if (value === null) return '';
    if (part !== 'clues' && part !== 'aliases') return String(value);
    try {
      const list = JSON.parse(String(value)) as (string | { text: string })[];
      return list.map((one) => (typeof one === 'string' ? one : one.text)).join('\n');
    } catch {
      return String(value);
    }
  },
};
