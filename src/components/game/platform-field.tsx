/** Picks what a game is played on. */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { findPlatforms, isSamePlatform, platformGroups, platformsOn } from '@/domain/games/platform';
import { buzz } from '@/state/haptics';
import { useGames } from '@/state/records';
import { space, useStyles, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { Menu } from '@/components/ui/menu';

type Props = { value: string; onChange: (platform: string | null) => void };

/** What a game is played on. It opens a list, and one that isn't there can be typed. */
export function PlatformField({ value, onChange }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const picked = value.trim();
  return (
    <View style={styles.field}>
      <AppText variant="small">Platform</AppText>
      <Button
        label={picked || 'Pick a platform'}
        accessibilityLabel={`Platform, ${picked || 'none yet'}`}
        kind="quiet"
        onPress={() => setIsOpen(true)}
      />
      {isOpen && (
        <PlatformList
          picked={picked}
          onClose={() => setIsOpen(false)}
          onPick={(platform) => {
            setIsOpen(false);
            buzz('pick');
            onChange(platform);
          }}
        />
      )}
    </View>
  );
}

/** So many of the player's own are on top. */
const mostOwn = 5;

type ListProps = { picked: string; onClose: () => void; onPick: (platform: string | null) => void };

/** The list that opens, with the systems of the player's own games on top. */
function PlatformList({ picked, onClose, onPick }: ListProps) {
  const games = useGames() ?? [];
  const [typed, setTyped] = useState('');
  const words = typed.trim();
  const found = findPlatforms(words, platformsOn(games, games.length));
  const isNew = words !== '' && !found.some((name) => isSamePlatform(name, words));
  // The platforms of the player's own games come first, since the next game is most likely on one of them.
  const own = platformsOn(games, mostOwn);
  const groups = Object.entries({ ...(own.length > 0 && { 'On your games': own }), ...platformGroups });
  // The same rows for what was found and for every group.
  const rows = (names: readonly string[]) =>
    names.map((name) => (
      <PlatformRow
        key={name}
        name={name}
        isPicked={picked !== '' && isSamePlatform(name, picked)}
        onPress={() => onPick(name)}
      />
    ));
  return (
    <Menu title="Which platform?" finds onClose={onClose}>
      <Field
        label="Find or type a platform"
        finds
        hideLabel
        placeholder="Find or type one"
        returnKeyType="done"
        clearButtonMode="while-editing"
        value={typed}
        onChangeText={setTyped}
      />
      {words ? (
        <View accessibilityRole="radiogroup">
          {rows(found)}
          {isNew && <PlatformRow name={`Use "${words}"`} isPicked={false} onPress={() => onPick(words)} />}
        </View>
      ) : (
        <>
          {picked !== '' && <Button label="No platform" kind="quiet" onPress={() => onPick(null)} />}
          {groups.map(([name, names]) => (
            <View key={name} accessibilityRole="radiogroup" accessibilityLabel={name}>
              <AppText variant="small" accessibilityRole="header">
                {name}
              </AppText>
              {rows(names)}
            </View>
          ))}
        </>
      )}
    </Menu>
  );
}

type RowProps = { name: string; isPicked: boolean; onPress: () => void };

/** One platform to pick. */
function PlatformRow({ name, isPicked, onPress }: RowProps) {
  const themed = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: isPicked }}
      aria-checked={isPicked}
      onPress={onPress}
      style={({ pressed }) => [styles.row, isPicked && themed.picked, pressed && styles.pressed]}>
      <AppText tone={isPicked ? 'onSelected' : 'text'}>{name}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs },
  row: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  pressed: { opacity: 0.6 },
});

const makeStyles = ({ colors }: Theme) => StyleSheet.create({ picked: { backgroundColor: colors.selected } });
