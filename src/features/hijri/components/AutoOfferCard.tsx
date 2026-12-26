import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { useToast } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import type { DateShown } from '../logic/autoOffer';
import { countryNameIn, formatHijri } from '../logic/format';
import { chooseHijri, closeAutoOffer, useAutoOffer } from '../store';

/** On Home when Ramaḍān, Shawwāl or Dhul Ḥijjah begins and the person's own setting shows another date than their
 *  country's announcements: both dates, Automatic again, or the cross to keep their own. */
export function AutoOfferCard({ now }: { now: Date }) {
  const { t } = useTranslation();
  const lang = useLang();
  const toast = useToast();
  const offer = useAutoOffer(now);
  const month = offer?.homeMonth;
  if (!offer?.onHome || !month) return null;
  const country = countryNameIn(offer.country, lang);
  const text = ({ hijri, open }: DateShown) => formatHijri(hijri, lang, open) ?? '-';
  const use = () => {
    chooseHijri(null);
    toast.show(t('settings.hijriOfferDone', { country }), 'success');
  };
  return (
    <Card className="gap-3 p-4" testID="home-hijri-offer">
      <View className="flex-row items-start gap-3">
        <Icon name="calendar" size={22} color="gold" />
        <View className="flex-1 gap-1">
          <Text weight="semibold">{t('settings.hijriOfferTitle', { country })}</Text>
          <View>
            <Text variant="small">
              {t('settings.hijriOfferCountry', { country, date: text(offer.auto) })}
            </Text>
            <Text variant="small">{t('settings.hijriOfferOwn', { date: text(offer.own) })}</Text>
          </View>
          <Text variant="small" tone="muted">
            {t('settings.hijriOfferKeep')}
          </Text>
        </View>
        <IconButton
          icon="close"
          label={t('settings.hijriOfferClose')}
          onPress={() => closeAutoOffer(month)}
          testID="home-hijri-offer-close"
        />
      </View>
      <Button
        variant="secondary"
        label={t('settings.hijriOfferUse')}
        onPress={use}
        fill
        testID="home-hijri-offer-use"
      />
    </Card>
  );
}
