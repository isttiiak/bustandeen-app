import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelRatio, ScrollView, useWindowDimensions, View, type ViewInstance } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { getSurah, type AyahSpot } from '@/content/quran/text';
import { EDITIONS, type EditionKey } from '@/content/quran/translations';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import {
  canSaveImage,
  canShareImage,
  saveImage,
  shareImage,
  shareText,
} from '@/platform/shareImage';
import { Button, IconButton } from '@/ui/Button';
import { Chip, Segmented } from '@/ui/Inputs';
import { EmptyState } from '@/ui/Layout';
import { useToast } from '@/ui/Overlays';
import { PageHead } from '@/ui/PageHead';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { CARD_WIDTH, COLOURINGS, colouringOf, heightOf, LOOK_IDS, SHAPES } from '../share/looks';
import { lastOf, passageText, whereOf, type Passage } from '../share/passage';
import { ShareArt } from '../share/ShareArt';
import { ShareCard, type Outcome } from '../share/ShareCard';
import { setCardStyle, surprise, useCardStyle } from '../share/sharePrefs';
import { useEditions } from '../store';

const THUMB = 68;

/** An āyah, or a few in a row, as a picture to send or keep (web `ShareAyahModal`), with pictures of the app's own. */
export function ShareScreen({ spot, onBack }: { spot: AyahSpot; onBack: () => void }) {
  const { t } = useTranslation();
  const total = getSurah(spot.surah)?.ayahs ?? 0;
  if (spot.ayah < 1 || spot.ayah > total) {
    return (
      <SafeAreaView className="flex-1 bg-void px-4 pt-2">
        <PageHead title={t('app.quranShare.title')} onBack={onBack} />
        <EmptyState
          icon="book"
          title={t('app.quran.notOpened')}
          message={t('app.quran.notOpenedHint')}
        />
      </SafeAreaView>
    );
  }
  return <Share spot={spot} onBack={onBack} />;
}

