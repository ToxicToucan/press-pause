import type { Ref } from 'react';
import Svg, { G, Path, Rect, Text } from 'react-native-svg';

import { appInfo } from '@/config/app-info';
import { describePlayTime } from '@/domain/session';
import { describeHours, fitTitle, type YearPicture } from '@/domain/year-picture';
import { useTheme } from '@/theme';

/** Points. Sharing it gives as many pixels as the phone's screen has for these. */
export const pictureSize = { width: 360, height: 450 };

const rowsShown = 5;
const left = 34;
const right = 326;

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
  const patch = heading.length * 10.5 + 16;
  const more = rows.length - rowsShown;
  return (
    <Svg ref={ref} width="100%" height="100%" viewBox={`0 0 ${pictureSize.width} ${pictureSize.height}`}>
      <Rect width={pictureSize.width} height={pictureSize.height} fill={colors.background} />
      <Rect x={20} y={20} width={328} height={418} fill={colors.shadow} />
      <Rect
        x={17}
        y={17}
        width={326}
        height={416}
        fill={colors.surface}
        stroke={colors.mainLine}
        strokeWidth={2}
      />
      <Rect x={18} y={18} width={324} height={34} fill={colors.header} />
      {[0, 1, 2, 3].map((line) => (
        <Rect key={line} x={24} y={26 + line * 6} width={312} height={2} fill={colors.mainStripe} />
      ))}
      <Rect x={180 - patch / 2} y={18} width={patch} height={34} fill={colors.header} />
      <Rect x={18} y={52} width={324} height={2} fill={colors.mainLine} />
      <Text x={180} y={41} textAnchor="middle" fill={colors.mainTitle} {...title}>
        {heading}
      </Text>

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
      <Text x={right} y={418} textAnchor="end" fill={colors.textMuted} {...title}>
        {appInfo.name}
      </Text>
      {/* The same two bookmarks as PauseMark. */}
      <Path
        transform={`translate(${right - appInfo.name.length * 10.5 - 22} 405)`}
        fill={colors.mark}
        d="M0 0h6v16h-1v-1h-1v-1h-2v1h-1v1h-1zM8 0h6v16h-1v-1h-1v-1h-2v1h-1v1h-1z"
      />
    </Svg>
  );
}
