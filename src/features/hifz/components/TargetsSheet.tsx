import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useKeyboardHeight } from '@/features/quran/hooks/useKeyboardHeight';
import { latinDigits } from '@/features/quran/logic/surahSearch';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Button } from '@/ui/Button';
import { Sheet, useToast } from '@/ui/Overlays';
import { TextField } from '@/ui/TextField';

import { NEW_TARGET_MAX, REVISION_TARGET_MAX } from '../logic/writes';
import type { HifzTargets } from '../types';
import { hifzWrites } from '../writesStore';

/** How many new āyāt and revisions a day (web: the panel behind "Edit"). Mount it when it opens. */
export function TargetsSheet({ targets, onClose }: { targets: HifzTargets; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { show } = useToast();
  const keyboard = useKeyboardHeight();
  const [fresh, setFresh] = useState(String(targets.dailyNewTarget));
  const [revision, setRevision] = useState(String(targets.dailyRevisionTarget));

  /** Digits only, and never more than the server takes. */
  const typed = (max: number, set: (v: string) => void) => (v: string) => {
    const n = latinDigits(v).replace(/\D/g, '');
    set(n && String(Math.min(max, Number(n))));
  };
  const save = () =>
    void hifzWrites()
      .setTargets({ dailyNewTarget: Number(fresh), dailyRevisionTarget: Number(revision) })
      .then(onClose, () => show(t('app.signOut.refused'), 'warning'));

  return (
    <Sheet visible onClose={onClose} title={t('hifz.todayTitle')} closeLabel={t('app.closeSheet')}>
      <View className="gap-4" style={{ paddingBottom: 8 + keyboard }}>
        <TextField
          label={t('hifz.newTargetLabel')}
          value={digits(fresh, lang)}
          onChangeText={typed(NEW_TARGET_MAX, setFresh)}
          keyboardType="number-pad"
          selectTextOnFocus
          testID="hifz-new-target"
        />
        <TextField
          label={t('hifz.revisionTargetLabel')}
          value={digits(revision, lang)}
          onChangeText={typed(REVISION_TARGET_MAX, setRevision)}
          keyboardType="number-pad"
          selectTextOnFocus
          testID="hifz-revision-target"
        />
        <Button fill label={t('common.save')} onPress={save} testID="hifz-targets-save" />
      </View>
    </Sheet>
  );
}
