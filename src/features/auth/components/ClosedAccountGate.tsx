import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Keyboard, Modal, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLang } from '@/features/settings/langStore';
import { useUpdateView } from '@/features/update/store';
import type { ClosedAccount } from '@/lib/api/errors';
import { forgetExpiredWrites, wipeDeletedAccounts } from '@/sync/wipeAccount';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { closedDate, TEAM_EMAIL } from '../logic/closedDate';
import { authStore, useAuth, type AuthStore } from '../store';

/** Covers the app for someone signed in to an account that waits to be deleted (web `ClosedAccountGate`). Coming back is
 *  a button and never happens by itself: this may be an old session on another device. */
export function ClosedAccountGate({ store = authStore() }: { store?: AuthStore }) {
  const auth = useAuth(store);
  // A build that is too old comes first: two modals at once do not work on every phone.
  const tooOld = useUpdateView().needed;
  const { status } = auth;
  const uid = auth.user?.uid ?? null;

  // Mounted for as long as the app runs, so this also clears up after an account closed here earlier.
  useEffect(() => {
    if (status === 'loading') return;
    void wipeDeletedAccounts(uid).catch((e: unknown) =>
      console.error('Deleted account not cleared', e instanceof Error ? e.name : 'unknown')
    );
    void forgetExpiredWrites(uid).catch((e: unknown) =>
      console.error('Expired writes not cleared', e instanceof Error ? e.name : 'unknown')
    );
  }, [status, uid]);

  if (status !== 'closed' || !auth.closed || tooOld) return null;
  return <Closed key={uid} store={store} account={auth.closed} />;
}

function Closed({ store, account }: { store: AuthStore; account: ClosedAccount }) {
  const { t } = useTranslation();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState<'reopen' | 'signOut' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const date = closedDate(account.deleteAfter, lang);

  useEffect(() => Keyboard.dismiss(), []);

  const bringBack = async () => {
    setBusy('reopen');
    setProblem(null);
    // On success the store opens the app and this screen is gone.
    setProblem(await store.reopenAccount());
    setBusy(null);
  };
  const leave = async () => {
    setBusy('signOut');
    setProblem(null);
    await store.signOut().catch(() => setProblem('app.signOut.failed'));
    setBusy(null);
  };

  return (
    // A modal, so it also covers an open sheet or dialog and a screen reader stays inside. Back leaves the app.
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => BackHandler.exitApp()}
    >
      <View className="flex-1 bg-void" testID="closed-account" accessibilityViewIsModal>
        <ScrollView
          contentContainerClassName="w-full max-w-[640px] grow items-center justify-center gap-4 self-center px-6"
          contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }}
        >
          <View
            className="h-16 w-16 items-center justify-center rounded-full bg-gold/15"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Icon name="archive" size={32} color="gold" />
          </View>
          <Text
            variant="h2"
            display
            fullWidth
            accessibilityRole="header"
            className="self-stretch text-center"
          >
            {t('closedAccount.title')}
          </Text>
          <Text tone="muted" fullWidth className="self-stretch text-center">
            {account.canReopen
              ? t('closedAccount.body', { date })
              : t('closedAccount.bodyTeam', { date, email: TEAM_EMAIL })}
          </Text>
          {problem ? (
            <Text
              tone="danger"
              fullWidth
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              className="self-stretch text-center"
            >
              {t(problem, { email: TEAM_EMAIL })}
            </Text>
          ) : null}
          {account.canReopen ? (
            <Button
              fill
              label={t('closedAccount.reopen')}
              loading={busy === 'reopen'}
              disabled={busy !== null}
              onPress={() => void bringBack()}
              testID="closed-account-reopen"
            />
          ) : null}
          <Button
            fill
            variant="secondary"
            label={t('closedAccount.signOut')}
            loading={busy === 'signOut'}
            disabled={busy !== null}
            onPress={() => void leave()}
            testID="closed-account-sign-out"
          />
        </ScrollView>
      </View>
    </Modal>
  );
}
