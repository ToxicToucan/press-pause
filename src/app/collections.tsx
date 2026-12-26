import { router } from 'expo-router';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { LinkRow } from '@/components/link-row';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useCollections } from '@/state/journal-provider';

export default function CollectionsScreen() {
  const collections = useCollections();
  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Collections</AppText>
      <Panel main list={collections?.length} label="Your collections">
        <AppText variant="small">
          Name them anything. A game can be in as many as you like, and they show up under Show on Home.
        </AppText>
        <View>
          {collections?.map(({ id, name, gameIds }) => (
            <LinkRow
              key={id}
              label={name}
              value={String(gameIds.length)}
              onPress={() => router.push({ pathname: '/collection', params: { id } })}
            />
          ))}
        </View>
        <Button label="New collection" kind="quiet" onPress={() => router.push('/collection')} />
      </Panel>
    </Screen>
  );
}