function Share({ spot, onBack }: { spot: AyahSpot; onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { show } = useToast();
  const style = useCardStyle();
  const [editions, setEditions] = useState<readonly EditionKey[]>(useEditions());
  const [passage, setPassage] = useState<Passage>({
    surah: spot.surah,
    from: spot.ayah,
    to: spot.ayah,
  });
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [busy, setBusy] = useState<'share' | 'save' | null>(null);
  const card = useRef<ViewInstance>(null);

  const where = whereOf(passage, lang);
  const ready = outcome !== null && !outcome.over;
  const missing = outcome ? editions.length - outcome.editions.length : 0;
  const note = outcome?.over
    ? t(passage.from === passage.to ? 'app.quranShare.overOne' : 'app.quranShare.over')
    : missing > 0
      ? t(missing < editions.length ? 'app.quranShare.someLeftOut' : 'app.quranShare.leftOut')
      : null;

  // As large as it can be beside the choices; the card itself keeps its full size and is only shown smaller.
  const height = heightOf(style.shape);
  const scale = Math.min(
    (Math.min(window.width, 640) - 32) / CARD_WIDTH,
    Math.max(260, window.height * 0.44) / height
  );
  const full = { width: CARD_WIDTH / PixelRatio.get(), height: height / PixelRatio.get() };

  const send = async (how: 'share' | 'save') => {
    if (busy) return;
    setBusy(how);
    const name = `bustandeen-${passage.surah}-${passage.from}${passage.to > passage.from ? `-${passage.to}` : ''}`;
    try {
      if (how === 'share') await shareImage(card.current, name, where);
      else {
        await saveImage(card.current, name);
        show(t('app.quranShare.saved'), 'success');
      }
    } catch {
      show(t('app.quranShare.failed'), 'warning');
    } finally {
      setBusy(null);
    }
  };
  const sendText = () =>
    void shareText(passageText(passage, editions, lang)).catch(() =>
      show(t('app.quranShare.failed'), 'warning')
    );

  const choose = (key: EditionKey) =>
    setEditions((now) =>
      now.includes(key)
        ? now.filter((k) => k !== key)
        : EDITIONS.map((e) => e.key).filter((k) => k === key || now.includes(k))
    );
  const many = passage.to > passage.from;
  /** The main action where no picture can be made. */
  const textButton = (main: boolean) => (
    <Button
      fill={main}
      center
      variant={main ? 'primary' : 'quiet'}
      icon="clipboard"
      label={t('app.quranShare.text')}
      onPress={sendText}
      testID="share-text"
    />
  );

  return (
    <SafeAreaView className="flex-1 bg-void" edges={['top', 'left', 'right']}>
      <View className="w-full max-w-[640px] self-center px-4 pb-2 pt-2">
        <PageHead title={t('app.quranShare.title')} onBack={onBack} />
      </View>
      <ScrollView
        className="flex-1"
        contentContainerClassName="w-full max-w-[640px] gap-5 self-center pb-6"
        testID="share-screen"
      >
        <View
          className="self-center overflow-hidden rounded-control border border-border"
          style={{ width: CARD_WIDTH * scale, height: height * scale }}
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('app.quranShare.preview', { where })}
        >
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
              ...full,
              transformOrigin: 'top left',
              transform: [{ scale: scale * PixelRatio.get() }],
            }}
          >
            <ShareCard
              ref={card}
              passage={passage}
              editions={editions}
              style={style}
              onOutcome={setOutcome}
            />
          </View>
        </View>
        {note ? (
          <Text
            variant="small"
            tone={outcome?.over ? 'danger' : 'muted'}
            fullWidth
            className="px-4 text-center"
            accessibilityLiveRegion="polite"
            testID="share-note"
          >
            {note}
          </Text>
        ) : null}

        <View className="gap-2">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2 px-4"
            accessibilityRole="radiogroup"
            accessibilityLabel={t('app.quranShare.look.title')}
          >
            {LOOK_IDS.map((look) => {
              const on = look === style.look;
              return (
                <PressableScale
                  key={look}
                  haptic="select"
                  onPress={() => setCardStyle({ ...style, look })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on }}
                  accessibilityLabel={t(`app.quranShare.look.${look}`)}
                  className="items-center gap-1"
                  testID={`look-${look}`}
                >
                  <View
                    className={`overflow-hidden rounded-[12px] border-2 p-0.5 ${on ? 'border-emerald' : 'border-transparent'}`}
                  >
                    <View className="overflow-hidden rounded-[8px]">
                      <ShareArt
                        look={look}
                        colour={on ? style.colour : 0}
                        shape="portrait"
                        width={THUMB}
                      />
                    </View>
                  </View>
                  <Text
                    tight
                    variant="caption"
                    weight={on ? 'bold' : 'medium'}
                    tone={on ? 'emerald' : 'muted'}
                  >
                    {t(`app.quranShare.look.${look}`)}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
          <View className="flex-row flex-wrap items-center justify-between gap-2 px-4">
            <View
              className="flex-row"
              accessibilityRole="radiogroup"
              accessibilityLabel={t('app.quranShare.colour.title')}
            >
              {Array.from({ length: COLOURINGS }, (_, i) => {
                const c = colouringOf(style.look, i);
                const on = i === style.colour;
                return (
                  <PressableScale
                    key={i}
                    haptic="select"
                    onPress={() => setCardStyle({ ...style, colour: i })}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on, checked: on }}
                    accessibilityLabel={t('app.quranShare.colour.n', { n: digits(i + 1, lang) })}
                    className="h-tap w-tap items-center justify-center"
                    testID={`colour-${i}`}
                  >
                    <View
                      className={`h-9 w-9 items-center justify-center rounded-full border-2 ${on ? 'border-emerald' : 'border-edge'}`}
                      style={{ backgroundColor: c.ground[1] }}
                    >
                      <View
                        className="h-3.5 w-3.5 rounded-full"
                        style={{ backgroundColor: c.accent }}
                      />
                    </View>
                  </PressableScale>
                );
              })}
            </View>
            <Button
              variant="secondary"
              icon="sparkles"
              label={t('app.quranShare.colour.shuffle')}
              onPress={() => setCardStyle(surprise(style))}
              testID="share-surprise"
            />
          </View>
        </View>

        <View className="gap-4 px-4">
          <Segmented
            options={SHAPES.map(({ id }) => ({
              value: id,
              label: t(`app.quranShare.shape.${id}`),
            }))}
            value={style.shape}
            onChange={(shape) => setCardStyle({ ...style, shape })}
            testID="share-shape"
          />
          <View className="flex-row flex-wrap items-center gap-2">
            <Text variant="small" weight="semibold" className="me-1">
              {t('app.quranShare.meaning.title')}
            </Text>
            {EDITIONS.map(({ key, lang: of }) => (
              <Chip
                key={key}
                label={t(`app.quranShare.meaning.${of}`)}
                selected={editions.includes(key)}
                onPress={() => choose(key)}
                testID={`share-edition-${key}`}
              />
            ))}
          </View>
          {lastOf(passage) > passage.from ? (
            <View className="flex-row items-center gap-3">
              <Text
                variant="small"
                weight="semibold"
                className="flex-1"
                accessibilityLiveRegion="polite"
              >
                {many
                  ? t('app.quranShare.upTo.many', {
                      from: digits(passage.from, lang),
                      to: digits(passage.to, lang),
                    })
                  : t('app.quranShare.upTo.one', { n: digits(passage.from, lang) })}
              </Text>
              <IconButton
                icon="minus"
                label={t('app.quranShare.upTo.fewer')}
                disabled={!many}
                onPress={() => setPassage({ ...passage, to: passage.to - 1 })}
                testID="share-fewer"
              />
              <IconButton
                icon="plus"
                label={t('app.quranShare.upTo.more')}
                disabled={passage.to >= lastOf(passage) || outcome?.over}
                onPress={() => setPassage({ ...passage, to: passage.to + 1 })}
                testID="share-more"
              />
            </View>
          ) : null}
          {canShareImage ? textButton(false) : null}
        </View>
      </ScrollView>
      <View
        className="border-t border-border/70 bg-deep px-4 pt-2"
        style={{ paddingBottom: insets.bottom + 8 }}
      >
        <View className="w-full max-w-[640px] flex-row gap-3 self-center">
          {canSaveImage ? (
            <Button
              variant="secondary"
              icon="download"
              label={t('app.quranShare.save')}
              loading={busy === 'save'}
              disabled={!ready || busy === 'share'}
              onPress={() => void send('save')}
              testID="share-save"
            />
          ) : null}
          <View className="flex-1">
            {canShareImage ? (
              <Button
                fill
                icon="share"
                label={t('app.quranShare.image')}
                loading={busy === 'share'}
                disabled={!ready || busy === 'save'}
                onPress={() => void send('share')}
                testID="share-image"
              />
            ) : (
              textButton(true)
            )}
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}
