/** The menu of a map. */

import { tidyAll } from '@/domain/maps/tidy';
import { readSheet, sheetFor, type GameMap } from '@/domain/maps/map';
import { useJournal } from '@/state/journal-context';

import { LayerChips } from './layer-chips';
import { useGround } from './map-view';
import { Menu, type MenuItem } from '@/components/ui/menu';
import { useUndo } from '@/components/ui/undo';
import { convertMap, drawMap, writeMap } from '@/components/journal/world-links';

/** What can be done with a map wherever it shows. All of it can be undone. */
export function useMapActions(map: GameMap, onDeleted?: () => void): MenuItem[] {
  const { maps } = useJournal();
  const offerUndo = useUndo();
  const { id, gameId, name, drawing } = map;
  // Without the canvas, because a picture that is taken away leaves a sheet of its own size.
  const { size } = useGround(map.pictureId === '' ? null : map.pictureId);
  // A hidden map comes without what is on it.
  const isHidden = map.pictureId === '';
  const attempt = (save: () => Promise<unknown>, then: () => void) =>
    void save().then(then, () => offerUndo("That didn't save", save, 'Try again'));
  const redraw = (next: typeof drawing, said: string) =>
    attempt(
      () => maps.draw(id, next),
      () => offerUndo(said, () => maps.draw(id, drawing)),
    );
  const remove = () =>
    attempt(
      () => maps.remove(id),
      () => {
        offerUndo(`Deleted ${name}`, () => maps.restore(id));
        onDeleted?.();
      },
    );
  return [
    ...(isHidden ? [] : [{ label: 'Draw', onPress: () => drawMap(gameId, id) }]),
    ...(drawing?.shapes.some(({ kind }) => kind === 'pen')
      ? [
          {
            label: 'Turn lines into rooms',
            onPress: () => redraw(tidyAll(drawing), 'Turned the lines into rooms'),
          },
        ]
      : []),
    ...(drawing ? [{ label: 'Erase drawing', onPress: () => redraw(null, 'Erased the drawing') }] : []),
    ...(size && !isHidden && !readSheet(map.pictureId)
      ? [{ label: 'Turn picture into rooms', onPress: () => convertMap(gameId, id) }]
      : []),
    // What was drawn over it, the pins and the fog all stay where they are.
    ...(size && !isHidden && !readSheet(map.pictureId)
      ? [
          {
            label: 'Remove picture',
            onPress: () =>
              attempt(
                () => maps.edit(id, name, sheetFor(size)),
                () =>
                  offerUndo('Removed the picture. Your drawing and pins stay', () =>
                    maps.edit(id, name, map.pictureId),
                  ),
              ),
          },
        ]
      : []),
    { label: 'Change name or picture', onPress: () => writeMap(gameId, { map: id }) },
    { label: 'Delete map', onPress: remove },
  ];
}

type Props = { map: GameMap; onClose: () => void };

/** The options of a map in a list. */
export function MapMenu({ map, onClose }: Props) {
  return (
    <Menu title={map.name} items={useMapActions(map)} onClose={onClose}>
      <LayerChips map={map} />
    </Menu>
  );
}
