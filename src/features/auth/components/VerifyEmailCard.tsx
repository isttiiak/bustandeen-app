import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { useVerificationEmail } from '../hooks/useAuthEmails';
import { signInErrorKey } from '../logic/errors';
import { alreadyVerified, emailErrorKey } from '../logic/email';
import type { AuthStore } from '../store';
import { DoneNote, ErrorNote } from './parts';

/** An account whose email is not confirmed (web `VerifyEmailGate`). The link opens the website; coming back to the
 *  app looks again by itself (`useAuthStart`), and the button does the same. */
export function VerifyEmailCard({
  store,
  uid,
  email,
}: {
  store: AuthStore;
  uid: string;
  email: string;
}) {
  const { t } = useTranslation();
  const send = useVerificationEmail();
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<{ key: string; bad: boolean } | null>(null);

  const check = async () => {
    if (checking) return;
    setChecking(true);
    setNote(null);
    try {
      if (!(await store.recheckEmail())) setNote({ key: 'app.auth.verifyNotYet', bad: true });
    } catch (e) {
      setNote({ key: signInErrorKey(e), bad: true });
    } finally {
      setChecking(false);
    }
  };

  const resend = async () => {
    setNote(null);
    try {
      await send.mutateAsync(uid);
      setNote({ key: 'app.verifyEmailResent', bad: false });
    } catch (e) {
      if (alreadyVerified(e)) return check();
      setNote({ key: emailErrorKey('verify', e), bad: true });
    }
  };

  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-center gap-3">
        <Icon name="mail" size={24} color="gold" />
        <Text variant="title" display weight="bold" accessibilityRole="header" className="flex-1">
          {t('app.verifyEmailTitle')}
        </Text>
      </View>
      <View>
        <Text variant="small" tone="muted">
          {t('app.verifyEmailSentTo')}
        </Text>
        <Text weight="semibold">{email}</Text>
      </View>
      <Text variant="small" tone="muted">
        {t('app.auth.verifyHint')}
      </Text>
      {note ? (
        note.bad ? (
          <ErrorNote message={t(note.key)} />
        ) : (
          <DoneNote message={t(note.key)} />
        )
      ) : null}
      <Button
        fill
        label={t('app.auth.verifyCheck')}
        loading={checking}
        onPress={() => void check()}
        testID="verify-check"
      />
      <Button
        fill
        variant="secondary"
        label={t('app.resendVerification')}
        loading={send.isPending}
        onPress={() => void resend()}
        testID="verify-resend"
      />
    </Card>
  );
}
