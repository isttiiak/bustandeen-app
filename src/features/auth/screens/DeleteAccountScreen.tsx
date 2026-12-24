import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, View } from 'react-native';

import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { GoogleButton } from '@/ui/GoogleButton';
import { Icon, type IconName } from '@/ui/Icon';
import { Segmented } from '@/ui/Inputs';
import { useToast } from '@/ui/Overlays';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import type { SignInMethod } from '../logic/backend';
import type { DeleteOutcome, Proof } from '../logic/deleteAccount';
import { authStore, useAuth, type AuthStore } from '../store';

// Delete the account (REL-01, Play's in-app path; web `DeleteAccountPanel`): what goes and what stays, a clear
// yes, then the password or Google again, then the deletion (logic/deleteAccount.ts).

const GONE = ['goneLogs', 'goneProfile', 'goneLogin'] as const;
const KEPT = ['keptMessages', 'keptSadaqah', 'keptRecords', 'keptPhone'] as const;

export function DeleteAccountScreen({ store = authStore() }: { store?: AuthStore }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const auth = useAuth(store);
  const [step, setStep] = useState<'review' | 'verify'>('review');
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
    const outcome = await store.deleteAccount(proof);
    setPassword('');
    if (outcome === null) {
      // Still busy: the sign-out above must not show the guest's redirect on the way out.
      toast.show(t('app.deleteAccount.done'), 'success');
      router.dismissTo('/');
      return;
    }
    setBusy(false);
    setProblem(outcome);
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
          <Points title={t('app.deleteAccount.gone')} icon="close" tone="danger" keys={GONE} />
          <Points title={t('app.deleteAccount.kept')} icon="info" tone="ink" keys={KEPT} />
          <Text variant="small" tone="muted">
            {t('app.deleteAccount.backup')}
          </Text>
          <Text weight="semibold">{t('app.deleteAccount.noUndo')}</Text>
          <Button
            fill
            variant="danger"
            label={t('settings.yesDeleteAccount')}
            onPress={() => setStep('verify')}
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
              label={t('settings.reauthWithGoogle')}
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
                label={t('settings.reauthAndDelete')}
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
