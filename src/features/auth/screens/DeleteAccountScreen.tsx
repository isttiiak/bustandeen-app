import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { GoogleButton } from '@/ui/GoogleButton';
import { Icon, type IconName } from '@/ui/Icon';
import { Option, Segmented } from '@/ui/Inputs';
import { Dialog, useToast } from '@/ui/Overlays';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import type { SignInMethod } from '../logic/backend';
import { closedDate } from '../logic/closedDate';
import type { DeleteOutcome, Proof } from '../logic/deleteAccount';
import { saveBeforeSignOut, type SignOutSyncDeps, type Unsynced } from '../logic/signOutSync';
import { unsyncedText } from '../logic/unsyncedText';
import { appSignOutSync } from '../signOutSync';
import { authStore, useAuth, type AuthStore } from '../store';

// Delete the account (REL-01, Play's in-app path; web `DeleteAccountPanel`): close it now and have it deleted after 30
// days, or delete it at once; what goes and what stays; then the password or Google again (logic/deleteAccount.ts).

const GONE = ['goneLogs', 'goneProfile', 'goneLogin'] as const;
const KEPT = ['keptMessages', 'keptSadaqah', 'keptRecords', 'keptPhone'] as const;

export function DeleteAccountScreen({
  store = authStore(),
  sync = appSignOutSync,
}: {
  store?: AuthStore;
  sync?: SignOutSyncDeps;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const toast = useToast();
  const auth = useAuth(store);
  const [step, setStep] = useState<'review' | 'verify'>('review');
  const [now, setNow] = useState(false);
  // The server closes only accounts with a confirmed email; the others can be deleted at once.
  const canClose = auth.status !== 'unverified';
  const deleteNow = now || !canClose;
  /** Sending what waits, before the account closes. */
  const [saving, setSaving] = useState(false);
  /** What could not be sent: the question is open. */
  const [unsaved, setUnsaved] = useState<Unsynced | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<DeleteOutcome>(null);

  // A Google account has no password to ask for; with both, the person chooses (web).
  const methods = auth.user?.methods ?? ['password'];
  const byGoogle = !!store.google && methods.includes('google');
  const both = byGoogle && methods.includes('password');
  const [chosen, setChosen] = useState<SignInMethod>('password');
  const method: SignInMethod = byGoogle && !both ? 'google' : both ? chosen : 'password';

  const submit = async (proof: Proof) => {
    if (busy || (proof !== 'google' && !proof.password)) return;
    setBusy(true);
    setProblem(null);
    let outcome: DeleteOutcome;
    let done = t('app.deleteAccount.done');
    if (deleteNow) outcome = await store.deleteAccount(proof);
    else {
      const answer = await store.closeAccount(proof);
      outcome = 'problem' in answer ? answer.problem : null;
      if ('closed' in answer)
        done = t('settings.toast.accountClosed', {
          date: closedDate(answer.closed.deleteAfter, lang),
        });
    }
    setPassword('');
    if (outcome === null) {
      // Still busy: the sign-out above must not show the guest's redirect on the way out.
      toast.show(done, 'success');
      router.dismissTo('/');
      return;
    }
    setBusy(false);
    setProblem(outcome);
  };

  /** Everything goes to the account first; what cannot is named before the account closes. */
  const saveThenVerify = async () => {
    const uid = auth.user?.uid;
    if (saving || !uid) return;
    setSaving(true);
    // Null: the phone's storage could not be read, so nothing is claimed about it.
    const left = await saveBeforeSignOut(sync, uid).catch(() => null);
    setSaving(false);
    // The server ended the sign-in meanwhile.
    if (store.get().user?.uid !== uid) return;
    if (left && left.total > 0) return setUnsaved(left);
    setUnsaved(null);
    setStep('verify');
  };

  const back = () => {
    if (busy) return;
    if (step === 'review') return router.back();
    setPassword('');
    setProblem(null);
    setStep('review');
  };

  // Android's back: nothing while deleting, then one step at a time.
  useEffect(() => {
    if (step === 'review') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) {
        setPassword('');
        setProblem(null);
        setStep('review');
      }
      return true;
    });
    return () => sub.remove();
  }, [step, busy]);

  if (auth.status === 'guest' && !busy) return <Redirect href="/sign-in" />;

  return (
    <Screen scroll>
      <IconButton icon="chevron-start" label={t('common.back')} onPress={back} disabled={busy} />
      <View className="gap-1">
        <Text variant="h1">{t('settings.deleteAccount')}</Text>
        <Text tone="muted">{auth.user?.email ?? ''}</Text>
      </View>
      {step === 'review' ? (
        <>
          {canClose ? (
            <View className="gap-2" accessibilityRole="radiogroup">
              <Text weight="semibold">{t('settings.deleteAccountConfirm')}</Text>
              <Option
                label={t('settings.deleteLaterTitle')}
                description={t('settings.deleteLaterBody')}
                selected={!deleteNow}
                onPress={() => !saving && setNow(false)}
                testID="delete-account-later"
              />
              <Option
                label={t('settings.deleteNowTitle')}
                description={t('settings.deleteNowBody')}
                selected={deleteNow}
                onPress={() => !saving && setNow(true)}
                testID="delete-account-now"
              />
            </View>
          ) : null}
          <Points title={t('app.deleteAccount.gone')} icon="close" tone="danger" keys={GONE} />
          <Points title={t('app.deleteAccount.kept')} icon="info" tone="ink" keys={KEPT} />
          <Text variant="small" tone="muted">
            {t('app.deleteAccount.backup')}
          </Text>
          {deleteNow ? <Text weight="semibold">{t('app.deleteAccount.noUndo')}</Text> : null}
          <Button
            fill
            variant="danger"
            label={t(deleteNow ? 'settings.yesDeleteAccount' : 'settings.yesCloseAccount')}
            loading={saving && !unsaved}
            onPress={() => (deleteNow ? setStep('verify') : void saveThenVerify())}
            testID="delete-account-continue"
          />
          <Button
            fill
            variant="secondary"
            label={t('common.cancel')}
            onPress={() => router.back()}
            testID="delete-account-cancel"
          />
        </>
      ) : (
        <Card className="gap-4 p-4">
          <Text>{t('settings.reauthPrompt')}</Text>
          {problem ? (
            <Text tone="danger" accessibilityRole="alert">
              {t(problem)}
            </Text>
          ) : null}
          {both ? (
            <Segmented
              options={[
                { value: 'password', label: t('settings.reauthMethodPassword') },
                { value: 'google', label: t('settings.reauthMethodGoogle') },
              ]}
              value={chosen}
              onChange={(m) => {
                if (busy) return;
                setChosen(m);
                setPassword('');
                setProblem(null);
              }}
            />
          ) : null}
          {method === 'google' ? (
            <GoogleButton
              label={t(deleteNow ? 'settings.reauthWithGoogle' : 'settings.reauthCloseWithGoogle')}
              loading={busy}
              onPress={() => void submit('google')}
              testID="delete-account-google"
            />
          ) : (
            <>
              <TextField
                secret
                showLabel={t('authSignIn.showPassword')}
                hideLabel={t('authSignIn.hidePassword')}
                label={t('settings.reauthPasswordPlaceholder')}
                value={password}
                onChangeText={(v) => {
                  setPassword(v);
                  setProblem(null);
                }}
                editable={!busy}
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="done"
                testID="delete-account-password"
              />
              <Button
                fill
                variant="danger"
                label={t(deleteNow ? 'settings.reauthAndDelete' : 'settings.reauthAndClose')}
                loading={busy}
                disabled={!password}
                onPress={() => void submit({ password })}
                testID="delete-account-submit"
              />
            </>
          )}
          <Button
            fill
            variant="secondary"
            label={t('common.cancel')}
            disabled={busy}
            onPress={back}
            testID="delete-account-back"
          />
        </Card>
      )}
      <Dialog
        visible={unsaved !== null}
        onClose={() => !saving && setUnsaved(null)}
        title={t('app.deleteAccount.unsavedTitle')}
        message={
          unsaved
            ? t('app.deleteAccount.unsaved', { summary: unsyncedText(t, lang, unsaved) })
            : undefined
        }
        note={saving ? undefined : t('nav.signOutSyncFailed')}
        actions={[
          {
            label: t(saving ? 'nav.signOutSyncing' : 'nav.signOutSyncAgain'),
            onPress: () => void saveThenVerify(),
            variant: 'primary',
            loading: saving,
            testID: 'close-account-save',
          },
          {
            label: t('app.deleteAccount.closeAnyway'),
            onPress: () => {
              setUnsaved(null);
              setStep('verify');
            },
            variant: 'danger',
            disabled: saving,
            testID: 'close-account-anyway',
          },
          {
            label: t('common.cancel'),
            onPress: () => setUnsaved(null),
            disabled: saving,
            testID: 'close-account-cancel',
          },
        ]}
      />
    </Screen>
  );
}

function Points({
  title,
  icon,
  tone,
  keys,
}: {
  title: string;
  icon: IconName;
  tone: 'danger' | 'ink';
  keys: readonly string[];
}) {
  const { t } = useTranslation();
  return (
    <Card className="gap-3 p-4">
      <Text weight="bold" accessibilityRole="header">
        {title}
      </Text>
      {keys.map((k) => (
        <View key={k} className="flex-row gap-3">
          <View className="pt-1">
            <Icon name={icon} size={16} color={tone} />
          </View>
          <Text className="flex-1">{t(`app.deleteAccount.${k}`)}</Text>
        </View>
      ))}
    </Card>
  );
}
