/** Look and feel. */

import { router } from 'expo-router';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { isDesktop } from '@/config/desktop';
import { phoneName } from '@/config/phone';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { CaseSounds } from '@/components/options/case-sounds';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { SwitchRow } from '@/components/ui/switch-row';
import { useSwitchSetting } from '@/components/ui/use-switch-setting';
import { shelfLooks } from '@/domain/shelves/bookcase';
import {
  gamePictures,
  useBuzz,
  useSoundsOn,
  useCaseSound,
  useCoverGlow,
  useShelfGlow,
  useCoverPercent,
  useEasyText,
  useGamePicture,
  usePlayerOn,
  useSavedTheme,
  useShelfStyle,
  useTrashBinOn,
} from '@/state/preferences';
import { choiceName } from '@/theme';

/** How the app looks and feels. */
export default function LookScreen() {
  const choice = useSavedTheme();
  const picture = useGamePicture();
  const glow = useCoverGlow();
  const shelfGlow = useShelfGlow();
  const percent = useCoverPercent();
  const easy = useEasyText();
  const buzz = useBuzz();
  const sounds = useSoundsOn();
  const caseSound = useCaseSound();
  const bin = useTrashBinOn();
  const player = usePlayerOn();
  const shelves = useShelfStyle();
  const turn = useSwitchSetting();
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Look and feel</AppText>
      <Panel main label="Look">
        <View>
          <LinkRow
            label="Colors"
            value={choice && choiceName(choice)}
            onPress={() => router.push('/colors')}
          />
          <LinkRow
            label="Game page"
            value={picture && gamePictures[picture]}
            onPress={() => router.push('/game-page')}
          />
          <LinkRow
            label="Shelves"
            value={shelves && shelfLooks[shelves.look]}
            onPress={() => router.push('/shelves')}
          />
          <SwitchRow
            label="Color glow in the bookcase"
            hint="Each box then glows in the color of its play state. A selected one is always white."
            on={shelfGlow}
            onChange={(on) => turn('shelfGlow', on)}
          />
          <SwitchRow
            label="Color glow in the list"
            hint="Also without the bookcase."
            on={glow}
            onChange={(on) => turn('coverGlow', on)}
          />
          <SwitchRow
            label="Ratings in % on covers"
            hint="Covers then say 87% instead of showing stars. Other pages keep the stars."
            on={percent}
            onChange={(on) => turn('coverPercent', on)}
          />
          <SwitchRow
            label="Easy-to-read text"
            hint="Swaps the pixel letters in notes and lists for plainer ones."
            on={easy}
            onChange={(on) => turn('easyText', on)}
          />
        </View>
        <AppText variant="small">
          Easy-to-read text swaps the pixel letters in notes and lists for plainer ones.
        </AppText>
      </Panel>
      <Panel label="Feel">
        {!isDesktop && (
          <SwitchRow
            label="Buzz on taps and holds"
            hint="A light tap from the phone when you hold or tick something."
            on={buzz}
            onChange={(on) => turn('buzz', on)}
          />
        )}
        <SwitchRow
          label="Small sounds"
          hint="Cloth, cards, wood and leather when you move, open and save things, and a pencil for a tick."
          on={sounds}
          onChange={(on) => turn('sounds', on)}
        />
        <AppText variant="small">
          Cloth, cards, wood and leather when you move, open and save things, and a pencil for a tick. In
          silent mode the {phoneName} plays none.
        </AppText>
        {sounds && <CaseSounds picked={caseSound} />}
      </Panel>
      <Panel label="Dragging">
        <SwitchRow
          label="Trash bin while dragging"
          hint="What you let go over it is deleted, hidden or taken out, with Undo."
          on={bin}
          onChange={(on) => turn('trashBin', on)}
        />
        <AppText variant="small">
          While you drag something, a bin comes out of the corner. Drop it there to delete, hide or take it
          out. Without the bin, Delete is in the menus.
        </AppText>
      </Panel>
      <Panel label="Your player">
        <SwitchRow
          label="Player, levels and badges"
          hint="Turning this off also takes the Player tab away."
          on={player}
          onChange={(on) => turn('player', on)}
        />
        <AppText variant="small">
          Off takes the Player tab away. Finished games still count, so nothing is lost if you turn it back
          on.
        </AppText>
      </Panel>
    </Screen>
  );
}
