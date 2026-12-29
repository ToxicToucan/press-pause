/** Turns a drawing on the page into a picture file. */

import { useRef } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import type Svg from 'react-native-svg';

import { ValidationError } from '@/domain/basics/errors';
import type { Size } from '@/domain/pictures/picture';
import { sharePicture } from '@/state/files/backup-files';

/** The drawing as a PNG in base64. iOS draws it as big as it is on the page, so another size leaves white edges. */
const toPng = (svg: Svg | null, size: Size) =>
  new Promise<string>((resolve, reject) => {
    const fail = () => reject(new ValidationError("The picture couldn't be made. Try again."));
    if (!svg) return fail();
    // It never answers when the drawing is gone.
    const waiting = setTimeout(fail, 10_000);
    svg.toDataURL((data) => {
      clearTimeout(waiting);
      if (data) resolve(data.replace(/\s/g, ''));
      else fail();
    }, size);
  });

/** For a drawing the player shares. Put `ref` on the Svg and `onLayout` on the view it fills. */
export function useDrawing(atFirst: Size) {
  const ref = useRef<Svg>(null);
  const drawn = useRef(atFirst);
  return {
    ref,
    onLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
      drawn.current = {
        width: Math.floor(layout.width),
        height: Math.floor(layout.height),
      };
    },
    /** Opens the share sheet with what is on the page. */
    share: async (name: string) => sharePicture(name, await toPng(ref.current, drawn.current)),
  };
}
