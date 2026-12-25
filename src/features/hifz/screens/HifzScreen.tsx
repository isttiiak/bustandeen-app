import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getSurah, type AyahSpot } from '@/content/quran/text';
import { GuestLine } from '@/features/quran/components/GuestLine';
import { ProgressLine } from '@/features/quran/components/ProgressLine';
import { nameOf } from '@/features/quran/logic/names';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useCacheOwner } from '@/lib/query';
import { Button, IconButton } from '@/ui/Button';
import { Card, Tile } from '@/ui/Card';
import { Skeleton } from '@/ui/Feedback';
import { Icon } from '@/ui/Icon';
import { OfflineNote, SectionTitle } from '@/ui/Layout';
import { Dialog, useToast } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { LearnSheet } from '../components/LearnSheet';
import { ReviewSheet } from '../components/ReviewSheet';
import { TargetsSheet } from '../components/TargetsSheet';
import { useHifz, useHifzDropped } from '../hooks/useHifz';
import { GUEST_HIFZ } from '../logic/writes';
import type { HifzDay, HifzEntry, HifzState } from '../types';
import { hifzWrites } from '../writesStore';

const STATES = ['new', 'learning', 'consolidating', 'solid'] as const;
const STATE_COLOR: Record<HifzState, string> = {
  new: 'bg-ink/30',
  learning: 'bg-data-none/70',
  consolidating: 'bg-data-mid',
  solid: 'bg-data-good',
};
const STATE_LABEL: Record<HifzState, string> = {
  new: 'hifz.stateNew',
  learning: 'hifz.stateLearning',
  consolidating: 'hifz.stateConsolidating',
  solid: 'hifz.stateSolid',
};

type Open =
  | { sheet: 'targets' }
  | { sheet: 'learn'; next: AyahSpot | null }
  | { sheet: 'review'; spot: AyahSpot }
  | { sheet: 'remove'; spot: AyahSpot };

/** Memorising and revising (web `pages/QuranHifz.tsx`). */
export function HifzScreen({ onBack }: { onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { show } = useToast();
  const signedIn = useCacheOwner() !== null;
  const { data, isError, waitingReviews } = useHifz();
  const day = data ?? (signedIn ? null : GUEST_HIFZ);
  const [open, setOpen] = useState<Open | null>(null);
  useHifzDropped();

  const close = () => setOpen(null);
  /** A guest sees a new account's page; the first save asks to sign in. */
  const save = (write: () => Promise<unknown>) => {
    close();
    if (!signedIn) return router.push('/sign-in');
    write().catch(() => show(t('app.signOut.refused'), 'warning'));
  };
  const removing = open?.sheet === 'remove' ? open.spot : null;

  return (
    <Screen edges={['top', 'left', 'right']} testID="hifz-screen">
      <FlatList
        data={day?.due ?? []}
        keyExtractor={(e) => `${e.surah}:${e.ayah}`}
        renderItem={({ item }) => (
          <DueRow
            entry={item}
            onReview={() => setOpen({ sheet: 'review', spot: item })}
            onRemove={() => setOpen({ sheet: 'remove', spot: item })}
          />
        )}
        initialNumToRender={10}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingTop: 8, paddingBottom: insets.bottom + 16 }}
        ListHeaderComponent={
          <View className="gap-4">
            <View className="flex-row items-center gap-2">
              <IconButton icon="chevron-start" label={t('common.back')} onPress={onBack} />
              <Text variant="h1" className="flex-1">
                {t('hifz.title')}
              </Text>
            </View>
            {signedIn ? null : <GuestLine />}
            {day ? (
              <>
                <Targets
                  day={day}
                  onEdit={() =>
                    signedIn ? setOpen({ sheet: 'targets' }) : router.push('/sign-in')
                  }
                />
                <AddNew next={day.nextNew} onLearn={(next) => setOpen({ sheet: 'learn', next })} />
                <DueHead due={day.due.length} waiting={waitingReviews} />
              </>
            ) : isError ? (
              <OfflineNote message={t('salatTracker.needsConnection')} />
            ) : (
              <Skeleton height={340} radius={28} />
            )}
          </View>
        }
        ListFooterComponent={day ? <Strength day={day} /> : undefined}
      />
      {open?.sheet === 'targets' && day ? (
        <TargetsSheet targets={day.targets} onClose={close} />
      ) : null}
      {open?.sheet === 'learn' ? (
        <LearnSheet
          next={open.next}
          onClose={close}
          onConfirm={(spot, how) => save(() => hifzWrites().add(spot, how))}
        />
      ) : null}
      {open?.sheet === 'review' ? (
        <ReviewSheet
          spot={open.spot}
          onClose={close}
          onResult={(result) => save(() => hifzWrites().review(open.spot, result))}
        />
      ) : null}
      <Dialog
        visible={removing !== null}
        onClose={close}
        title={t('hifz.removeTitle')}
        message={
          removing
            ? t('hifz.removeMsg', {
                surah: nameOf(removing.surah, lang),
                ayah: digits(removing.ayah, lang),
              })
            : undefined
        }
        actions={[
          { label: t('common.cancel'), onPress: close },
          {
            label: t('hifz.yesRemove'),
            variant: 'danger',
            onPress: () => (removing ? save(() => hifzWrites().remove(removing)) : close()),
            testID: 'hifz-remove-sure',
          },
        ]}
      />
    </Screen>
  );
}

