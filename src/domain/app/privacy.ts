/** The privacy texts. */

import { isDesktop } from '@/config/desktop';

/**
 * What the app does with what the player writes. docs/PRIVACY.md says the same for the web, and
 * tests/privacy.test.ts compares the two. Change them only together with what the app does.
 */
export const privacy: { title: string; lines: string[] }[] = [
  {
    title: 'Your journal',
    lines: [
      'Everything you write, every photo and every hour stays on this iPhone, unless you send it somewhere or turn something on that does. There is no account, and nobody else can read it, including the people who made this app.',
      'The app has no ads, no tracking and no analytics.',
      'If you back up your iPhone with iCloud or a computer, the journal is part of that backup, under your own Apple settings.',
      'The app also keeps up to five copies of your journal on this iPhone, in case something goes wrong. Options, Backup shows them and can delete them.',
      'The session timer in the Island and on the Lock Screen, and the Home Screen widget, get only the current game, its cover, its time and what’s next. Hidden parts stay out, and the Lock Screen leaves the name out unless you turn it on.',
      'If you turn on the Photos album, the iPhone’s Photos app gets a copy of each picture you add from then on. That copy is outside the journal: the lock doesn’t cover it, other apps you let into your photos can see it, iCloud Photos uploads it if you use that, and it stays when you delete the picture or the app here.',
      'What you share with the app from other apps stays on this iPhone too. It waits outside the journal until you pick a game, and goes away if you don’t want it.',
      'A PDF you add as a manual or a guide is copied into the app and stays on this iPhone. A backup file takes it along only while “With PDFs of manuals and guides” is on.',
      'If you pick a folder for backups, the app puts a new backup file there by itself, once a day when something changed. It has everything in it, hidden and deleted things too. The lock doesn’t cover it, anyone who can open the folder can read it, and a folder in iCloud Drive is uploaded by Apple. The app keeps the newest three and stops when you tap Stop. The files stay.',
      'Siri, Shortcuts and the Action button can open the app and say which of five things to do. They never get anything from your journal.',
      'A backup file, an Excel file, or notes shared as a PDF, text or Markdown file go only where you send them. A backup file has everything in it, hidden parts too. The others leave hidden parts out, except a script when you turn on Hidden spoilers for that one file. So does the ZIP for Obsidian. A picture of a game or a year has only what you see on it before you share it.',
      'If you turn on Keep notes in Obsidian, your notes, photos, drawings and maps are also files in the vault you pick, without the hidden parts. They are outside the app there: the lock doesn’t cover them, Obsidian or iCloud may copy them to your other devices, and they stay when you turn it off.',
      "A problem report has the app version, your phone's model and settings such as text size, with what you type for it. Nothing from your journal is added, and it goes only where you send it.",
    ],
  },
  {
    title: 'When it uses the internet',
    lines: [
      "Look it up, also when it is for a description, sends only the game’s title to a small server of ours, which runs at Cloudflare. If you start it for all games in Options, Descriptions, it sends the title of each game that has no description. That server asks IGDB, a game database, and doesn't tell it who asked. It keeps the title and the answer for 24 hours, so the same search is quicker, and then deletes them, usually within an hour. They aren't tied to you. Cloudflare can bring back what a server held in the past 30 days, so a deleted search can stay in its recovery copies that long. As with any website, Cloudflare sees your internet address, and so does IGDB when a cover loads from it. Our server uses the address only to count searches for a minute, and never saves it.",
      'Sync is off until you turn it on. Then a copy of your journal, photos too, is kept on a small server of ours at Cloudflare, so your other devices can get it. Everything in it is locked on your device first, with a key that only your devices have. So neither we nor Cloudflare can read it, not even the names of your games. What can be seen is your internet address, how much there is and when it changes. Delete the synced copy in Options, Sync erases it for all your devices, but Cloudflare can bring back what a server held in the past 30 days, so its recovery copies can have the locked copy that long. Turning sync off on one device leaves it there for the others.',
      'Search web opens Google in a browser. For a picture, a map or a wiki it looks for the name of the game and of what you are on. For a note it shows you the words first. You can change them, hidden parts are never put in, and only what is in that box goes to Google when you tap Search Google.',
      'A wiki or any other link opens in a browser too. Every site there has its own rules.',
      'A website or a YouTube video you add as a guide opens inside the app when you tap it. The site sees what any website sees, such as your internet address, and can keep its own cookies. Nothing from your journal is sent. The app remembers your place on this iPhone. When you save a page as a PDF, or make notes of it, this iPhone does that by itself and sends the page nowhere.',
      'A better voice for Listen downloads once from Hugging Face or GitHub, sites that host such files, if you ask for it. Nothing from your journal is sent.',
      'Without internet, all the rest works.',
    ],
  },
  {
    title: 'What it asks for',
    lines: [
      'Microphone and speech recognition: only while you talk instead of typing. Your words are typed up on the iPhone, and no recording is kept.',
      'Camera: only to take a picture for a game, a character or a map, or of a game’s screen so the app can read the names on it. The iPhone reads those by itself, and that picture isn’t kept.',
      'Photos: you pick one at a time, and the app sees only that one. It keeps a smaller copy. Only if you turn on the Photos album, the iPhone asks for full access to your photos, because no app can make an album without it. The app then adds your pictures to that album. When you share a picture with it from another app, it looks for one with the same name and size in your photos, so you don’t get it twice. It looks at nothing else there.',
      "Face ID or Touch ID: only if you turn on the lock in Options. The iPhone does the check and tells the app yes or no, so the app never sees your face or finger. The lock keeps people out of the app. It doesn't protect a backup file you saved or sent.",
    ],
  },
  {
    title: 'Deleting it',
    lines: [
      'What you delete goes to Deleted in Options, and Delete forever erases it from the journal. The copies the app keeps can still have it until newer ones take their place or you delete them in Backup. Deleting the app erases the whole journal from the iPhone.',
    ],
  },
];

