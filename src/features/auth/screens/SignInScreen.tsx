import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type TextInputInstance } from 'react-native';

import { ZikrAccountCard } from '@/features/zikr/components/ZikrAccountCard';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { TextField } from '@/ui/TextField';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { signInErrorKey } from '../logic/errors';
import { authStore, useAuth, type AuthStore } from '../store';

// Email sign-in (prototype, P2-11b). Google, sign-up, password reset and the legal line follow once the
// owner has approved this screen.
export function SignInScreen({ store = authStore() }: { store?: AuthStore }) {
  const { t } = useTranslation();
  const router = useRouter();
  const auth = useAuth(store);
  const passwordRef = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const submit = async () => {
    if (busy || !email.trim() || !password) return;
    setBusy(true);
    setErrorKey(null);
    try {
      await store.signIn(email, password);
      setPassword('');
    } catch (e) {
      setErrorKey(signInErrorKey(e));
    } finally {
      setBusy(false);
    }
  };

  const ended =
    auth.ended === 'disabled'
      ? 'authSignIn.errUserDisabled'
      : auth.ended === 'refused'
        ? 'authSignIn.errGeneric'
        : null;
  const message = errorKey ?? ended;
  const inAccount = auth.status === 'signed_in' || auth.status === 'unverified';

  return (
    <Screen scroll>
      <IconButton icon="chevron-start" label={t('common.back')} onPress={() => router.back()} />
      <View className="gap-1">
        <Text variant="h1">{t('authSignIn.welcomeBack')}</Text>
        {inAccount ? null : <Text tone="muted">{t('authSignIn.subtitle')}</Text>}
      </View>
      {inAccount ? (
        <Card className="gap-3 p-4">
          <Text weight="semibold">{auth.user?.email ?? ''}</Text>
          <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
            {t(
              auth.status === 'unverified'
                ? 'app.auth.unverified'
                : auth.verified
                  ? 'app.auth.connected'
                  : 'app.auth.connecting'
            )}
          </Text>
          <Button
            fill
            variant="secondary"
            label={t('nav.signOut')}
            onPress={() => void store.signOut().catch(() => undefined)}
            testID="sign-out"
          />
        </Card>
      ) : null}
      {auth.status === 'signed_in' && auth.verified ? <ZikrAccountCard /> : null}
      {inAccount ? (
        <Button
          fill
          variant="danger"
          label={t('settings.deleteAccount')}
          onPress={() => router.push('/delete-account')}
          testID="delete-account"
        />
      ) : null}
      {inAccount ? null : (
        <Card className="gap-4 p-4">
          {message ? (
            <Text tone="danger" accessibilityRole="alert">
              {t(message)}
            </Text>
          ) : null}
          <TextField
            label={t('authSignIn.email')}
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              setErrorKey(null);
            }}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            testID="sign-in-email"
          />
          <TextField
            ref={passwordRef}
            secret
            showLabel={t('authSignIn.showPassword')}
            hideLabel={t('authSignIn.hidePassword')}
            label={t('authSignIn.password')}
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              setErrorKey(null);
            }}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
            testID="sign-in-password"
          />
          <Button
            fill
            label={t('common.signIn')}
            loading={busy}
            disabled={!email.trim() || !password}
            onPress={() => void submit()}
            testID="sign-in-submit"
          />
        </Card>
      )}
    </Screen>
  );
}
