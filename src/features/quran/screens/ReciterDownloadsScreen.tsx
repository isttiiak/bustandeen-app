import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SURAHS, type Surah } from '@/content/quran/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import type { IconName } from '@/ui/Icon';
import { Segmented } from '@/ui/Inputs';
import { Dialog } from '@/ui/Overlays';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { DownloadBar, HeldNote } from '../components/DownloadParts';
import { sizeText, totalsOf, type DownloadItem, type Downloads } from '../logic/downloads';
import { surahName } from '../logic/names';
import { reciterName, type ReciterId } from '../logic/reciters';

type Ask = { kind: 'all' } | { kind: 'delete'; surahs: readonly number[] };

/** One reciter's 114 surahs: download one, or all of them, and delete again (P6-17). */
export function ReciterDownloadsScreen({
  downloads,
  reciter,
  onBack,
}: {
  downloads: Downloads;
  reciter: ReciterId;
  onBack: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const insets = useSafeAreaInsets();
  const [show, setShow] = useState<'all' | 'phone'>('all');
  const [ask, setAsk] = useState<Ask | null>(null);
  const size = (bytes: number) => sizeText(bytes, lang, t);
  const name = reciterName(reciter);
  const sum = totalsOf(downloads, reciter);
  const fits = sum.toCome <= downloads.free;
  const list =
    show === 'all' ? SURAHS : SURAHS.filter((s) => downloads.item(reciter, s.number).got > 0);

  return (
    <Screen edges={['top', 'left', 'right']} testID="reciter-downloads">
      <View className="flex-row items-center gap-2 pb-3 pt-2">
        <IconButton icon="chevron-start" label={t('common.back')} onPress={onBack} />
        <Text variant="h2" className="flex-1">
          {name}
        </Text>
      </View>
      <FlatList
        data={list}
        keyExtractor={(s) => String(s.number)}
        initialNumToRender={10}
        contentContainerStyle={{ gap: 8, paddingBottom: insets.bottom + 16 }}
        ListHeaderComponent={
          <View className="gap-3 pb-1">
            <HeldNote held={downloads.held} />
            <Card className="gap-3 p-4">
              <Text variant="small" tone="muted" testID="reciter-sum">
                {t('app.downloads.ofAll', {
                  n: digits(sum.done.length, lang),
                  total: digits(114, lang),
                  size: size(sum.bytes),
                })}
              </Text>
              <DownloadBar part={sum.bytes / (sum.bytes + sum.toCome)} />
              {sum.active.length ? (
                <Button
                  label={t('app.downloads.stopAll')}
                  icon="pause"
                  variant="secondary"
                  fill
                  onPress={() => downloads.pause(reciter, sum.active)}
                  testID="download-stop-all"
                />
              ) : sum.rest.length ? (
                <Button
                  label={t(sum.done.length ? 'app.downloads.getRest' : 'app.downloads.getAll', {
                    size: size(sum.toCome),
                  })}
                  icon="download"
                  fill
                  onPress={() => setAsk({ kind: 'all' })}
                  testID="download-all"
                />
              ) : (
                <Text weight="semibold">{t('app.downloads.complete')}</Text>
              )}
              {sum.bytes > 0 ? (
                <Button
                  label={t('app.downloads.deleteAll')}
                  icon="trash"
                  variant="quiet"
                  fill
                  onPress={() =>
                    setAsk({
                      kind: 'delete',
                      surahs: SURAHS.map((s) => s.number).filter(
                        (n) => downloads.item(reciter, n).got > 0
                      ),
                    })
                  }
                  testID="download-delete-all"
                />
              ) : null}
            </Card>
            <Segmented
              options={[
                { value: 'all', label: t('app.downloads.showAll') },
                { value: 'phone', label: t('app.downloads.onPhone') },
              ]}
              value={show}
              onChange={setShow}
              testID="downloads-show"
            />
          </View>
        }
        ListEmptyComponent={
          <Text tone="muted" fullWidth className="py-6 text-center">
            {t('app.downloads.none')}
          </Text>
        }
        renderItem={({ item: s }) => (
          <SurahDownload
            surah={s}
            item={downloads.item(reciter, s.number)}
            lang={lang}
            onStart={() => downloads.start(reciter, [s.number])}
            onPause={() => downloads.pause(reciter, [s.number])}
            onDelete={() => setAsk({ kind: 'delete', surahs: [s.number] })}
          />
        )}
      />

      {ask?.kind === 'all' ? (
        <Dialog
          visible
          onClose={() => setAsk(null)}
          title={t('app.downloads.askAll')}
          message={t(fits ? 'app.downloads.askAllText' : 'app.downloads.noRoom', {
            reciter: name,
            n: digits(sum.rest.length, lang),
            size: size(sum.toCome),
            free: size(downloads.free),
          })}
          actions={[
            ...(fits
              ? [
                  {
                    label: t('app.downloads.get'),
                    variant: 'primary' as const,
                    onPress: () => {
                      setAsk(null);
                      downloads.start(reciter, sum.rest);
                    },
                    testID: 'download-all-yes',
                  },
                ]
              : []),
            { label: t('common.cancel'), onPress: () => setAsk(null) },
          ]}
        />
      ) : null}
      {ask?.kind === 'delete' ? (
        <Dialog
          visible
          onClose={() => setAsk(null)}
          title={t('app.downloads.askDelete')}
          message={t('app.downloads.askDeleteText', {
            what:
              ask.surahs.length === 1
                ? surahName(SURAHS[ask.surahs[0]! - 1]!, lang)
                : t('app.downloads.surahs', { n: digits(ask.surahs.length, lang) }),
            reciter: name,
            size: size(ask.surahs.reduce((n, s) => n + downloads.item(reciter, s).got, 0)),
          })}
          actions={[
            {
              label: t('app.downloads.delete'),
              variant: 'danger',
              onPress: () => {
                setAsk(null);
                downloads.remove(reciter, ask.surahs);
              },
              testID: 'download-delete-yes',
            },
            { label: t('common.cancel'), onPress: () => setAsk(null) },
          ]}
        />
      ) : null}
    </Screen>
  );
}

function SurahDownload({
  surah,
  item,
  lang,
  onStart,
  onPause,
  onDelete,
}: {
  surah: Surah;
  item: DownloadItem;
  lang: Lang;
  onStart: () => void;
  onPause: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const name = surahName(surah, lang);
  const { phase } = item;
  const all = sizeText(item.size, lang, t);
  const got = t('app.downloads.gotOf', { got: sizeText(item.got, lang, t), size: all });
  const line = {
    none: all,
    waiting: t('app.downloads.waiting', { size: all }),
    running: got,
    paused: t('app.downloads.paused', { got }),
    failed: t('app.downloads.failed'),
    done: t('app.downloads.done', { size: all }),
  }[phase];
  const act: Record<typeof phase, [IconName, string, () => void]> = {
    none: ['download', 'getOne', onStart],
    waiting: ['close', 'cancelOne', onPause],
    running: ['pause', 'pauseOne', onPause],
    paused: ['download', 'goOnOne', onStart],
    failed: ['refresh', 'goOnOne', onStart],
    done: ['trash', 'deleteOne', onDelete],
  };
  const [icon, label, onPress] = act[phase];
  return (
    <View className="min-h-tap flex-row items-center gap-3 rounded-control border border-border bg-surface/50 py-2 pe-2 ps-3">
      <View className="flex-1 gap-1">
        <Text weight="semibold">{`${digits(surah.number, lang)}. ${name}`}</Text>
        <Text
          variant="small"
          tone={phase === 'done' ? 'emerald' : phase === 'failed' ? 'warm' : 'muted'}
          tabular
        >
          {line}
        </Text>
        {phase === 'running' || phase === 'paused' ? (
          <DownloadBar part={item.got / item.size} />
        ) : null}
      </View>
      <IconButton
        icon={icon}
        plain
        label={t(`app.downloads.${label}`, { name })}
        onPress={onPress}
        testID={`download-${surah.number}`}
      />
    </View>
  );
}
