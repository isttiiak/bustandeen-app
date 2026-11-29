import { useTranslation } from 'react-i18next';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

import { answerGuestOffer, useZikrSyncState } from '../sync';

/** What happens to zikr in this account, and the choice about counts made before signing in. */
export function ZikrAccountCard() {
  const { t } = useTranslation();
  const lang = useLang();
  const s = useZikrSyncState();
  const line = s.refused > 0 ? 'refused' : s.queued > 0 ? 'waiting' : 'saved';
  return (
    <Card className="gap-3 p-4">
      <Text weight="semibold">{t('app.zikrSync.title')}</Text>
      {s.guestOffer > 0 ? (
        <>
          <Text>{t('app.zikrSync.offer', { n: digits(s.guestOffer, lang) })}</Text>
          <Button fill label={t('app.zikrSync.add')} onPress={() => answerGuestOffer(true)} />
          <Button
            fill
            variant="secondary"
            label={t('app.zikrSync.keep')}
            onPress={() => answerGuestOffer(false)}
          />
        </>
      ) : (
        <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
          {t(`app.zikrSync.${line}`)}
        </Text>
      )}
    </Card>
  );
}
