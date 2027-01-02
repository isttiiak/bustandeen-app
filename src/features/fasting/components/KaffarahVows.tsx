import { fastDate } from '@bustandeen/core';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { DateField } from '@/features/events/components/DateField';
import { dayText } from '@/features/events/logic/text';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Button, IconButton } from '@/ui/Button';
import { Option } from '@/ui/Inputs';
import { Dialog } from '@/ui/Overlays';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { KAFFARAH_REFS, OATH_SCHOOL_REFS } from '../content/refs';
import { useDebtEdit } from '../hooks/useDebtEdit';
import { kaffarahStart, needsFirstDay } from '../logic/kaffarahStart';
import { OATH_DAYS, parseOwed, RAMADAN_DAYS } from '../logic/page';
import type { FastingSummary, FastingVow, KaffarahProfile, OathCount } from '../types';
import { ProgressLine, SourceLine } from './parts';
import { CountInput, SaveError } from './SettingsParts';

type KaffarahSummary = Pick<FastingSummary, 'profile' | 'kaffarah'>;

/** Set up, change and stop a kaffarah (web `KaffarahSettings`). The server counts its days. */
export function KaffarahSettings({ summary }: { summary: KaffarahSummary }) {
  const { t } = useTranslation();
  const lang = useLang();
  const edit = useDebtEdit();
  const { active, targetDays, startDate, oathCount } = summary.profile.kaffarah;
  const { currentRun, completed } = summary.kaffarah;
  const [changing, setChanging] = useState(false);
  const num = (n: number) => digits(n, lang);
  const save = (kaffarah: KaffarahProfile) =>
    edit.mutate({ kind: 'kaffarah', kaffarah }, { onSuccess: () => setChanging(false) });
  const left = Math.max(0, targetDays - currentRun);
  const oath = targetDays === OATH_DAYS;
  return (
    <View className="gap-2.5" testID="kaffarah-settings">
      {active && !changing ? (
        <>
          <Text variant="lead" weight="bold">
            {t(oath ? 'app.kaffarah.kept' : 'app.kaffarah.keptInRow', {
              run: num(currentRun),
              target: num(targetDays),
            })}
          </Text>
          <ProgressLine value={currentRun} max={targetDays} />
          <Text variant="small" tone="muted" fullWidth>
            {left === 0
              ? t('app.kaffarah.complete')
              : t('app.kaffarah.left', { left: num(left), total: num(completed) })}
          </Text>
          {needsFirstDay(summary) ? (
            <FirstDay
              summary={summary}
              saving={edit.isPending}
              onSave={(date) =>
                save({
                  active: true,
                  targetDays,
                  startDate: date,
                  ...(oathCount ? { oathCount } : {}),
                })
              }
            />
          ) : null}
          {oath ? (
            <>
              <Text variant="small" fullWidth testID="kaffarah-counted">
                {oathCount === 'apart' && startDate
                  ? t('fasting.kaffarahCountedApart', { date: dayText(startDate, lang, true) })
                  : t('fasting.kaffarahCountedInRow')}
              </Text>
              <Text variant="small" fullWidth>
                {t('app.kaffarah.differ')}
              </Text>
              <OathFirst />
            </>
          ) : null}
          <KaffarahSources oath={oath} />
          <Button
            label={t('app.kaffarah.change')}
            variant="secondary"
            fill
            onPress={() => setChanging(true)}
            testID="kaffarah-change"
          />
          <Button
            label={t('app.kaffarah.stop')}
            variant="secondary"
            fill
            disabled={edit.isPending}
            onPress={() => save({ active: false, targetDays })}
            testID="kaffarah-stop"
          />
        </>
      ) : (
        <KaffarahForm
          summary={summary}
          saving={edit.isPending}
          onSave={save}
          onCancel={active ? () => setChanging(false) : undefined}
        />
      )}
      <SaveError error={edit.error} />
    </View>
  );
}

/** A kaffarah begun in an older app has no first day, and the server forgets a finished one without it (G10). The date comes
 *  from the logged fasts, but only the person knows whether it is right: nothing is sent before the button. */
