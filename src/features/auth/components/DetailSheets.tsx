import { countryCodeFromName, PROFILE_COUNTRY_CODES, regionCountry } from '@bustandeen/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { countryNameIn } from '@/features/hijri/logic/format';
import { SettingSheet } from '@/features/settings/components/SettingsList';
import { useLang, type Lang } from '@/features/settings/langStore';
import { calendarDay } from '@/lib/days';
import { digits } from '@/lib/format';
import { Button } from '@/ui/Button';
import { Option } from '@/ui/Inputs';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { DETAIL_MAX } from '../api/details';
import { AVATAR_GROUPS, AVATARS, type AvatarId } from '../content/avatars';
import { useSaveAvatar, useSaveDetails } from '../hooks/useProfileDetails';
import { birthDateOf } from '../logic/birthDate';
import { ErrorNote } from './parts';
import { AvatarDisc } from './ProfilePicture';

// What can be changed on the profile page besides the name and gender (`ProfileSheets`). Mount each anew for each opening, so
// it starts from what is saved.

interface SheetProps {
  uid: string;
  visible: boolean;
  onClose: () => void;
}

const LABEL = {
  occupation: 'app.profile.occupation',
  bio: 'app.profile.bio',
  city: 'app.profile.city',
} as const;

/** One text of the profile; empty removes it. */
export function TextSheet({
  uid,
  field,
  value,
  visible,
  onClose,
}: SheetProps & { field: keyof typeof LABEL; value: string }) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState(value);
  const save = useSaveDetails(uid);
  const next = typed.trim();
  const long = field === 'bio';
  return (
    <SettingSheet visible={visible} onClose={onClose} title={t(LABEL[field])}>
      <TextField
        label={long ? t('app.profile.bioHint') : t(LABEL[field])}
        value={typed}
        onChangeText={setTyped}
        autoCapitalize={long ? 'sentences' : 'words'}
        multiline={long}
        maxLength={DETAIL_MAX[field]}
        testID={`profile-${field}-input`}
      />
      {save.isError ? <ErrorNote message={t('app.profile.saveFailed')} /> : null}
      <Button
        fill
        label={t('common.save')}
        loading={save.isPending}
        disabled={next === value}
        onPress={() => save.mutate({ [field]: next }, { onSuccess: onClose })}
        testID={`profile-${field}-save`}
      />
    </SettingSheet>
  );
}

/** Day, month and year as numbers: a birth year is far to scroll to in a calendar. */
export function BirthDateSheet({ uid, value, visible, onClose }: SheetProps & { value: string }) {
  const { t } = useTranslation();
  const lang = useLang();
  const [year = '', month = '', day = ''] = value.split('-');
  const part = (v: string) => (v ? digits(Number(v), lang) : '');
  const [typed, setTyped] = useState({ day: part(day), month: part(month), year: part(year) });
  const save = useSaveDetails(uid);
  const next = birthDateOf(typed, calendarDay(new Date()));
  const full = !!typed.day && !!typed.month && typed.year.trim().length >= 4;
  return (
    <SettingSheet visible={visible} onClose={onClose} title={t('app.profile.birthDate')}>
      <View className="flex-row gap-3">
        {(['day', 'month', 'year'] as const).map((k) => (
          <View key={k} className="flex-1">
            <TextField
              label={t(`app.profile.${k}`)}
              value={typed[k]}
              onChangeText={(v) => setTyped((x) => ({ ...x, [k]: v }))}
              keyboardType="number-pad"
              maxLength={k === 'year' ? 4 : 2}
              testID={`profile-birth-${k}`}
            />
          </View>
        ))}
      </View>
      {full && !next ? <ErrorNote message={t('app.profile.badDate')} /> : null}
      {save.isError ? <ErrorNote message={t('app.profile.saveFailed')} /> : null}
      <Button
        fill
        label={t('common.save')}
        loading={save.isPending}
        disabled={!next || next === value}
        onPress={() => next && save.mutate({ birthDate: next }, { onSuccess: onClose })}
        testID="profile-birth-save"
      />
      {value ? (
        <Button
          fill
          variant="quiet"
          label={t('app.profile.removeDate')}
          disabled={save.isPending}
          onPress={() => save.mutate({ birthDate: '' }, { onSuccess: onClose })}
          testID="profile-birth-remove"
        />
      ) : null}
    </SettingSheet>
  );
}

