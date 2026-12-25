import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { useQuranSummary, useQuranWrites } from '../hooks/useQuranSummary';
import { quranWrites } from '../writesStore';

// Development only: the account's Quran numbers and the writes no screen makes yet (P6-07 to P6-09).

export function QuranNumbers() {
  const { data, isFetching } = useQuranSummary();
  const { ops, dropped } = useQuranWrites();
  const w = quranWrites();
  const at = data?.profile.currentAyah ?? 0;
  const saved = data?.bookmarks.some((b) => b.surah === 2 && b.ayah === 255) ?? false;
  const lines = data
    ? [
        `today ${data.todayAyat} of ${data.profile.dailyGoalAyat}, met ${data.goalMet}`,
        `khatam ${at}, started ${data.profile.khatamStartedAt !== null}`,
        `streak ${data.streak}, 2:255 saved ${saved}`,
        `places ${JSON.stringify(data.profile.readerPos)}`,
      ]
    : ['no copy'];
  return (
    <Screen testID="quran-numbers">
      <Text variant="h1">Quran numbers (dev)</Text>
      {[...lines, `unsent ${ops.length}, dropped ${dropped}, reading ${isFetching}`].map((l) => (
        <Text key={l}>{l}</Text>
      ))}
      <Button label="Goal 5" onPress={() => void w.setProfile({ dailyGoalAyat: 5 })} />
      <Button label="Start khatam" onPress={() => void w.startKhatam()} />
      <Button
        label="Khatam: next āyah of 1"
        disabled={at > 6}
        onPress={() => void w.readAyat({ surah: 1, track: 'khatam', ayat: [at + 1] })}
      />
      <Button
        label="Read 112"
        onPress={() => void w.readAyat({ surah: 112, track: 'read', ayat: [1, 2, 3, 4] })}
      />
      <Button
        label="Bookmark 2:255"
        onPress={() => void w.setBookmark({ surah: 2, ayah: 255, saved: !saved })}
      />
      <Button
        label="Reset khatam"
        onPress={() => void w.resetKhatam().catch((e: Error) => console.warn(e.message))}
      />
    </Screen>
  );
}
