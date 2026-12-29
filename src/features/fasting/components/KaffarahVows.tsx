import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Button, IconButton } from '@/ui/Button';
import { Option } from '@/ui/Inputs';
import { Dialog } from '@/ui/Overlays';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { KAFFARAH_REFS } from '../content/refs';
import { useDebtEdit } from '../hooks/useDebtEdit';
import { OATH_DAYS, parseOwed, RAMADAN_DAYS } from '../logic/page';
import type { FastingSummary, FastingVow } from '../types';
import { ProgressLine, SourceLine } from './parts';
import { CountInput, SaveError } from './SettingsParts';

/** Set up, change and stop a kaffarah (web `FastingSettingsSheet`). The server counts the days kept in a row. */
export function KaffarahSettings({
  summary,
}: {
  summary: Pick<FastingSummary, 'profile' | 'kaffarah'>;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const edit = useDebtEdit();
  const { active, targetDays } = summary.profile.kaffarah;
  const { currentRun, completed } = summary.kaffarah;
  const [changing, setChanging] = useState(false);
  const [days, setDays] = useState(targetDays);
  const num = (n: number) => digits(n, lang);
  const save = (on: boolean, target: number) =>
    edit.mutate(
      { kind: 'kaffarah', active: on, targetDays: target },
      { onSuccess: () => setChanging(false) }
    );
  const left = Math.max(0, targetDays - currentRun);
  const oath = <OathNote />;
  return (
    <View className="gap-2.5" testID="kaffarah-settings">
      <Text weight="bold" accessibilityRole="header">
        {t('fasting.kaffarah')}
      </Text>
      {active && !changing ? (
        <>
          <Text variant="lead" weight="bold">
            {t(targetDays === OATH_DAYS ? 'app.kaffarah.kept' : 'app.kaffarah.keptInRow', {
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
          {targetDays === OATH_DAYS ? oath : <SourceLine r={KAFFARAH_REFS.ramadan} />}
          <Button
            label={t('app.kaffarah.change')}
            variant="secondary"
            fill
            onPress={() => {
              setDays(targetDays);
              setChanging(true);
            }}
            testID="kaffarah-change"
          />
          <Button
            label={t('app.kaffarah.stop')}
            variant="secondary"
            fill
            disabled={edit.isPending}
            onPress={() => save(false, targetDays)}
            testID="kaffarah-stop"
          />
        </>
      ) : (
        <>
          <Text variant="small" tone="muted" fullWidth>
            {t('app.kaffarah.only')}
          </Text>
          <View
            className="gap-2"
            accessibilityRole="radiogroup"
            accessibilityLabel={t('fasting.kaffarah')}
          >
            <Option
              label={t('fasting.dayMany', { n: num(RAMADAN_DAYS) })}
              description={t('app.kaffarah.ramadanNote')}
              selected={days !== OATH_DAYS}
              onPress={() => setDays(RAMADAN_DAYS)}
              testID="kaffarah-60"
            />
            <Option
              label={t('fasting.dayMany', { n: num(OATH_DAYS) })}
              description={t('app.kaffarah.oathNote')}
              selected={days === OATH_DAYS}
              onPress={() => setDays(OATH_DAYS)}
              testID="kaffarah-3"
            />
          </View>
          {days === OATH_DAYS ? oath : <SourceLine r={KAFFARAH_REFS.ramadan} />}
          <Button
            label={t(active ? 'fasting.save' : 'app.kaffarah.start')}
            fill
            disabled={edit.isPending || (active && days === targetDays)}
            onPress={() => save(true, days)}
            testID="kaffarah-save"
          />
          {active ? (
            <Button
              label={t('common.cancel')}
              variant="secondary"
              fill
              onPress={() => setChanging(false)}
              testID="kaffarah-cancel"
            />
          ) : null}
        </>
      )}
      <SaveError error={edit.error} />
    </View>
  );
}

/** Fasting is not the first expiation of an oath, and the schools differ on keeping the three days in a row. */
function OathNote() {
  const { t } = useTranslation();
  return (
    <View className="gap-1.5" testID="kaffarah-oath">
      <Text variant="small" fullWidth>
        {t('app.kaffarah.oathFirst')}
      </Text>
      <Text variant="small" fullWidth>
        {t('app.kaffarah.differ')}
      </Text>
      <SourceLine r={KAFFARAH_REFS.oath} />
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
      <Text weight="bold" accessibilityRole="header">
        {t('app.vows.title')}
      </Text>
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
