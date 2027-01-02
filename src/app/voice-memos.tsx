/** How to start a voice memo from outside the app. */

import { setStringAsync } from 'expo-clipboard';
import { openURL } from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { isAndroid, phoneName } from '@/config/phone';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { appInfo } from '@/config/app-info';
import { hasAppShortcuts } from '@/state/asked-outside';
import { memoKindIds, memoKinds, memoLink, type MemoKind } from '@/domain/writing/memo';

/** Apple's link to a new, empty shortcut. */
const newShortcut = 'shortcuts://create-shortcut';

const steps = [
  'Copy the link above.',
  'Make a new shortcut and add the action “Open URLs”.',
  'Paste the link into it, and give the shortcut a name.',
  'Put it where you like: the Action button, your Home Screen, Control Center or Back Tap.',
];

/** How to start a voice memo from outside the app. */
export default function VoiceMemosScreen() {
  const [kind, setKind] = useState<MemoKind | undefined>();
  const [note, setNote] = useState<string | null>(null);
  const link = memoLink(appInfo.scheme, { kind });
  const attempt = (action: Promise<unknown>, done: string | null, failed: string) =>
    void action.then(
      () => setNote(done),
      () => setNote(failed),
    );
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Voice memos</AppText>
      <Panel main label="Say it, and it's filed">
        <AppText>
          Talk, then tap what kind it is. Your {phoneName} types it up by itself, so it works offline. No
          recording is kept, only the words.
        </AppText>
        <Button label="Start a voice memo" onPress={() => router.push('/memo')} />
      </Panel>
      {hasAppShortcuts && (
        <Panel label="The quick way">
          <LinkRow
            label="Siri and the Action button"
            about="“Add a note”, ready to pick"
            onPress={() => router.push('/siri')}
          />
        </Panel>
      )}
      {isAndroid ? (
        <Panel label="From the Home Screen">
          <AppText>
            Hold the app&apos;s icon and tap Voice memo. Drag that out to give it an icon of its own.
          </AppText>
        </Panel>
      ) : (
        <Panel label={hasAppShortcuts ? 'One for a kind of memo' : 'Make a shortcut'}>
          <AppText variant="small">What kind of memo?</AppText>
          <Chips accessibilityRole="radiogroup">
            <Chip
              role="radio"
              label="Ask me"
              selected={!kind}
              onPress={() => {
                setKind(undefined);
                setNote(null);
              }}
            />
            {memoKindIds
              .filter((id) => id !== 'misc')
              .map((id) => (
                <Chip
                  key={id}
                  role="radio"
                  label={memoKinds[id]}
                  selected={kind === id}
                  onPress={() => {
                    setKind(id);
                    setNote(null);
                  }}
                />
              ))}
          </Chips>
          <AppText selectable>{link}</AppText>
          <Button
            label="Copy the link"
            kind="quiet"
            onPress={() =>
              attempt(setStringAsync(link), 'Copied.', "That didn't copy. Hold the link instead.")
            }
          />
          {steps.map((step, index) => (
            <AppText key={step}>{`${index + 1}. ${step}`}</AppText>
          ))}
          <Button
            label="Open Shortcuts"
            kind="quiet"
            onPress={() => attempt(openURL(newShortcut), null, 'Shortcuts isn’t on this phone.')}
          />
          {note && (
            <AppText variant="small" accessibilityLiveRegion="polite">
              {note}
            </AppText>
          )}
          <AppText variant="small">
            The game with its timer on is picked for you. Without one, it asks. Pick a kind here and all
            that’s left is to talk. You can make as many shortcuts as you like.
          </AppText>
        </Panel>
      )}
    </Screen>
  );
}