/** What Android says in place of the line that starts with these words. Null where it has nothing like it. */
export const onAndroid: Record<string, string | null> = {
  'Everything you write,':
    'Everything you write, every photo and every hour stays on this phone, unless you send it somewhere or turn something on that does. There is no account, and nobody else can read it, including the people who made this app.',
  'If you back up':
    'If your phone backs up its apps to your Google account, the journal can be part of that backup, under your own Google settings.',
  'The app also keeps up to five':
    'The app also keeps up to five copies of your journal on this phone, in case something goes wrong. Options, Backup shows them and can delete them.',
  'The session timer in the Island':
    'The notification with the session timer and the Home Screen widget get only the current game, its cover, its time and what’s next. Hidden parts stay out, and the Lock Screen leaves the name out unless you turn it on.',
  'If you turn on the Photos album': null,
  'What you share with the app':
    'What you share with the app from other apps stays on this phone too. It waits outside the journal until you pick a game, and goes away if you don’t want it.',
  'A PDF you add':
    'A PDF you add as a manual or a guide is copied into the app and stays on this phone. A backup file takes it along only while “With PDFs of manuals and guides” is on.',
  'If you pick a folder for backups': null,
  'Siri, Shortcuts': null,
  'If you turn on Keep notes': null,
  'A website or a YouTube':
    'A website or a YouTube video you add as a guide opens inside the app when you tap it. The site sees what any website sees, such as your internet address, and can keep its own cookies. Nothing from your journal is sent. The app remembers your place on this phone. When you save a page as a PDF, or make notes of it, this phone does that by itself and sends the page nowhere.',
  'A better voice for Listen': null,
  'Microphone and speech':
    'Microphone: only while you talk instead of typing. Your words are typed up on the phone, and no recording is kept.',
  'Camera:': 'Camera: only to take a picture for a game, a character or a map.',
  'Photos: you pick':
    'Photos: you pick one at a time, and the app sees only that one. It keeps a smaller copy.',
  'Face ID or Touch ID':
    "Fingerprint or face: only if you turn on the lock in Options. The phone does the check and tells the app yes or no, so the app never sees your finger or face. The lock keeps people out of the app. It doesn't protect a backup file you saved or sent.",
  'What you delete goes':
    'What you delete goes to Deleted in Options, and Delete forever erases it from the journal. The copies the app keeps can still have it until newer ones take their place or you delete them in Backup. Deleting the app erases the whole journal from the phone.',
};

