import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { SettingSheet } from '@/features/settings/components/SettingsList';
import { Button } from '@/ui/Button';
import { Option } from '@/ui/Inputs';
import { TextField } from '@/ui/TextField';

import { NAME_MAX } from '../api/name';
import { useSaveGender } from '../hooks/useSaveGender';
import { useSaveName } from '../hooks/useSaveName';
import type { Gender } from '../profile';
import { ErrorNote } from './parts';

/** The name of the profile. Mount it anew for each opening, so it starts from the saved one. */
export function NameSheet({
  uid,
  name,
  visible,
  onClose,
}: {
  uid: string;
  name: string;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState(name);
  const save = useSaveName(uid);
  const next = typed.trim();
  return (
    <SettingSheet visible={visible} onClose={onClose} title={t('app.profile.name')}>
      <TextField
        label={t('app.profile.name')}
        value={typed}
        onChangeText={setTyped}
        autoCapitalize="words"
        autoComplete="name"
        maxLength={NAME_MAX}
        testID="profile-name-input"
      />
      {save.isError ? <ErrorNote message={t('app.profile.saveFailed')} /> : null}
      <Button
        fill
        label={t('common.save')}
        loading={save.isPending}
        disabled={!next || next === name}
        onPress={() => save.mutate(next, { onSuccess: onClose })}
        testID="profile-name-save"
      />
    </SettingSheet>
  );
}

/** Brother or sister: Jumu'ah and Rayhanah follow it. */
export function GenderSheet({
  uid,
  gender,
  visible,
  onClose,
}: {
  uid: string;
  gender: Gender | null;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveGender(uid);
  return (
    <SettingSheet visible={visible} onClose={onClose} title={t('app.profile.gender')}>
      <View
        className="gap-2"
        accessibilityRole="radiogroup"
        accessibilityLabel={t('app.profile.gender')}
      >
        {(['male', 'female'] as const).map((g) => (
          <Option
            key={g}
            label={t(g === 'male' ? 'genderGate.brother' : 'genderGate.sister')}
            selected={gender === g}
            onPress={() => {
              if (save.isPending) return;
              if (g === gender) onClose();
              else save.mutate(g, { onSuccess: onClose });
            }}
            testID={`profile-gender-${g}`}
          />
        ))}
      </View>
      {save.isError ? <ErrorNote message={t('app.profile.saveFailed')} /> : null}
    </SettingSheet>
  );
}
