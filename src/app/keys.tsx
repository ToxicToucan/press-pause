/** The keys and the mouse on a PC. */

import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Line } from '@/components/ui/line';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { sayKeys, shortcuts } from '@/domain/app/shortcuts';
import { usePlayerOn } from '@/state/preferences';

const mouse = [
  { does: 'Open the menu of something', with: 'Right click' },
  { does: 'Move something', with: 'Hold, then drag' },
  { does: 'Slide a shelf', with: 'Drag it' },
  { does: 'Go back', with: 'Side button' },
];

/** What the mouse and the keys do in the app for PC. */
export default function KeysScreen() {
  const hasPlayer = usePlayerOn();
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Mouse and keyboard</AppText>
      <Panel main label="Mouse">
        <View>
          {mouse.map((one) => (
            <Line key={one.does} label={one.does} value={one.with} />
          ))}
        </View>
      </Panel>
      <Panel label="Keyboard">
        <View>
          {shortcuts.map((one) =>
            'page' in one && one.page === '/player' && !hasPlayer ? null : (
              <Line key={one.key} label={one.label} value={sayKeys(one)} />
            ),
          )}
        </View>
      </Panel>
    </Screen>
  );
}
