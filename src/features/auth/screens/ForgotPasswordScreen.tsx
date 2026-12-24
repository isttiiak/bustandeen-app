import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { AuthHero, ErrorNote, HeroLine, TextAction } from '../components/parts';
import { usePasswordResetEmail } from '../hooks/useAuthEmails';
import { emailDraft } from '../logic/draft';
import { EMAIL_EXAMPLE, emailErrorKey, isValidEmail } from '../logic/email';

// "Forgot password?" (web `AuthSignIn.tsx`). Our server emails a link; the new password is chosen on the website.
// The answer never says whether the email has an account.
export function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const send = usePasswordResetEmail();
  const [email, setEmail] = useState(emailDraft.get);
  const [sent, setSent] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/sign-in'));

  const submit = async () => {
    if (send.isPending || !email.trim()) return;
    if (!isValidEmail(email)) return setErrorKey('authSignUp.errEmailFormat');
    setErrorKey(null);
    emailDraft.set(email);
    try {
      await send.mutateAsync(email.trim());
      setSent(true);
    } catch (e) {
      setErrorKey(emailErrorKey('reset', e));
    }
  };

  if (sent) {
    return (
      <Screen scroll>
        <AuthHero icon="mail" title={t('authSignIn.checkEmail')}>
          <HeroLine>{t('authSignIn.resetLinkSentIfAccount')}</HeroLine>
          <HeroLine strong>{email.trim()}</HeroLine>
        </AuthHero>
        <Card className="gap-3 p-4">
          <Text>{t('authSignIn.resetLinkExpiry')}</Text>
          <Text tone="muted">{t('authSignIn.didntReceive')}</Text>
          <Button
            fill
            label={t('authSignIn.backToSignIn')}
            onPress={back}
            testID="reset-to-sign-in"
          />
          <TextAction
            label={t('authSignIn.sendAgain')}
            onPress={() => setSent(false)}
            testID="reset-again"
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen scroll form>
      <IconButton icon="chevron-start" label={t('common.back')} onPress={back} />
      <AuthHero icon="key" title={t('authSignIn.resetPassword')}>
        <HeroLine>{t('authSignIn.resetPasswordDesc')}</HeroLine>
      </AuthHero>
      <Card className="gap-4 p-4">
        <TextField
          label={t('authSignIn.emailAddress')}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            setErrorKey(null);
          }}
          placeholder={EMAIL_EXAMPLE}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          maxLength={200}
          returnKeyType="send"
          onSubmitEditing={() => void submit()}
          testID="reset-email"
        />
        {errorKey ? <ErrorNote message={t(errorKey)} /> : null}
        <Button
          fill
          label={t('authSignIn.sendResetLink')}
          loading={send.isPending}
          disabled={!email.trim()}
          onPress={() => void submit()}
          testID="reset-submit"
        />
        <Button
          fill
          variant="secondary"
          label={t('authSignIn.backToSignIn')}
          onPress={back}
          testID="reset-back"
        />
      </Card>
    </Screen>
  );
}
