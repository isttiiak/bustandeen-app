import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TextInputInstance } from 'react-native';

import { ZikrAccountCard } from '@/features/zikr/components/ZikrAccountCard';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { TextField } from '@/ui/TextField';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { AuthHero, ErrorNote, HeroLine, LegalLine, TextAction } from '../components/parts';
import { VerifyEmailCard } from '../components/VerifyEmailCard';
import { emailDraft } from '../logic/draft';
import { signInErrorKey } from '../logic/errors';
import { authStore, useAuth, type AuthStore } from '../store';

// Email sign-in and, once signed in, the account (P2-11b). Google follows (P2-11a).
export function SignInScreen({ store = authStore() }: { store?: AuthStore }) {
  const { t } = useTranslation();
  const router = useRouter();
  const auth = useAuth(store);
  const passwordRef = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState(emailDraft.get);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const submit = async () => {
    if (busy || !email.trim() || !password) return;
    setBusy(true);
    setErrorKey(null);
    try {
      await store.signIn(email, password);
      // Nothing of this account waits in the form after a sign-out.
      setPassword('');
      setEmail('');
      emailDraft.set('');
    } catch (e) {
      setErrorKey(signInErrorKey(e));
    } finally {
      setBusy(false);
    }
  };

  const go = (to: '/forgot-password' | '/sign-up') => {
    emailDraft.set(email);
    router.push(to);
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
    <Screen scroll form>
      <IconButton icon="chevron-start" label={t('common.back')} onPress={() => router.back()} />
      {inAccount ? (
        <Text variant="h1">{t('app.auth.account')}</Text>
      ) : (
        <AuthHero icon="moon" title={t('authSignIn.welcomeBack')}>
          <HeroLine>{t('authSignIn.subtitle')}</HeroLine>
        </AuthHero>
      )}
      {auth.status === 'unverified' && auth.user ? (
        <VerifyEmailCard store={store} uid={auth.user.uid} email={auth.user.email ?? ''} />
      ) : null}
      {inAccount ? (
        <Card className="gap-3 p-4">
          {auth.status === 'signed_in' ? (
            <>
              <Text weight="semibold">{auth.user?.email ?? ''}</Text>
              <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
                {t(auth.verified ? 'app.auth.connected' : 'app.auth.connecting')}
              </Text>
            </>
          ) : null}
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
          {message ? <ErrorNote message={t(message)} /> : null}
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
          <TextAction
            label={t('authSignIn.forgotPasswordLink')}
            onPress={() => go('/forgot-password')}
            testID="sign-in-forgot"
          />
        </Card>
      )}
      {inAccount ? null : (
        <>
          <TextAction
            before={t('authSignIn.noAccount')}
            label={t('authSignIn.signUpLink')}
            onPress={() => go('/sign-up')}
            testID="sign-in-sign-up"
          />
          <LegalLine mode="signIn" />
        </>
      )}
    </Screen>
  );
}
