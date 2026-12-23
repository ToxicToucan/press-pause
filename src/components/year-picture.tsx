import type { Ref } from 'react';
import Svg, { G, Rect, Text } from 'react-native-svg';

import { describePlayTime } from '@/domain/session';
import { describeHours, fitTitle, type YearPicture } from '@/domain/year-picture';
import { useTheme } from '@/theme';

import { pictureEdges, PictureWindow } from './picture-window';

/** The units it is drawn in. On the page it can be larger or smaller. */
export const pictureSize = { width: pictureEdges.width, height: 450 };

const rowsShown = 5;
const { left, right } = pictureEdges;

/** Everything on it in words, for VoiceOver. */
export function describePicture({ year, minutes, played, finished, rows }: YearPicture): string {
  return [
    `${year} in games`,
    minutes !== null && `${describeHours(minutes)} played`,
    `${played} ${played === 1 ? 'game' : 'games'}`,
    finished > 0 && `${finished} finished`,
    ...rows
      .slice(0, rowsShown)
      .map(({ title, minutes: time }) => (time === null ? title : `${title}, ${describePlayTime(time)}`)),
  ]
    .filter(Boolean)
    .join('. ');
}

/** One year as a window from an old computer, drawn as a single picture so that it can be shared. */
export function YearCard({ picture, ref }: { picture: YearPicture; ref: Ref<Svg> }) {
  const { colors, type, letterWidth } = useTheme();
  const { year, minutes, played, finished, rows } = picture;
  const heading = `${year} in games`;
  const longest = Math.max(1, ...rows.map((row) => row.minutes ?? 0));
  const facts = [
    minutes !== null && [describeHours(minutes), 'played'],
    [String(played), played === 1 ? 'game' : 'games'],
    finished > 0 && [String(finished), 'finished'],
  ].filter((fact): fact is string[] => Boolean(fact));
  // Each starts after the one before it, however long that is.
  const starts = facts.map((_, index) =>
    facts
      .slice(0, index)
      .reduce(
        (x, [value, label]) => x + Math.max(value.length * 17.5, label.length * letterWidth) + 24,
        left,
      ),
  );
  const title = { fontFamily: type.label.fontFamily, fontSize: 16.5 };
  const body = {
    fontFamily: type.body.fontFamily,
    fontSize: type.body.fontSize,
  };
  const more = rows.length - rowsShown;
  return (
    <Svg ref={ref} width="100%" height="100%" viewBox={`0 0 ${pictureSize.width} ${pictureSize.height}`}>
      <PictureWindow heading={heading} height={pictureSize.height} />

      {facts.map(([value, label], index) => (
        <G key={label}>
          <Text x={starts[index]} y={92} fill={colors.text} fontFamily={title.fontFamily} fontSize={27.5}>
            {value}
          </Text>
          <Text x={starts[index]} y={113} fill={colors.textMuted} {...body}>
            {label}
          </Text>
        </G>
      ))}

      {rows.slice(0, rowsShown).map((row, index) => {
        const y = 154 + index * 46;
        const hasTime = row.minutes !== null;
        return (
          <G key={row.id}>
            <Text x={left} y={y} fill={colors.text} {...body}>
              {fitTitle(row.title, hasTime ? 24 : 34)}
            </Text>
            {row.minutes !== null && (
              <>
                <Text x={right} y={y} textAnchor="end" fill={colors.textMuted} {...body}>
                  {describeHours(row.minutes)}
                </Text>
                <Rect
                  x={left}
                  y={y + 9}
                  width={Math.max(2, ((right - left) * row.minutes) / longest)}
                  height={10}
                  fill={colors.accent}
                />
              </>
            )}
          </G>
        );
      })}

      {more > 0 && (
        <Text x={left} y={418} fill={colors.textMuted} {...body}>
          {`and ${more} more`}
        </Text>
      )}
    </Svg>
  );
}
