import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Switch } from '@/ui/Inputs';
import { ListItem, SectionTitle } from '@/ui/Layout';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { DownloadBar, HeldNote } from '../components/DownloadParts';
import { sizeText, totalsOf, type Downloads } from '../logic/downloads';
import { RECITERS, type ReciterId } from '../logic/reciters';

/** What is kept on the phone, and whose recitation to add (P6-17). The website has no downloads. */
export function DownloadsScreen({
  downloads,
  onBack,
  onReciter,
}: {
  downloads: Downloads;
  onBack: () => void;
  onReciter: (id: ReciterId) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const size = (bytes: number) => sizeText(bytes, lang, t);
  const rows = RECITERS.map((r) => ({ ...r, sum: totalsOf(downloads, r.id) }));
  const surahs = rows.reduce((n, r) => n + r.sum.done.length, 0);
  const bytes = rows.reduce((n, r) => n + r.sum.bytes, 0);

  return (
    <Screen scroll edges={['top', 'left', 'right']} testID="downloads">
      <View className="flex-row items-center gap-2">
        <IconButton icon="chevron-start" label={t('common.back')} onPress={onBack} />
        <Text variant="h1" className="flex-1">
          {t('app.downloads.title')}
        </Text>
      </View>

      <HeldNote held={downloads.held} />

      <Card className="gap-3 p-4" testID="downloads-storage">
        <View>
          <Text variant="small" tone="muted">
            {t('app.downloads.onPhone')}
          </Text>
          <Text variant="h2" tabular>
            {size(bytes)}
          </Text>
        </View>
        <DownloadBar part={bytes / (bytes + downloads.free)} />
        <View className="flex-row flex-wrap justify-between gap-x-4">
          <Text variant="small" tone="muted">
            {t('app.downloads.surahs', { n: digits(surahs, lang) })}
          </Text>
          <Text variant="small" tone="muted">
            {t('app.downloads.free', { size: size(downloads.free) })}
          </Text>
        </View>
      </Card>

      <View className="min-h-tap flex-row items-center gap-3 rounded-control border border-border bg-surface/50 p-3">
        <View className="flex-1">
          <Text weight="semibold">{t('app.downloads.wifiOnly')}</Text>
          <Text variant="small" tone="muted">
            {t('app.downloads.wifiOnlyDetail')}
          </Text>
        </View>
        <Switch
          value={downloads.wifiOnly}
          onValueChange={downloads.setWifiOnly}
          label={t('app.downloads.wifiOnly')}
          testID="downloads-wifi"
        />
      </View>

      <SectionTitle icon="speaker">{t('app.downloads.reciters')}</SectionTitle>
      <View className="gap-2">
        {rows.map(({ id, name, sum }) => (
          <ListItem
            key={id}
            title={name}
            subtitle={
              sum.done.length
                ? t('app.downloads.ofAll', {
                    n: digits(sum.done.length, lang),
                    total: digits(114, lang),
                    size: size(sum.bytes),
                  })
                : t(sum.active.length ? 'app.downloads.downloading' : 'app.downloads.none')
            }
            leading={
              <Icon
                name={sum.done.length === 114 ? 'check' : 'download'}
                size={20}
                color={sum.done.length || sum.active.length ? 'emerald' : 'ink'}
              />
            }
            onPress={() => onReciter(id)}
            testID={`downloads-${id}`}
          />
        ))}
      </View>

      <Text variant="caption" tone="muted">
        {`${t('app.downloads.keep')} ${t('app.quran.listenCredit')}`}
      </Text>
    </Screen>
  );
}
