/** Report a problem. */

import { setStringAsync } from 'expo-clipboard';
import { modelId, modelName, osName, osVersion } from 'expo-device';
import { openURL } from 'expo-linking';
import { useState } from 'react';
import { Share, useWindowDimensions, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { Panel } from '@/components/page/panel';
import { Row } from '@/components/ui/row';
import { Screen } from '@/components/page/screen';
import { appInfo } from '@/config/app-info';
import { reportEmailLink, reportLines, writeReport } from '@/domain/app/report';
import { useDraft } from '@/state/drafts';
import { latestSchemaVersion } from '@/storage/migrations';

/**
 * Writes up a problem for the player to send. The facts come from the app and the phone, never
 * from the journal. The phone's own name stays out too, because it often has a person's name in it.
 */
export default function ReportScreen() {
  const { width, height, fontScale } = useWindowDimensions();
  const { saved, keep, clear } = useDraft<string>('report');
  const [typed, setTyped] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; problem?: boolean } | null>(null);
  if (saved === undefined) return <Screen />;

  const address = appInfo.reportEmail;
  const words = typed ?? saved ?? '';
  // What a report says about the app and the phone. All of it is shown below before anything is sent.
  const facts = {
    app: appInfo.name,
    version: appInfo.version,
    build: appInfo.build,
    phone: modelName,
    phoneCode: modelId,
    system: osName,
    systemVersion: osVersion,
    screen: { width, height },
    textSize: fontScale,
    journalFormat: latestSchemaVersion,
  };
  const change = (text: string) => {
    setTyped(text);
    setNote(null);
    void (text.trim() ? keep(text) : clear());
  };

  async function send() {
    setNote(null);
    try {
      if (address) await openURL(reportEmailLink(address, facts, words));
      else await Share.share({ message: writeReport(facts, words) });
    } catch {
      const text = address
        ? `No email app opened. Copy the report and send it to ${address}.`
        : "That didn't open. Copy the report instead.";
      setNote({ text, problem: true });
    }
  }
  async function copy() {
    const done = await setStringAsync(writeReport(facts, words)).catch(() => false);
    setNote(done ? { text: 'Copied.' } : { text: "That didn't copy. Try again.", problem: true });
  }

  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Report a problem</AppText>

      <Panel main label="What went wrong?">
        <Field
          label="What you did, and what happened (optional)"
          lines={5}
          writes="plain"
          fills
          autoCapitalize="sentences"
          autoCorrect
          value={words}
          onChangeText={change}
        />
        <Button label={address ? 'Write the email' : 'Send the report'} onPress={() => void send()} />
        <Button label="Copy it" kind="quiet" onPress={() => void copy()} />
        {note && (
          <AppText tone={note.problem ? 'danger' : undefined} accessibilityLiveRegion="polite">
            {note.text}
          </AppText>
        )}
        <AppText variant="small" selectable>
          {address
            ? `Opens an email to ${address} with the report in it. Nothing is sent until you send it.`
            : 'You pick where it goes. Nothing is sent before that.'}
        </AppText>
      </Panel>

      <Panel label="What gets sent">
        <View>
          {reportLines(facts).map((line) => (
            <Row key={line.label} {...line} />
          ))}
        </View>
        <AppText variant="small">
          That is all, with what you type above. Nothing from your journal is added: no titles, notes or
          photos.
        </AppText>
      </Panel>
    </Screen>
  );
}
