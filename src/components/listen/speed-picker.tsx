/** How fast Listen talks. */

import { voiceSpeeds, type VoiceSpeed } from '@/domain/listen/voice';

import { Chip, Chips } from '@/components/ui/chip';

type Props = { speed: VoiceSpeed; onPick: (speed: VoiceSpeed) => void };

/** How fast Listen talks. The choice is kept for next time. */
export function SpeedPicker({ speed, onPick }: Props) {
  return (
    <Chips accessibilityRole="radiogroup" accessibilityLabel="Speed">
      {(Object.keys(voiceSpeeds) as VoiceSpeed[]).map((id) => (
        <Chip
          key={id}
          role="radio"
          label={voiceSpeeds[id].label}
          accessibilityLabel={`Speed, ${voiceSpeeds[id].spoken}`}
          selected={id === speed}
          onPress={() => onPick(id)}
        />
      ))}
    </Chips>
  );
}
