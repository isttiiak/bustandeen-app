import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, TextInput, useWindowDimensions, View } from 'react-native';

import { loadSurah, type AyahSpot } from '@/content/quran/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/fonts';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Dialog, Sheet, useToast } from '@/ui/Overlays';
import { isArabic, Text } from '@/ui/Text';

import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import { useQuranNotes } from '../hooks/useQuranNotes';
import { nameOf } from '../logic/names';
import { onScreen } from '../logic/readerText';
import { NOTE_MAX, noteOpKey } from '../logic/writes';
import { quranWrites } from '../writesStore';
import { ArabicText } from './ArabicText';

/** "Only you can see your notes." */
export function PrivateLine() {
  const { t } = useTranslation();
  return (
    <View className="flex-1 flex-row items-start gap-1.5">
      <View className="pt-0.5">
        <Icon name="lock" size={14} />
      </View>
      <Text variant="caption" tone="muted" className="flex-1">
        {t('quranNotes.private')}
      </Text>
    </View>
  );
}

/**
 * The person's own note on one āyah (web `NoteSheet`). Mount it only while it is open: each opening starts from the stored
 * text. Leaving with unsaved words asks first, and a note that was refused keeps its text here. The keyboard waits for a tap on
 * the field: Android does not reliably open it for a sheet that is still coming up.
 */
export function NoteSheet({
  spot,
  onType,
  onClose,
}: {
  spot: AyahSpot;
  /** Someone is writing. */
  onType?: () => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const theme = useTheme();
  const { show } = useToast();
  const keyboard = useKeyboardHeight();
  const { height } = useWindowDimensions();
  const { surah, ayah } = spot;
  const { data, isError, byAyah } = useQuranNotes();
  const stored = byAyah.get(noteOpKey(spot));
  // Null until typed: the stored note may still be on its way.
  const [draft, setDraft] = useState<string | null>(null);
  const [asking, setAsking] = useState<'discard' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const text = draft ?? stored?.text ?? '';
  const changed = draft !== null && draft.trim() !== (stored?.text ?? '').trim();
  // Writing over a note that could not be read or loaded would lose it.
  const closed = stored?.unreadable ? 'unreadable' : !data && isError ? 'loadFailed' : null;
  const writable = !!data && !closed && !busy;
  const refused = stored?.refused;
  const problem = refused
    ? t(refused === 'full' ? 'app.quran.notesFull' : 'app.quran.noteKept')
    : failed
      ? t('quranNotes.saveFailed')
      : null;

  const leave = () => {
    if (busy) return;
    if (changed) setAsking('discard');
    else onClose();
  };
  const write = async (next: string) => {
    setBusy(true);
    setFailed(false);
    try {
      const fate = await quranWrites().saveNote({ surah, ayah, text: next });
      if (fate === 'saved' || fate === 'waiting') {
        if (fate === 'waiting') show(t('quranNotes.savedOffline'));
        else show(t(next ? 'quranNotes.saved' : 'quranNotes.deleted'), 'success');
        return onClose();
      }
      setFailed(true);
    } catch {
      // Nothing about the error is logged: the text is private.
      setFailed(true);
    }
    setBusy(false);
  };

  return (
    <Sheet
      visible
      guarded
      onClose={leave}
      title={`${t('quranNotes.title')} · ${nameOf(surah, lang)} ${digits(`${surah}:${ayah}`, lang)}`}
      closeLabel={t('app.closeSheet')}
    >
      <View className="shrink gap-3" style={{ paddingBottom: keyboard }} testID="note-sheet">
        <ScrollView
          className="grow-0 rounded-control border border-border bg-surface/50"
          contentContainerClassName="p-3"
          // With the keyboard open the field needs the room.
          style={{ maxHeight: height * (keyboard ? 0.12 : 0.26) }}
        >
          <ArabicText size={22} line={2}>
            {onScreen(loadSurah(surah).ayahs[ayah - 1] ?? '')}
          </ArabicText>
        </ScrollView>
        {closed ? (
          <Text
            tone="muted"
            fullWidth
            className="py-6 text-center"
            accessibilityRole="alert"
            testID="note-closed"
          >
            {t(`quranNotes.${closed}`)}
          </Text>
        ) : (
          <>
            {problem ? (
              <Text
                variant="small"
                tone="danger"
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                testID="note-problem"
              >
                {problem}
              </Text>
            ) : null}
            <TextInput
              value={text}
              onChangeText={(next) => {
                setDraft(next);
                onType?.();
              }}
              multiline
              editable={writable}
              maxLength={NOTE_MAX}
              placeholder={t('quranNotes.placeholder')}
              placeholderTextColor={theme
                .color('ink')
                .replace('rgb(', 'rgba(')
                .replace(')', ', 0.6)')}
              accessibilityLabel={t('quranNotes.title')}
              selectionColor={theme.color('emerald')}
              textAlignVertical="top"
              className="shrink rounded-control border border-border bg-surface/50 p-3 text-ink"
              style={{
                fontSize: 16,
                lineHeight: 26,
                fontFamily: isArabic(text)
                  ? fonts.arabic
                  : lang === 'bn'
                    ? fonts.bangla
                    : fonts.body,
                minHeight: 96,
                height: height * 0.24,
              }}
              testID="note-field"
            />
            <View className="flex-row items-start gap-3">
              <PrivateLine />
              <Text variant="caption" tone="muted" tabular testID="note-length">
                {`${digits(text.length, lang)} / ${digits(NOTE_MAX, lang)}`}
              </Text>
            </View>
            <View className="flex-row flex-wrap items-center justify-between gap-3">
              {stored && !busy ? (
                <Button
                  variant="danger"
                  icon="trash"
                  label={t('quranNotes.delete')}
                  onPress={() => setAsking('delete')}
                  testID="note-delete"
                />
              ) : (
                <View />
              )}
              <Button
                label={t('quranNotes.save')}
                loading={busy}
                disabled={!writable || !text.trim() || !(changed || refused)}
                onPress={() => void write(text.trim())}
                testID="note-save"
              />
            </View>
          </>
        )}
      </View>
      <Dialog
        visible={asking !== null}
        onClose={() => setAsking(null)}
        title={t(asking === 'delete' ? 'quranNotes.deleteTitle' : 'quranNotes.discardTitle')}
        message={t(asking === 'delete' ? 'quranNotes.deleteMsg' : 'quranNotes.discardMsg')}
        actions={[
          { label: t('common.cancel'), onPress: () => setAsking(null) },
          {
            label: t(asking === 'delete' ? 'quranNotes.delete' : 'quranNotes.discard'),
            variant: 'danger',
            onPress: () => {
              setAsking(null);
              if (asking === 'delete') void write('');
              else onClose();
            },
            testID: 'note-sure',
          },
        ]}
      />
    </Sheet>
  );
}