function FirstDay({
  summary,
  saving,
  onSave,
}: {
  summary: KaffarahSummary;
  saving: boolean;
  onSave: (date: string) => void;
}) {
  const { t } = useTranslation();
  const today = fastDate();
  const [picked, setPicked] = useState<string | null>(null);
  const suggested = kaffarahStart(summary, summary.profile.kaffarah.targetDays, today);
  const start = picked ?? suggested.date;
  return (
    <View className="gap-2.5" testID="kaffarah-no-first">
      <Text variant="small" fullWidth>
        {t('app.kaffarah.noFirstDay')}
      </Text>
      <DateField
        label={t('fasting.kaffarahFirstDay')}
        value={start}
        onChange={setPicked}
        max={today}
        today={today}
        testID="kaffarah-first"
      />
      <Text variant="small" tone="muted" fullWidth>
        {t(picked ? 'fasting.kaffarahFirstDayNote' : 'fasting.kaffarahFirstDaySuggested')}
      </Text>
      <Button
        label={t('fasting.save')}
        fill
        disabled={saving}
        onPress={() => onSave(start)}
        testID="kaffarah-first-save"
      />
    </View>
  );
}

/** Which kaffarah it is, how the 3 days of an oath are counted, and from which day. The person says all of it: nothing is
 *  chosen before, and nothing is saved before the button. */