/** The country's name in the app's language; one the website does not list is shown as it was written. */
export function countryShown(country: string, lang: Lang): string {
  const code = countryCodeFromName(country);
  const known = code ? countryNameIn(code, lang) : country;
  // A code without a name of its own (Brunei in English) keeps the website's.
  return known === code ? country : known;
}

/** The website's list of countries. Another country takes the city away, as there. */
export function CountrySheet({ uid, value, visible, onClose }: SheetProps & { value: string }) {
  const { t } = useTranslation();
  const lang = useLang();
  const save = useSaveDetails(uid);
  const choose = (country: string) => {
    if (save.isPending) return;
    if (country === value) onClose();
    else save.mutate({ country, city: '' }, { onSuccess: onClose });
  };
  // Where the person is comes first; the list is long.
  const here = regionCountry();
  const first = (name: string) => (PROFILE_COUNTRY_CODES[name] === here ? 0 : 1);
  const list = Object.keys(PROFILE_COUNTRY_CODES)
    .map((name) => ({ name, label: countryShown(name, lang) }))
    .sort((a, b) => first(a.name) - first(b.name) || a.label.localeCompare(b.label, lang));
  return (
    <SettingSheet
      visible={visible}
      onClose={onClose}
      title={t('app.profile.country')}
      note={t('app.profile.countryNote')}
    >
      {save.isError ? <ErrorNote message={t('app.profile.saveFailed')} /> : null}
      <View
        className="gap-2"
        accessibilityRole="radiogroup"
        accessibilityLabel={t('app.profile.country')}
      >
        <Option
          label={t('app.profile.notSet')}
          selected={!value}
          onPress={() => choose('')}
          testID="profile-country-none"
        />
        {list.map(({ name, label }) => (
          <Option
            key={name}
            label={label}
            selected={value === name}
            onPress={() => choose(name)}
            testID={`profile-country-${name}`}
          />
        ))}
      </View>
    </SettingSheet>
  );
}

/** The ready-made pictures (web `AvatarPicker`). No photo can be sent from the app. */
export function PictureSheet({
  uid,
  value,
  photo,
  visible,
  onClose,
}: SheetProps & {
  value?: AvatarId;
  /** They have a photo on the website, which a picture replaces. */
  photo: boolean;
}) {
  const { t } = useTranslation();
  const save = useSaveAvatar(uid);
  const choose = (id: AvatarId | null) => {
    if (save.isPending) return;
    if (id === (value ?? null)) onClose();
    else save.mutate(id, { onSuccess: onClose });
  };
  return (
    <SettingSheet
      visible={visible}
      onClose={onClose}
      title={t('app.profile.choosePicture')}
      note={photo ? t('app.profile.replacesPhoto') : undefined}
    >
      {save.isError ? <ErrorNote message={t('app.profile.saveFailed')} /> : null}
      {AVATAR_GROUPS.map((group) => (
        <View key={group} className="gap-2">
          <Text variant="small" weight="semibold" tone="muted" accessibilityRole="header">
            {t(`app.profile.avatarGroup.${group}`)}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {AVATARS.filter((a) => a.group === group).map(({ id }) => {
              const selected = id === value;
              return (
                <PressableScale
                  key={id}
                  haptic="select"
                  onPress={() => choose(id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, checked: selected }}
                  accessibilityLabel={t(`app.profile.avatar.${id}`)}
                  testID={`profile-avatar-${id}`}
                  className={`rounded-full border-2 p-1 ${selected ? 'border-emerald' : 'border-transparent'}`}
                >
                  <AvatarDisc id={id} size={56} />
                </PressableScale>
              );
            })}
          </View>
        </View>
      ))}
      {value ? (
        <Button
          fill
          variant="quiet"
          label={t('app.profile.useLetter')}
          disabled={save.isPending}
          onPress={() => choose(null)}
          testID="profile-avatar-none"
        />
      ) : null}
    </SettingSheet>
  );
}
