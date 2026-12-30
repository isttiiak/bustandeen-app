import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SettingsGroup, SettingsRow } from '@/features/settings/components/SettingsList';
import { useLang } from '@/features/settings/langStore';
import { ZikrAccountCard } from '@/features/zikr/components/ZikrAccountCard';
import { useZikrSyncState } from '@/features/zikr/sync';
import { Icon } from '@/ui/Icon';
import { PageHead } from '@/ui/PageHead';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { GenderCard } from '../components/GenderCard';
import { ProfileHead } from '../components/ProfileHead';
import { GenderSheet, NameSheet } from '../components/ProfileSheets';
import { SignOutButton } from '../components/SignOutButton';
import { useFreshProfile } from '../hooks/useFreshProfile';
import { useUnsynced } from '../hooks/useUnsynced';
import type { AuthUser } from '../logic/backend';
import { unsyncedText } from '../logic/unsyncedText';
import { useSavedProfile } from '../profile';
import { appSignOutSync } from '../signOutSync';
import type { AuthStore } from '../store';

/** Who is signed in: the profile, what is saved with the account, and the account itself (owner, 2026-12-30). Shown by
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
  const [sheet, setSheet] = useState<'name' | 'gender' | null>(null);
  const close = () => setSheet(null);
  const allSaved = unsynced?.total === 0 && !unsynced.refusedZikr;
  // Something of the zikr counts waits for the person's word, or could not be saved.
  const zikrAsks = verified && (zikr.guestOffer > 0 || zikr.refused > 0);
  return (
    <Screen scroll testID="profile-page">
      <PageHead
        title={t('app.profile.title')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/more'))}
      />
      <ProfileHead name={name} email={user.email ?? ''} since={saved?.since} />
      {verified ? <GenderCard uid={user.uid} /> : null}
      <SettingsGroup title={t('app.profile.about')}>
        <SettingsRow
          icon="pencil"
          title={t('app.profile.name')}
          value={name ?? t('app.profile.notSet')}
          onPress={() => setSheet('name')}
          testID="profile-name"
        />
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
      </SettingsGroup>
      <Text variant="small" tone="muted" fullWidth>
        {t('app.profile.sameOnWeb')}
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
    </Screen>
  );
}
