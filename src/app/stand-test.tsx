import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { Board } from '@/components/bookcase/board';
import { RestingBox, type BoxLooks } from '@/components/bookcase/box';
import { ConsolePicture, screenPixel } from '@/components/bookcase/console-picture';
import { IntoConsole } from '@/components/bookcase/into-console';
import { packagingOf, sizeOfBox } from '@/components/bookcase/packaging';
import { Stand, type StandHandle, type StandSpots } from '@/components/bookcase/stand';
import { consoleArtOf } from '@/domain/console-art';
import type { Rect } from '@/domain/into-console';
import { layStand } from '@/domain/stand';

const systems = ['Nintendo Entertainment System', 'Nintendo 64', 'Game Boy Color', 'PlayStation', 'PlayStation 2', 'PlayStation 5', 'Xbox 360', 'Xbox Series S', 'Dreamcast', 'PC'];
const picture = (
  <View style={{ aspectRatio: 56 / 75, backgroundColor: '#2f5f8a' }}>
    <View style={{ position: 'absolute', left: '20%', top: '12%', width: '60%', aspectRatio: 1, borderRadius: 99, backgroundColor: '#e3b23c' }} />
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '35%', backgroundColor: '#c0432f' }} />
  </View>
);

/** Only for trying the stand. Never merged. */
export default function StandTest() {
  const { all } = useLocalSearchParams<{ all?: string }>();
  const { width } = useWindowDimensions();
  return (
    <ScrollView style={{ backgroundColor: '#cbbf9f' }} contentContainerStyle={{ paddingTop: 70 }}>
      {(all ? [all] : systems).map((system) => (
        <One key={system} system={system} room={width - 24} />
      ))}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {systems.map((system) => (
          <ConsolePicture key={system} art={consoleArtOf(system, true)!} width={60} />
        ))}
      </View>
    </ScrollView>
  );
}

function One({ system, room }: { system: string; room: number }) {
  const art = consoleArtOf(system, true)!;
  const game = { title: 'Lantern', platform: system, releaseYear: 1999 };
  const size = sizeOfBox(game, 90, true);
  const looks: BoxLooks = { id: system, title: 'Lantern', facts: ['X', '1999'], colors: ['#2f5f8a', '#c0432f', '#f3eee1', '#1b2430'], rim: '#26221c', picture, ...packagingOf(game, true) };
  const layout = layStand(90, art, screenPixel(), room);
  const [isIn, setIn] = useState(false);
  const [lidUp, setLidUp] = useState(false);
  const [goes, setGoes] = useState<{ start: Rect; spots: StandSpots; off: { x: number; y: number } } | null>(null);
  const stand = useRef<StandHandle>(null);
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const go = async () => {
    const spots = await stand.current?.find();
    root.current?.measureInWindow((x, y) => {
      if (!spots?.console) return;
      setIn(false);
      const start = { x: x + layout.boxX - 45, y: y + layout.height - layout.boxUp - size.height, width: 90, height: size.height };
      setGoes({ start, spots, off: { x, y } });
    });
  };
  const { height } = useWindowDimensions();
  return (
    <View style={{ marginTop: 60, zIndex: goes ? 9 : 0 }}>
      <Text>{system}</Text>
      <Board>
        <View ref={root} style={{ marginLeft: 8, marginBottom: 32 }}>
          <Stand ref={stand} layout={layout} art={art} title={isIn || goes ? 'Lantern' : 'Lantern'} picture={picture} isIn={isIn} isOn={isIn} isLidUp={lidUp} plate="Yesterday" onPlay={go} onPick={go} />
          {!goes && (
            <View pointerEvents="none" style={{ position: 'absolute', left: layout.boxX, bottom: layout.boxUp + size.height / 2 }}>
              <RestingBox looks={looks} size={size} pose="cover" />
            </View>
          )}
          {goes && (
            <View style={{ position: 'absolute', left: -goes.off.x, top: -goes.off.y, width: room + 24, height }}>
              <IntoConsole art={art} looks={looks} size={size} caseWidth={90} start={goes.start} console={goes.spots.console!} onLidUp={() => setLidUp(true)} onIn={() => { setLidUp(false); setGoes(null); setIn(true); }} />
            </View>
          )}
        </View>
      </Board>
    </View>
  );
}
