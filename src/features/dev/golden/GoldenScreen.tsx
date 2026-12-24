import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { replayBengali, replayDays, replayEvents, replayMonths } from './calendar';
import { replayCertain, replayFastingDay, replayRamadanWindow, replaySpecialDays } from './fasting';
import { replayCountry, replayResolve, replayToday, type GoldenPart } from './hijri';
import { withSavedPlace } from './place';

// Development only (task P2-09). Replays core's golden vectors on this phone's engine (Hermes). Any difference is a
// fiqh-level finding: stop and report it to the web repo, never adjust the app.
export function GoldenScreen() {
  const [parts, setParts] = useState<GoldenPart[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    try {
      setError(null);
      setParts([
        replayResolve(),
        replayCountry(),
        await replayToday(withSavedPlace),
        replayFastingDay(),
        replaySpecialDays(),
        replayRamadanWindow(),
        replayCertain(),
        replayBengali(),
        replayDays(),
        replayMonths(),
        replayEvents(),
      ]);
    } catch (e) {
      setError(String(e));
    }
  };

  const total = parts?.reduce((n, p) => n + p.diffs.length, 0) ?? 0;
  return (
    <Screen scroll>
      <Text variant="h1">Golden vectors (dev)</Text>
      <Text variant="small" tone="muted">
        {`Development only. Core's Hijri, fasting and calendar fixtures on this engine. Phone zone: ${
          Intl.DateTimeFormat().resolvedOptions().timeZone
        }. Intl.DisplayNames: ${
          typeof (Intl as { DisplayNames?: unknown }).DisplayNames === 'function'
            ? 'present'
            : 'absent'
        }.`}
      </Text>
      <Button label="Run the golden vectors" onPress={run} testID="golden-run" />
      {error ? (
        <Text variant="small" tone="danger" testID="golden-error">
          {error}
        </Text>
      ) : null}
      {parts ? (
        <View className="gap-3" testID="golden-result">
          <Text weight="bold" tone={total ? 'danger' : 'emerald'}>
            {total ? `DIFFERENCES FOUND` : 'Zero differences'}
          </Text>
          {parts.map((p) => (
            <View key={p.part} className="gap-1">
              <Text variant="small" weight="semibold">
                {`${p.part}: ${p.checked} checked, ${p.diffs.length ? `${p.diffs.length} differ` : 'all match'}`}
              </Text>
              {p.skipped ? (
                <Text variant="caption" tone="muted">
                  {`Skipped: ${p.skipped}`}
                </Text>
              ) : null}
              {p.diffs.map((d) => (
                <Text key={d} variant="caption" tone="danger">
                  {d}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
