import { Redirect, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type TextInputInstance } from 'react-native';

import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { GoogleButton, OrDivider } from '@/ui/GoogleButton';
import { Option } from '@/ui/Inputs';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import type { SignUpInput } from '../api/emails';
import {
  AuthHero,
  DoneNote,
  ErrorNote,
  HeroLine,
  LegalLine,
  TextAction,
} from '../components/parts';
import { useSignUpLink } from '../hooks/useAuthEmails';
import { useGoogleSignIn } from '../hooks/useGoogleSignIn';
import { emailDraft } from '../logic/draft';
import { EMAIL_EXAMPLE, emailErrorKey, isValidEmail } from '../logic/email';
import type { Gender } from '../profile';
import { authStore, useAuth, type AuthStore } from '../store';

// Email sign-up as on the website (`AuthSignUp.tsx`): this form only emails a link. The password is chosen on the
// page that link opens, and the account is made there; then the person signs in here.
export function SignUpScreen({ store = authStore() }: { store?: AuthStore }) {
  const { t } = useTranslation();
  const router = useRouter();
  const auth = useAuth(store);
  const send = useSignUpLink();
  const lastRef = useRef<TextInputInstance>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState<Gender | null>(null);
  const [email, setEmail] = useState(emailDraft.get);
  const [emailLeft, setEmailLeft] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [sent, setSent] = useState<SignUpInput | null>(null);
  const [resent, setResent] = useState(false);

  const google = useGoogleSignIn(store, setErrorKey, () => emailDraft.set(''));

  // Already in an account, confirmed or not: that screen says what is next.
  if (auth.status === 'signed_in' || auth.status === 'unverified') {
    return <Redirect href="/sign-in" />;
  }

  const post = async (input: SignUpInput): Promise<boolean> => {
    setErrorKey(null);
    try {
      await send.mutateAsync(input);
      return true;
    } catch (e) {
      setErrorKey(emailErrorKey('signUp', e));
      return false;
    }
  };

  const submit = async () => {
    if (send.isPending || google.busy) return;
    if (!gender) return setErrorKey('authSignUp.errGenderRequired');
    if (!isValidEmail(email)) return setErrorKey('authSignUp.errEmailFormat');
    const input = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      gender,
    };
    emailDraft.set(input.email);
    if (await post(input)) setSent(input);
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/sign-in'));

  if (sent) {
    return (
      <Screen scroll>
        <AuthHero icon="mail" title={t('authSignUp.checkInbox')}>
          <HeroLine>{t('authSignUp.linkSentTo')}</HeroLine>
          <HeroLine strong>{sent.email}</HeroLine>
        </AuthHero>
        <Card className="gap-3 p-4">
          <Text>{t('authSignUp.linkSentHint')}</Text>
          <Text tone="muted">{t('app.auth.linkThenSignIn')}</Text>
          {errorKey ? <ErrorNote message={t(errorKey)} /> : null}
          <Button
            fill
            label={t('app.auth.passwordChosen')}
            onPress={() => router.replace('/sign-in')}
            testID="sign-up-to-sign-in"
          />
          {resent ? (
            <DoneNote message={t('authSignUp.linkResent')} />
          ) : (
            <Button
              fill
              variant="secondary"
              label={t('authSignIn.sendAgain')}
              loading={send.isPending}
              onPress={() => void post(sent).then(setResent)}
              testID="sign-up-resend"
            />
          )}
          <TextAction
            before={t('authSignUp.wrongEmail')}
            label={t('authSignUp.goBack')}
            onPress={() => {
              setSent(null);
              setResent(false);
              setErrorKey(null);
            }}
            testID="sign-up-wrong-email"
          />
        </Card>
      </Screen>
    );
  }

  const emailBad = emailLeft && email.length > 0 && !isValidEmail(email);
  return (
    <Screen scroll form>
      <IconButton icon="chevron-start" label={t('common.back')} onPress={back} />
      <AuthHero icon="sparkles" title={t('authSignUp.joinIhsan')}>
        <HeroLine>{t('authSignUp.subtitle')}</HeroLine>
      </AuthHero>
      <Card className="gap-4 p-4">
        {google.start ? (
          <>
            <GoogleButton
              label={t('authSignUp.signUpWithGoogle')}
              loading={google.busy}
              disabled={send.isPending}
              onPress={() => void google.start?.()}
              testID="sign-up-google"
            />
            <OrDivider label={t('authSignUp.or')} />
          </>
        ) : null}
        <TextField
          label={t('authSignUp.firstName')}
          value={firstName}
          onChangeText={setFirstName}
          autoCapitalize="words"
          autoComplete="name-given"
          textContentType="givenName"
          maxLength={60}
          returnKeyType="next"
          onSubmitEditing={() => lastRef.current?.focus()}
          testID="sign-up-first"
        />
        <TextField
          ref={lastRef}
          label={t('authSignUp.lastName')}
          value={lastName}
          onChangeText={setLastName}
          autoCapitalize="words"
          autoComplete="name-family"
          textContentType="familyName"
          maxLength={60}
          testID="sign-up-last"
        />
        <View className="gap-2" accessibilityRole="radiogroup">
          <Text variant="small" weight="semibold">
            {t('authSignUp.gender')}
          </Text>
          <Text variant="small" tone="muted">
            {t('authSignUp.genderHint')}
          </Text>
          <View className="flex-row gap-3">
            {(['male', 'female'] as const).map((g) => (
              <View key={g} className="flex-1">
                <Option
                  label={t(g === 'male' ? 'authSignUp.brother' : 'authSignUp.sister')}
                  selected={gender === g}
                  onPress={() => {
                    setGender(g);
                    setErrorKey(null);
                  }}
                  testID={`sign-up-${g}`}
                />
              </View>
            ))}
          </View>
        </View>
        <TextField
          label={t('authSignIn.email')}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            setErrorKey(null);
          }}
          onBlur={() => setEmailLeft(true)}
          error={emailBad ? t('authSignUp.errEmailFormat') : undefined}
          placeholder={EMAIL_EXAMPLE}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          maxLength={200}
          returnKeyType="done"
          testID="sign-up-email"
        />
        {errorKey ? <ErrorNote message={t(errorKey)} /> : null}
        <Button
          fill
          label={t('authSignUp.sendLink')}
          loading={send.isPending}
          disabled={google.busy || emailBad || !email.trim()}
          onPress={() => void submit()}
          testID="sign-up-submit"
        />
        <TextAction
          before={t('authSignUp.alreadyHaveAccount')}
          label={t('authSignUp.logIn')}
          onPress={() => {
            emailDraft.set(email);
            router.replace('/sign-in');
          }}
          testID="sign-up-log-in"
        />
      </Card>
      <LegalLine mode="signUp" />
    </Screen>
  );
}
