/**
 * What only a real iPhone can show, as short things to try. The page "Does it work?" asks about them one by
 * one and makes a single message of the answers. docs/TESTING.md has the long version of each.
 */

/** The IDs are kept with the answers, so one never gets another meaning. New ones go where they fit. */
export const tryOuts = [
  {
    part: 'Backup',
    things: [
      {
        id: 'save-check',
        label: 'Save a backup file, then check it',
        how: 'Backup and restore, Save backup file, then Check a backup file. It says that it is whole and matches.',
      },
      {
        id: 'restore',
        label: 'Restore from Files',
        how: 'Files, hold the backup, Share, Press Pause. The app opens on what is in it.',
      },
      {
        id: 'folder',
        label: 'A backup that saves itself',
        how: 'Backup and restore, By itself, Pick a folder. A file is in it a moment later.',
      },
    ],
  },
  {
    part: 'Playing',
    things: [
      {
        id: 'siri',
        label: 'Siri',
        how: 'Say “Start my timer in Press Pause” and “Read my recap in Press Pause”.',
      },
      {
        id: 'action',
        label: 'The Action button',
        how: 'The iPhone’s Settings, Action Button, Shortcut, Press Pause, Add a Note.',
      },
      {
        id: 'island',
        label: 'The timer in the Island',
        how: 'Start a session and leave the app. Pause and go on. I’m done takes it away.',
      },
      { id: 'widget', label: 'The Home Screen widget', how: 'It shows your game’s picture and what’s next.' },
      {
        id: 'recap',
        label: 'Where you were going comes first',
        how: 'Open Recap on a game you put down. The next step is on top.',
      },
      {
        id: 'focus',
        label: 'Focus Mode',
        how: 'Start a session, tap Focus Mode on the game’s page, and fold the phone while it is on.',
      },
    ],
  },
  {
    part: 'Home',
    things: [
      {
        id: 'bookcase',
        label: 'The bookcase',
        how: 'Open a case, turn it around, put it back. It stays smooth with all your games.',
      },
      {
        id: 'drag',
        label: 'Dragging games',
        how: 'Hold a game, drag it along its shelf and to another one, then Undo.',
      },
      {
        id: 'select',
        label: 'Changing many at once',
        how: 'View, Select. Tick a few games, change them, then Undo.',
      },
      {
        id: 'boxes',
        label: 'Moving boxes and tabs',
        how: 'Hold a title bar or a tab on a game’s page and drag it. Nothing vanishes.',
      },
    ],
  },
  {
    part: 'Writing',
    things: [
      {
        id: 'big-box',
        label: 'The large text box',
        how: 'Tap Game notes, write more than fits, and close it with the arrow.',
      },
      {
        id: 'talk',
        label: 'Talking instead of typing',
        how: 'Tap a microphone and talk. Your words appear.',
      },
      {
        id: 'notepad',
        label: 'Notepad mode',
        how: 'Make a page, move it to a folder, and go back to the app.',
      },
      { id: 'sketch', label: 'Drawing in a note', how: 'With a finger, and with a pencil if you have one.' },
      {
        id: 'lit-word',
        label: 'The lit word in Listen',
        how: 'Listen to a recap with the app open. The light keeps to the voice.',
      },
    ],
  },
  {
    part: 'Guides, maps and pictures',
    things: [
      { id: 'pdf', label: 'A PDF manual', how: 'Add one, scroll, leave, and come back to the same place.' },
      {
        id: 'web-guide',
        label: 'A guide on a website',
        how: 'It opens inside the app, and again where you stopped.',
      },
      {
        id: 'map-draw',
        label: 'Drawing a map',
        how: 'Draw two rooms and a hallway, then put a door and a key.',
      },
      {
        id: 'map-pin',
        label: 'Pins on a map',
        how: 'Hold a spot, drop a pin, drag it, and write a note at it.',
      },
      {
        id: 'screen-names',
        label: 'Names from a picture',
        how: 'Items, From a picture. Take one of an item screen on your TV.',
      },
      { id: 'board', label: 'The board of characters', how: 'Drag cards and draw strings between them.' },
    ],
  },
  {
    part: 'With other apps',
    things: [
      {
        id: 'share-in',
        label: 'Sharing into the app',
        how: 'Share a screenshot and a web page to Press Pause.',
      },
      { id: 'face-id', label: 'The lock', how: 'Lock and privacy. Leave the app and come back.' },
      { id: 'excel', label: 'Excel', how: 'Export, open it on your PC, change a status, and import it.' },
      {
        id: 'obsidian',
        label: 'Notes in Obsidian',
        how: 'Turn it on and pick your vault. It may need the TestFlight app.',
      },
      {
        id: 'album',
        label: 'The Photos album',
        how: 'Turn it on and take a picture in a game. It is in Photos too.',
      },
    ],
  },
] as const satisfies readonly {
  part: string;
  things: readonly { id: string; label: string; how: string }[];
}[];

export type TryOutId = (typeof tryOuts)[number]['things'][number]['id'];

/** What the owner said about one. `build` is the one it was tried in. */
export type TryOutAnswer = { works: boolean; note?: string; build?: string | null };
export type TryOutAnswers = Partial<Record<TryOutId, TryOutAnswer>>;

type Facts = { app: string; version: string; build: string | null; phone: string | null; system: string };

/**
 * All answers as one message, what doesn't work first. The build is only named where it isn't the one that
 * runs now. What wasn't tried is a number, so nobody takes silence for a yes.
 */
export function writeTryOuts(answers: TryOutAnswers, facts: Facts): string {
  const all = tryOuts.flatMap(({ things }) =>
    things.map(({ id, label }) => ({ label, answer: answers[id] })),
  );
  const lineOf = ({ label, answer }: (typeof all)[number]) => {
    const older = answer?.build && answer.build !== facts.build ? ` (tried in build ${answer.build})` : '';
    const note = answer?.note?.trim();
    return `- ${label}${older}${note ? `: ${note}` : ''}`;
  };
  const listed = (title: string, works: boolean) => {
    const found = all.filter(({ answer }) => answer?.works === works);
    return found.length > 0 ? [`${title}\n${found.map(lineOf).join('\n')}`] : [];
  };
  const left = all.filter(({ answer }) => !answer).length;
  return [
    `${facts.app} ${facts.version}${facts.build ? ` (${facts.build})` : ''}, ${facts.phone ?? 'unknown phone'}, ${facts.system}`,
    ...listed("Doesn't work", false),
    ...listed('Works', true),
    ...(left > 0 ? [`Not tried: ${left}`] : []),
  ].join('\n\n');
}