const inAndroidWords = (line: string): string[] => {
  const start = Object.keys(onAndroid).find((words) => line.startsWith(words));
  const said = start === undefined ? line : onAndroid[start];
  return said === null ? [] : [said];
};

/** The same for a PC, which has no album or camera here, and a timer that watches games. */
const privacyOnPc: typeof privacy = [
  {
    title: 'Your journal',
    lines: [
      'Everything you write, every photo and every hour stays on this PC, in one file under your own Windows account, unless you send it somewhere or turn something on that does. There is no account to make, and the people who made this app can’t read it.',
      'The app has no ads, no tracking and no analytics.',
      'The lock in Options keeps people out of the app, and Windows does the check. The file isn’t locked. Someone who uses your Windows account, or a program that runs in it, can open it. A program that backs up your PC may copy it too.',
      'The app also keeps up to five copies of your journal on this PC, in case something goes wrong. Options, Backup shows them and can delete them.',
      'A backup file, an Excel file, or notes saved as a PDF, text or Markdown file go only where you put them. A backup file has everything in it, hidden parts too. The others leave hidden parts out, except a script when you turn on Hidden spoilers for that one file. So does the ZIP for Obsidian.',
      'A PDF you add as a manual or a guide is copied beside the journal on this PC. It isn’t in a backup file. The backup only knows its name and your place in it.',
      'If you turn on Keep notes in Obsidian, your notes, photos and maps are also files in the vault you pick, without the hidden parts. They stay when you turn it off.',
    ],
  },
  {
    title: 'The game timer',
    lines: [
      'It asks Windows which window is in front, when something was last touched, and what the screen shows, to tell a cutscene from a menu. It never learns which key was pressed, and never looks into a game.',
      'The picture of the screen is made into a few gray dots, compared with the ones before, and forgotten. None is ever saved or sent.',
      'Where your games are on this PC is kept beside the journal and never in it, so it isn’t in a backup.',
    ],
  },
  {
    title: 'When it uses the internet',
    lines: [
      ...privacy[1].lines.map((line) => line.replaceAll('this iPhone', 'this PC')),
      'Listen uses only voices that are on this PC, so what it reads is never sent away.',
      'Talking instead of typing downloads what it needs once from Hugging Face, if you ask for it. After that your PC types up your words by itself. The microphone is on only while you talk, no recording is kept, and nothing you say is sent.',
    ],
  },
  {
    title: 'Deleting it',
    lines: [
      'What you delete goes to Deleted in Options, and Delete forever erases it from the journal. The copies the app keeps can still have it until newer ones take their place or you delete them in Backup. Uninstalling asks whether the journal should go too, and keeps it unless you say so.',
    ],
  },
];

type Build = { hasLookup: boolean; canSync: boolean; isAndroid?: boolean };

/** What is true of this build. One without the game lookup or the sync has nothing to explain about it. */
export function privacyFor({ hasLookup, canSync, isAndroid = false }: Build): typeof privacy {
  const text = isDesktop ? privacyOnPc : privacy;
  if (hasLookup && canSync && !isAndroid) return text;
  return text.map((part) => ({
    ...part,
    lines: part.lines
      .filter(
        (line) => (hasLookup || !line.startsWith('Look it up')) && (canSync || !line.startsWith('Sync is')),
      )
      .flatMap((line) => (isAndroid ? inAndroidWords(line) : [line])),
  }));
}
