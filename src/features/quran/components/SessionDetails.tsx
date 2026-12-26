import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ApiError } from '@/lib/api/errors';
import { Icon } from '@/ui/Icon';
import { Dialog } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { quranWrites } from '../writesStore';
import { SwitchRow } from './ReciteChoices';

/**
 * Privacy of the session history (web `SessionDetailsSettings`): keep what each session held, or only its time. The choice also
 * works without a connection; clearing does not, and cannot be undone, so it asks first.
 */
export function SessionDetails({ on, onCleared }: { on: boolean; onCleared: () => void }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  const choose = (sessionDetails: boolean) => {
    setFailed(false);
    quranWrites()
      .setProfile({ sessionDetails })
      .catch(() => setFailed(true));
  };
  const close = () => {
    if (busy) return;
    setAsking(false);
    setProblem(undefined);
  };
  const clear = async () => {
    setBusy(true);
    setProblem(undefined);
    try {
      await quranWrites().clearSessionDetails();
      setAsking(false);
      onCleared();
    } catch (e) {
      const offline = e instanceof ApiError && e.kind === 'network';
      setProblem(t(offline ? 'salatTracker.needsConnection' : 'quranSettings.sessionDetailsFail'));
    }
    setBusy(false);
  };

  return (
    <View className="gap-1">
      <SwitchRow
        title={t('quranSettings.sessionDetailsTitle')}
        detail={t('quranSettings.sessionDetailsDesc')}
        value={on}
        onChange={choose}
        testID="session-details"
      />
      {failed ? (
        <Text variant="small" tone="danger" accessibilityRole="alert">
          {t('quranSettings.sessionDetailsFail')}
        </Text>
      ) : null}
      {/* Not a `Button`: its label does not wrap, and this one is cut off at large text. */}
      <PressableScale
        onPress={() => setAsking(true)}
        accessibilityRole="button"
        accessibilityLabel={t('quranSettings.clearDetails')}
        testID="session-details-clear"
        className="min-h-tap flex-row items-center gap-2 py-2"
      >
        <Icon name="trash" size={18} />
        <Text variant="small" weight="semibold" className="flex-1">
          {t('quranSettings.clearDetails')}
        </Text>
      </PressableScale>
      <Dialog
        visible={asking}
        onClose={close}
        title={t('quranSettings.clearDetailsTitle')}
        message={t('quranSettings.clearDetailsMsg')}
        note={problem}
        actions={[
          {
            label: t('quranSettings.clearDetailsYes'),
            variant: 'danger',
            loading: busy,
            onPress: () => void clear(),
            testID: 'session-details-clear-yes',
          },
          { label: t('common.cancel'), disabled: busy, onPress: close },
        ]}
      />
    </View>
  );
}