function Targets({ day, onEdit }: { day: HifzDay; onEdit: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { targets, today, streak } = day;
  const lines = [
    { label: 'hifz.newLabel', done: today.newCount, target: targets.dailyNewTarget },
    { label: 'hifz.revisionLabel', done: today.revisionCount, target: targets.dailyRevisionTarget },
  ];
  return (
    <Card className="gap-3 p-4" testID="hifz-targets">
      <View className="flex-row items-center gap-2">
        <View className="flex-1">
          <SectionTitle icon="check">{t('hifz.todayTitle')}</SectionTitle>
        </View>
        <View
          accessible
          accessibilityLabel={t('quranHabit.dayStreak', { n: digits(streak, lang) })}
          className="flex-row items-center gap-1"
        >
          <Icon name="fire" size={18} color="warm" />
          <Text tone="warm" weight="bold" tabular testID="hifz-streak">
            {digits(streak, lang)}
          </Text>
        </View>
        <IconButton
          icon="sliders"
          label={`${t('hifz.editTargets')}, ${t('hifz.todayTitle')}`}
          onPress={onEdit}
          testID="hifz-edit"
        />
      </View>
      {lines.map(({ label, done, target }) => (
        <View key={label} accessible className="gap-1.5">
          <View className="flex-row justify-between gap-3">
            <Text variant="small" tone="muted">
              {t(label)}
            </Text>
            <Text variant="small" tabular testID={label}>
              {`${digits(done, lang)} / ${digits(target, lang)}`}
            </Text>
          </View>
          <ProgressLine percent={(done / Math.max(1, target)) * 100} />
        </View>
      ))}
    </Card>
  );
}

function AddNew({
  next,
  onLearn,
}: {
  next: AyahSpot | null;
  onLearn: (next: AyahSpot | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  return (
    <Card className="gap-3 p-4" testID="hifz-add">
      <SectionTitle icon="plus">{t('hifz.addNewTitle')}</SectionTitle>
      {next ? (
        <>
          <View>
            <Text weight="bold">{nameOf(next.surah, lang)}</Text>
            <Text variant="small" tone="muted" testID="hifz-next">
              {t('hifz.ayahNo', { n: digits(next.ayah, lang) })}
            </Text>
          </View>
          <Button
            fill
            label={t('hifz.startMemorising')}
            onPress={() => onLearn(next)}
            testID="hifz-start"
          />
        </>
      ) : (
        <Text tone="muted">{t('hifz.allMemorised')}</Text>
      )}
      <Button
        variant="quiet"
        label={t('hifz.pickDifferent')}
        iconEnd="chevron-end"
        onPress={() => onLearn(null)}
        testID="hifz-pick-open"
      />
    </Card>
  );
}

function DueHead({ due, waiting }: { due: number; waiting: number }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  return (
    <View className="gap-2 px-1 pb-1">
      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          <SectionTitle icon="refresh">{t('hifz.dueTitle')}</SectionTitle>
        </View>
        <Text variant="small" tone="muted" testID="hifz-due-count">
          {t('hifz.dueCount', { n: digits(due, lang) })}
        </Text>
      </View>
      {waiting > 0 ? (
        <OfflineNote message={t('app.hifz.waiting', { n: digits(waiting, lang) })} />
      ) : null}
      {due === 0 ? <Text tone="muted">{t('hifz.dueEmpty')}</Text> : null}
    </View>
  );
}

function DueRow({
  entry: { surah, ayah, state },
  onReview,
  onRemove,
}: {
  entry: HifzEntry;
  onReview: () => void;
  onRemove: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const name = nameOf(surah, lang);
  const where = `${t('hifz.ayahNo', { n: digits(ayah, lang) })} · ${t(STATE_LABEL[state])}`;
  return (
    <Card className="flex-row items-center pe-1">
      <PressableScale
        onPress={onReview}
        accessibilityRole="button"
        accessibilityLabel={`${t('hifz.review')}, ${name}, ${where}`}
        containerClassName="flex-1"
        className="min-h-tap flex-row items-center gap-3 py-2.5 ps-4"
        testID={`due-${surah}:${ayah}`}
      >
        <View className={`h-2.5 w-2.5 rounded-full ${STATE_COLOR[state]}`} />
        <View className="flex-1">
          <Text weight="bold">{name}</Text>
          <Text variant="small" tone="muted">
            {where}
          </Text>
        </View>
        <Text variant="small" weight="bold" tone="emerald">
          {t('hifz.review')}
        </Text>
      </PressableScale>
      <IconButton
        plain
        icon="trash"
        label={t('hifz.removeAria', { surah: digits(surah, lang), ayah: digits(ayah, lang) })}
        onPress={onRemove}
        testID={`due-remove-${surah}:${ayah}`}
      />
    </Card>
  );
}

/** The surahs begun, greener the more of them is solid, and the āyāt of each state. */
function Strength({ day: { surahs, totals } }: { day: HifzDay }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const most = Math.max(1, ...surahs.map((s) => getSurah(s.surah)?.ayahs ?? 0));
  return (
    <View className="gap-4 pt-2">
      <Card className="gap-3 p-4" testID="hifz-surahs">
        <SectionTitle icon="chart">{t('hifz.heatmapTitle')}</SectionTitle>
        <Text variant="small" tone="muted">
          {t(surahs.length ? 'hifz.heatmapHint' : 'hifz.heatmapEmpty')}
        </Text>
        {surahs.length ? (
          <View className="flex-row flex-wrap gap-2">
            {surahs.map(({ surah, memorised, solid }) => {
              const total = getSurah(surah)?.ayahs ?? 0;
              // The website's tint: how much is solid, faded where few āyāt are begun.
              const tint =
                (0.12 + (memorised ? solid / memorised : 0) * 0.4) *
                Math.min(1, 0.5 + memorised / most / 2);
              return (
                <View
                  key={surah}
                  accessible
                  accessibilityLabel={`${nameOf(surah, lang)}, ${digits(memorised, lang)} / ${digits(total, lang)}, ${t('hifz.stateSolid')} ${digits(solid, lang)}`}
                  className="h-11 w-11 items-center justify-center overflow-hidden rounded-control border border-border"
                  testID={`strength-${surah}`}
                >
                  <View className="absolute inset-0 bg-data-good" style={{ opacity: tint }} />
                  <Text tight variant="small" weight="bold" tabular maxFontSizeMultiplier={1.2}>
                    {digits(surah, lang)}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </Card>
      {[STATES.slice(0, 2), STATES.slice(2)].map((row, i) => (
        <View key={i} className="flex-row gap-3">
          {row.map((s) => (
            <View key={s} accessible className="flex-1">
              <Tile className="grow">
                <Text variant="h2" tabular testID={`total-${s}`}>
                  {digits(totals[s], lang)}
                </Text>
                <View className="flex-row items-center gap-1.5">
                  <View className={`h-2.5 w-2.5 rounded-full ${STATE_COLOR[s]}`} />
                  <Text variant="caption" tone="muted">
                    {t(STATE_LABEL[s])}
                  </Text>
                </View>
              </Tile>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
