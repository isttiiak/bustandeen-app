import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { civil } from '@/features/events/logic/text';
import {
  SettingsGroup,
  SettingsRow,
  SwitchSetting,
} from '@/features/settings/components/SettingsList';
import { useLang } from '@/features/settings/langStore';
import { ZikrAccountCard } from '@/features/zikr/components/ZikrAccountCard';
import { useZikrSyncState } from '@/features/zikr/sync';
import { Button } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { PageHead } from '@/ui/PageHead';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import {
  BirthDateSheet,
  countryShown,
  CountrySheet,
  PictureSheet,
  TextSheet,
} from '../components/DetailSheets';
import { GenderCard } from '../components/GenderCard';
import { ProfileHead } from '../components/ProfileHead';
import { GenderSheet, NameSheet } from '../components/ProfileSheets';
import { SignOutButton } from '../components/SignOutButton';
import { ErrorNote } from '../components/parts';
import { useFreshProfile } from '../hooks/useFreshProfile';
import { useBestStreak, useProfileDetails, useSaveDetails } from '../hooks/useProfileDetails';
import { useUnsynced } from '../hooks/useUnsynced';
import type { AuthUser } from '../logic/backend';
import { unsyncedText } from '../logic/unsyncedText';
import { useAskGender, useSavedProfile } from '../profile';
import { appSignOutSync } from '../signOutSync';
import type { AuthStore } from '../store';

type SheetName =
  'picture' | 'name' | 'gender' | 'birthDate' | 'occupation' | 'bio' | 'country' | 'city';

/** Who is signed in: the profile as on the website (owner, 2026-12-31), what is saved with the account, and the account itself (owner, 2026-12-30). Shown by
 *  `SignInScreen` once somebody is signed in. */