function KaffarahForm({
  summary,
  saving,
  onSave,
  onCancel,
}: {
  summary: KaffarahSummary;
  saving: boolean;
  onSave: (kaffarah: KaffarahProfile) => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const today = fastDate();
  const { active, targetDays, oathCount } = summary.profile.kaffarah;
  const [days, setDays] = useState<number | null>(active ? targetDays : null);
  const [count, setCount] = useState<OathCount>((active && oathCount) || 'in_a_row');
  const [picked, setPicked] = useState<string | null>(null);
  const oath = days === OATH_DAYS;
  const suggested = kaffarahStart(summary, days ?? RAMADAN_DAYS, today);
  const start = picked ?? suggested.date;
  return (
    <>
      <Text variant="small" tone="muted" fullWidth>
        {t('app.kaffarah.only')}
      </Text>
      <Choices title={t('fasting.kaffarahWhich')}>
        <Option
          label={t('fasting.kaffarah60Days')}
          description={t('fasting.kaffarah60For')}
          selected={days === RAMADAN_DAYS}
          onPress={() => setDays(RAMADAN_DAYS)}
          testID="kaffarah-60"
        />
        <Option
          label={t('fasting.kaffarah3Days')}
          description={t('app.kaffarah.oathNote')}
          selected={oath}
          onPress={() => setDays(OATH_DAYS)}
          testID="kaffarah-3"
        />
      </Choices>
      {oath ? (
        <>
          <OathFirst />
          <Choices title={t('fasting.kaffarahHow')}>
            <Option
              label={t('fasting.kaffarahInRow')}
              description={t('fasting.kaffarahInRowWho')}
              selected={count === 'in_a_row'}
              onPress={() => setCount('in_a_row')}
              testID="kaffarah-in-row"
            />
            <Option
              label={t('fasting.kaffarahApart')}
              description={t('fasting.kaffarahApartWho')}
              selected={count === 'apart'}
              onPress={() => setCount('apart')}
              testID="kaffarah-apart"
            />
          </Choices>
          <Text variant="small" fullWidth>
            {t('fasting.kaffarahDiffer')}
          </Text>
        </>
      ) : null}
      {days === null ? null : (
        <>
          <DateField
            label={t('fasting.kaffarahFirstDay')}
            value={start}
            onChange={setPicked}
            max={today}
            today={today}
            testID="kaffarah-first"
          />
          <Text variant="small" tone="muted" fullWidth>
            {[
              t('fasting.kaffarahFirstDayNote'),
              suggested.fromLog && !picked ? t('fasting.kaffarahFirstDaySuggested') : null,
            ]
              .filter(Boolean)
              .join(' ')}
          </Text>
          <KaffarahSources oath={oath} />
        </>
      )}
      <Button
        label={t(active ? 'fasting.save' : 'app.kaffarah.start')}
        fill
        disabled={saving || days === null}
        onPress={() => {
          if (days !== null)
            onSave({
              active: true,
              targetDays: days,
              startDate: start,
              ...(oath ? { oathCount: count } : {}),
            });
        }}
        testID="kaffarah-save"
      />
      {onCancel ? (
        <Button
          label={t('common.cancel')}
          variant="secondary"
          fill
          onPress={onCancel}
          testID="kaffarah-cancel"
        />
      ) : null}
    </>
  );
}

function Choices({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2" accessibilityRole="radiogroup" accessibilityLabel={title}>
      <Text variant="small" weight="bold" fullWidth>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Fasting is not the first expiation of an oath. */
function OathFirst() {
  const { t } = useTranslation();
  return (
    <Text variant="small" fullWidth testID="kaffarah-oath">
      {t('app.kaffarah.oathFirst')}
    </Text>
  );
}

function KaffarahSources({ oath }: { oath: boolean }) {
  return (
    <View className="gap-0.5">
      {(oath ? [KAFFARAH_REFS.oath, ...OATH_SCHOOL_REFS] : [KAFFARAH_REFS.ramadan]).map((r) => (
        <SourceLine key={r.url} r={r} />
      ))}
    </View>
  );
}

/** The vows with what is kept of each, and adding or deleting one. */
export function VowSettings({ vows }: { vows: readonly FastingVow[] }) {
  const { t } = useTranslation();
  const lang = useLang();
  const edit = useDebtEdit();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState<FastingVow | null>(null);
  const num = (n: number) => digits(n, lang);
  const days = parseOwed(typed);
  const close = () => {
    setAdding(false);
    setTitle('');
    setTyped('');
  };
  const vowSays = (v: FastingVow) => {
    const left = v.targetDays - v.completed;
    return left <= 0
      ? t('app.vows.fulfilled')
      : t('app.vows.progress', {
          done: num(v.completed),
          target: num(v.targetDays),
          left: num(left),
        });
  };
  return (
    <View className="gap-2.5" testID="vow-settings">
      <Text variant="small" tone="muted" fullWidth>
        {t('app.vows.hadith')}
      </Text>
      {vows.length === 0 ? (
        <Text variant="small" fullWidth>
          {t('app.vows.none')}
        </Text>
      ) : null}
      {vows.map((v) => (
        <View key={v.id} className="gap-2">
          <View className="flex-row items-center gap-2">
            <View className="flex-1" accessible>
              <Text weight="semibold">{v.title}</Text>
              <Text variant="small" tone="muted" fullWidth>
                {vowSays(v)}
              </Text>
            </View>
            <IconButton
              icon="trash"
              label={t('app.vows.delete', { title: v.title })}
              onPress={() => {
                edit.reset();
                setAsked(v);
              }}
              testID={`vow-delete-${v.id}`}
            />
          </View>
          <ProgressLine value={v.completed} max={v.targetDays} />
        </View>
      ))}
      {adding ? (
        <View className="gap-2.5">
          <TextField
            label={t('app.vows.what')}
            placeholder={t('app.vows.example')}
            value={title}
            onChangeText={setTitle}
            autoFocus
            autoCapitalize="sentences"
            maxLength={100}
            testID="vow-title"
          />
          <Text variant="small" weight="semibold">
            {t('app.vows.days')}
          </Text>
          <CountInput
            label={t('app.vows.days')}
            typed={typed}
            onTyped={setTyped}
            value={days}
            min={1}
            onStep={(by) => setTyped(num((days ?? 0) + by))}
            testID="vow-days"
          />
          <Button
            label={t('app.vows.save')}
            fill
            disabled={!title.trim() || !days || edit.isPending}
            onPress={() => {
              if (days)
                edit.mutate({ kind: 'addVow', title, targetDays: days }, { onSuccess: close });
            }}
            testID="vow-save"
          />
          <Button
            label={t('common.cancel')}
            variant="secondary"
            fill
            onPress={close}
            testID="vow-cancel"
          />
        </View>
      ) : (
        <Button
          label={t('app.vows.add')}
          icon="plus"
          variant="secondary"
          fill
          onPress={() => {
            edit.reset();
            setAdding(true);
          }}
          testID="vow-add"
        />
      )}
      {asked ? null : <SaveError error={edit.error} />}
      <Dialog
        visible={asked !== null}
        onClose={() => setAsked(null)}
        title={t('app.vows.deleteTitle')}
        message={t('app.vows.deleteNote', { title: asked?.title ?? '' })}
        note={edit.isError ? t('app.vows.deleteFail') : undefined}
        actions={[
          { label: t('common.cancel'), onPress: () => setAsked(null), testID: 'vow-keep' },
          {
            label: t('app.vows.deleteYes'),
            variant: 'danger',
            loading: edit.isPending,
            onPress: () => {
              if (asked)
                edit.mutate(
                  { kind: 'deleteVow', id: asked.id },
                  { onSuccess: () => setAsked(null) }
                );
            },
            testID: 'vow-delete-yes',
          },
        ]}
      />
    </View>
  );
}
