import { router } from 'expo-router';
import { View } from 'react-native';

import type { Entry } from '@/domain/entry';
import { findGroupIds, findGroups, groupOf, type FindGroup } from '@/domain/finds';
import { useEntries } from '@/state/journal-provider';

import { LinkRow } from './link-row';
import { Panel } from './panel';

export const openFinds = (id: string, group: FindGroup) =>
  router.push({ pathname: '/game/[id]/finds/[group]', params: { id, group } });

/** The sections with something in them, and how much. */
export const filledGroups = (entries: Entry[]) =>
  findGroupIds
    .map((group) => ({
      group,
      name: findGroups[group].plural,
      count: entries.filter((entry) => groupOf(entry) === group).length,
    }))
    .filter(({ count }) => count > 0);

/** Codes, items and the rest, each shown once there is one. */
export function FindList({ gameId }: { gameId: string }) {
  const groups = filledGroups(useEntries(gameId) ?? []);
  if (groups.length === 0) return null;
  return (
    <Panel label="Found so far">
      <View>
        {groups.map(({ group, name, count }) => (
          <LinkRow key={group} label={name} value={String(count)} onPress={() => openFinds(gameId, group)} />
        ))}
      </View>
    </Panel>
  );
}
