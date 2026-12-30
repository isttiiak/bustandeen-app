import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ErrorNote, LegalLine } from '@/features/auth/components/parts';
import { useGoogleSignIn } from '@/features/auth/hooks/useGoogleSignIn';
import { useSaveGender } from '@/features/auth/hooks/useSaveGender';
import { useSavedProfile, type Gender } from '@/features/auth/profile';
import type { AuthStore } from '@/features/auth/store';
import { useSalatDebtCounting } from '@/features/salat/hooks/useSalatDebtEdit';
import { useSalatDebt } from '@/features/salat/hooks/useSalatReads';
import { isCounting } from '@/features/salat/logic/status';
import { SwitchSetting } from '@/features/settings/components/SettingsList';
import { Button } from '@/ui/Button';
import { GoogleButton } from '@/ui/GoogleButton';
import { Option } from '@/ui/Inputs';
import { Text } from '@/ui/Text';

import type { PageProps } from './FirstPages';
import { Page } from './Page';

/** Signing in is watched by the story itself, which then moves on. */
export function AccountPage({
  top,
  stepOf,
  onNext,
  onEmail,
  store,
  waiting,
}: PageProps & { onEmail: () => void; store: AuthStore; waiting: boolean }) {
  const { t } = useTranslation();
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const google = useGoogleSignIn(store, setErrorKey);
  const busy = google.busy || waiting;
  return (
    <Page
      top={top}
      stepOf={stepOf}
      title={t('onboarding.accountTitle')}
      body={t('onboarding.accountBody')}
      testID="story-account"
      footer={
        <>
          {google.start ? (
            <GoogleButton
              label={t('authSignIn.continueWithGoogle')}
              loading={busy}
              onPress={() => void google.start?.()}
              testID="story-google"
            />
          ) : null}
          <Button
            fill
            variant="secondary"
            icon="mail"
            label={t('onboarding.email')}
            disabled={busy}
            onPress={onEmail}
            testID="story-email"
          />
          <Button
            fill
            variant="quiet"
            label={t('onboarding.guest')}
            disabled={busy}
            onPress={onNext}
            testID="story-guest"
          />
        </>
      }
    >
      <View className="gap-3">
        {errorKey ? <ErrorNote message={t(errorKey)} /> : null}
        <Text variant="small" tone="muted" fullWidth className="self-stretch text-center">
          {t('onboarding.accountGuest')}
        </Text>
        <LegalLine mode="signIn" />
      </View>
    </Page>
  );
}

/** For an account that has just been made: the two things its trackers depend on. Both can stay as they are. */
export function ChoicesPage({ top, stepOf, onNext, uid }: PageProps & { uid: string }) {
  const { t } = useTranslation();
  const { data: debt } = useSalatDebt();
  const count = useSalatDebtCounting();
  const gender = useSavedProfile(uid)?.gender ?? null;
  const save = useSaveGender(uid);
  const counting = isCounting(debt);
  const options: { value: Gender; label: string }[] = [
    { value: 'male', label: t('genderGate.brother') },
    { value: 'female', label: t('genderGate.sister') },
  ];
  return (
    <Page
      top={top}
      stepOf={stepOf}
      title={t('onboarding.choicesTitle')}
      testID="story-choices"
      footer={
        <Button
          fill
          label={t('onboarding.openHome')}
          disabled={save.isPending || count.isPending}
          onPress={onNext}
          testID="story-next"
        />
      }
    >
      <View className="gap-4">
        <SwitchSetting
          icon="clock"
          title={t('onboarding.kaza')}
          detail={t(counting ? 'onboarding.kazaOn' : 'onboarding.kazaOff')}
          value={counting}
          disabled={!debt || count.isPending}
          onChange={(on) => count.mutate(on)}
          testID="story-counting"
        />
        <View className="gap-2">
          <Text weight="semibold">{t('onboarding.gender')}</Text>
          <View className="flex-row gap-3" accessibilityRole="radiogroup">
            {options.map((o) => (
              <View key={o.value} className="flex-1">
                <Option
                  label={o.label}
                  selected={(save.isPending ? save.variables : gender) === o.value}
                  onPress={() => save.mutate(o.value)}
                  testID={`story-${o.value}`}
                />
              </View>
            ))}
          </View>
        </View>
        {save.isError || count.isError ? <ErrorNote message={t('genderGate.error')} /> : null}
      </View>
    </Page>
  );
}
