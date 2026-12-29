/** The licenses of what others made. */

import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import credits from '@/assets/credits.json';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { space } from '@/theme';

type Item = { name: string; license: string; text?: number };

/** Everyone whose work is in the app, with the license each of them asks to go along. */
export default function CreditsScreen() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Credits</AppText>
      <AppText>
        This app uses work by these people. They didn&apos;t make or approve it. Tap a name to read its
        license.
      </AppText>
      {credits.groups.map(({ title, items }) => (
        <Panel key={title} label={title} note={String(items.length)}>
          <View>
            {items.map(({ name, license, text }: Item) => {
              const isOpen = open === name;
              return (
                <View key={name}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${name}, ${license}`}
                    accessibilityState={{ expanded: isOpen, disabled: text === undefined }}
                    disabled={text === undefined}
                    onPress={() => setOpen(isOpen ? null : name)}
                    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                    <AppText>{name}</AppText>
                    <AppText variant="small">{license}</AppText>
                  </Pressable>
                  {isOpen && text !== undefined && (
                    <AppText variant="small" selectable>
                      {credits.texts[text]}
                    </AppText>
                  )}
                </View>
              );
            })}
          </View>
        </Panel>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 44, justifyContent: 'center', paddingVertical: space.xs },
  pressed: { opacity: 0.6 },
});