export function ProfileScreen({
  store,
  user,
  verified,
}: {
  store: AuthStore;
  user: AuthUser;
  /** The server accepted this sign-in. */
  verified: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const lang = useLang();
  useFreshProfile(store, user.uid, verified);
  const saved = useSavedProfile(user.uid);
  // The profile's name, as on the website, else the sign-in's.
  const name = saved?.name ?? (user.name?.trim() || null);
  const gender = saved?.gender ?? null;
  const unsynced = useUnsynced(appSignOutSync, user.uid);
  const zikr = useZikrSyncState();
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const close = () => setSheet(null);
  const asksGender = useAskGender(user.uid) && verified;
  const { data: details, isError, refetch } = useProfileDetails(verified);
  const bestStreak = useBestStreak(verified);
  const saveEmails = useSaveDetails(user.uid);
  /** One detail: it can be changed once it is known what is saved. */
  const detail = (id: SheetName, icon: IconName, title: string, value: string | undefined) => (
    <SettingsRow
      key={id}
      icon={icon}
      title={title}
      value={value === undefined ? '-' : value || t('app.profile.notSet')}
      onPress={details ? () => setSheet(id) : undefined}
      testID={`profile-${id}`}
    />
  );
  /** For the `key` too: a new sheet for each opening. */
  const opened = (id: SheetName) => `${id}-${sheet === id ? 'open' : 'closed'}`;
  const sheetProps = (id: SheetName) => ({
    uid: user.uid,
    visible: sheet === id,
    onClose: close,
  });
  const allSaved = unsynced?.total === 0 && !unsynced.refusedZikr;
  // Something of the zikr counts waits for the person's word, or could not be saved.
  const zikrAsks = verified && (zikr.guestOffer > 0 || zikr.refused > 0);
  return (
    <Screen scroll testID="profile-page">
      <PageHead
        title={t('app.profile.title')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/more'))}
      />
      <ProfileHead
        name={name}
        email={user.email ?? ''}
        since={saved?.since}
        avatar={saved?.avatar}
        onPicture={() => setSheet('picture')}
        totalZikr={details?.totalZikr ?? null}
        bestStreak={bestStreak}
      />
      {verified ? <GenderCard uid={user.uid} /> : null}
      <SettingsGroup title={t('app.profile.about')}>
        <SettingsRow
          icon="pencil"
          title={t('app.profile.name')}
          value={name ?? t('app.profile.notSet')}
          onPress={() => setSheet('name')}
          testID="profile-name"
        />
        {/* While the card above asks it, the row would only say it twice. */}
        {asksGender ? null : (
          <SettingsRow
            icon="user"
            title={t('app.profile.gender')}
            value={
              gender
                ? t(gender === 'male' ? 'genderGate.brother' : 'genderGate.sister')
                : t('app.profile.notSet')
            }
            onPress={() => setSheet('gender')}
            testID="profile-gender"
          />
        )}
        {detail(
          'birthDate',
          'calendar',
          t('app.profile.birthDate'),
          details &&
            (details.birthDate
              ? civil(details.birthDate, lang, { day: 'numeric', month: 'long', year: 'numeric' })
              : '')
        )}
        {detail('occupation', 'briefcase', t('app.profile.occupation'), details?.occupation)}
        {detail('bio', 'clipboard', t('app.profile.bio'), details?.bio)}
      </SettingsGroup>
      <SettingsGroup title={t('app.profile.whereTitle')}>
        {detail(
          'country',
          'globe',
          t('app.profile.country'),
          details && countryShown(details.country, lang)
        )}
        {detail('city', 'location', t('app.profile.city'), details?.city)}
      </SettingsGroup>
      {isError && !details ? (
        <>
          <ErrorNote message={t('app.profile.noDetails')} />
          <Button
            variant="secondary"
            fill
            label={t('app.profile.retry')}
            onPress={() => void refetch()}
            testID="profile-retry"
          />
        </>
      ) : null}
      <Text variant="small" tone="muted" fullWidth>
        {`${t('app.profile.sameOnWeb')} ${t('app.profile.friendsSee')}`}
      </Text>
      <SettingsGroup title={t('app.profile.savedTitle')}>
        <SettingsRow
          icon="cloud"
          title={t('app.profile.trackers')}
          value={
            !unsynced
              ? undefined
              : allSaved
                ? t('app.profile.allSaved')
                : unsynced.total > 0
                  ? t('app.profile.waiting', { summary: unsyncedText(t, lang, unsynced) })
                  : t('app.zikrSync.refused')
          }
          trailing={allSaved ? <Icon name="check" size={20} color="emerald" /> : null}
          testID="profile-saved"
        />
      </SettingsGroup>
      {zikrAsks ? <ZikrAccountCard /> : null}
      <Text variant="small" tone="muted" fullWidth>
        {t('app.profile.onPhone')}
      </Text>
      {details && details.emailUpdates !== null ? (
        <SettingsGroup title={t('app.profile.emails')}>
          <SwitchSetting
            icon="mail"
            title={t('app.profile.emailUpdates')}
            detail={t('app.profile.emailUpdatesDetail')}
            value={details.emailUpdates}
            onChange={(emailUpdates) => saveEmails.mutate({ emailUpdates })}
            disabled={saveEmails.isPending}
            testID="profile-email-updates"
          >
            {saveEmails.isError ? <ErrorNote message={t('app.profile.saveFailed')} /> : null}
          </SwitchSetting>
        </SettingsGroup>
      ) : null}
      <SettingsGroup title={t('app.profile.account')}>
        <SettingsRow icon="mail" title={t('app.profile.signedInAs')} value={user.email ?? ''}>
          <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
            {t(verified ? 'app.auth.connected' : 'app.auth.connecting')}
          </Text>
        </SettingsRow>
        <SignOutButton key={user.uid} store={store} uid={user.uid} />
        <SettingsRow
          icon="trash"
          title={t('settings.deleteAccount')}
          onPress={() => router.push('/delete-account')}
          danger
          testID="delete-account"
        />
      </SettingsGroup>
      <NameSheet
        key={sheet === 'name' ? 'open' : 'closed'}
        uid={user.uid}
        name={name ?? ''}
        visible={sheet === 'name'}
        onClose={close}
      />
      <GenderSheet uid={user.uid} gender={gender} visible={sheet === 'gender'} onClose={close} />
      <PictureSheet
        key={opened('picture')}
        {...sheetProps('picture')}
        value={saved?.avatar}
        photo={!!details?.photo}
      />
      {details ? (
        <>
          <BirthDateSheet
            key={opened('birthDate')}
            {...sheetProps('birthDate')}
            value={details.birthDate}
          />
          <TextSheet
            key={opened('occupation')}
            {...sheetProps('occupation')}
            field="occupation"
            value={details.occupation}
          />
          <TextSheet key={opened('bio')} {...sheetProps('bio')} field="bio" value={details.bio} />
          <CountrySheet
            key={opened('country')}
            {...sheetProps('country')}
            value={details.country}
          />
          <TextSheet
            key={opened('city')}
            {...sheetProps('city')}
            field="city"
            value={details.city}
          />
        </>
      ) : null}
    </Screen>
  );
}
