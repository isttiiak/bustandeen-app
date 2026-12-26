import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo } from 'react';

import { EDITIONS } from '@/content/quran/translations';
import { HifzScreen } from '@/features/hifz/screens/HifzScreen';
import { setLang } from '@/features/settings/langStore';
import { setThemeMode } from '@/theme/ThemeProvider';
import type { ThemeMode } from '@/theme/resolve';

import { KhatamReader } from '../screens/KhatamReader';
import { KhatamScreen } from '../screens/KhatamScreen';
import { QuranHomeScreen } from '../screens/QuranHomeScreen';
import { ListenScreen } from '../screens/ListenScreen';
import { DownloadsScreen } from '../screens/DownloadsScreen';
import { ReciterDownloadsScreen } from '../screens/ReciterDownloadsScreen';
import { ReaderScreen } from '../screens/ReaderScreen';
import { SavedScreen } from '../screens/SavedScreen';
import { SpecialScreen } from '../screens/SpecialScreen';
import { SurahListScreen } from '../screens/SurahListScreen';
import { getLastRead, useLastRead } from '../place';
import { RECITERS } from '../logic/reciters';
import { setSample, useSampleDownloads, type SampleKind } from './downloadsSample';
import { QuranNumbers } from './QuranNumbers';
import { READER_VIEWS, setArabicSize, setEditions, setReaderView, setTranslit } from '../store';

// Development only: opens a Quran screen in a chosen state, and the screens that are a design only (P6-17).
// bustandeen://dev/quran?surah=2&ayah=142&view=page&size=30&lang=bn&theme=light
// &tr=english_saheeh,bengali_rwwad chooses the translations (P6-12). &translit=1 and &dua=dua-steadfast (with its āyah): P6-13.
// ?go=home, ?go=khatam and ?go=khatam-read (reading on in the khatam): P6-08. ?go=saved: P6-09. ?go=special: special surahs, bundles and duas. ?go=hifz: P6-10. ?go=listen: P6-15. ?go=downloads (&reciter=abdulbasit, &sample=empty, some, busy, wifi, full or offline; made-up data): P6-17. ?go=last opens the last place read (Home's "Continue" on the website); ?go=numbers shows the account's numbers.
type Params = Record<
  | 'surah'
  | 'ayah'
  | 'reciter'
  | 'sample'
  | 'view'
  | 'size'
  | 'lang'
  | 'theme'
  | 'go'
  | 'tr'
  | 'dua'
  | 'translit'
  | 'x',
  string | undefined
>;

export function QuranPrototype() {
  const router = useRouter();
  const p = useLocalSearchParams() as Partial<Params>;
  const last = useLastRead();
  // Read once per link: the place moves on while reading.
  const spot = useMemo(
    () =>
      p.go === 'last'
        ? getLastRead()
        : p.surah
          ? { surah: Number(p.surah), ...(p.ayah ? { ayah: Number(p.ayah) } : {}), dua: p.dua }
          : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `x` makes a new link of the same address
    [p.go, p.surah, p.ayah, p.dua, p.x]
  );
  useEffect(() => {
    if (p.lang === 'en' || p.lang === 'bn') setLang(p.lang);
    if (p.theme) setThemeMode(p.theme as ThemeMode);
    const view = READER_VIEWS.find((v) => v === p.view);
    if (view) setReaderView(view);
    if (p.size) setArabicSize(Number(p.size));
    if (p.translit) setTranslit(p.translit === '1');
    const editions = EDITIONS.map((e) => e.key).filter((k) => p.tr?.split(',').includes(k));
    if (editions.length) setEditions(editions);
  }, [p.lang, p.theme, p.view, p.size, p.tr, p.translit]);

  if (p.go === 'numbers') return <QuranNumbers />;
  if (p.go === 'hifz') {
    return (
      <HifzScreen
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/dev/quran'))}
      />
    );
  }
  if (p.go === 'listen') {
    return (
      <ListenScreen
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/dev/quran'))}
      />
    );
  }
  if (p.go === 'downloads') return <Downloads reciter={p.reciter} sample={p.sample} />;
  if (p.go === 'special') {
    return (
      <SpecialScreen
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/dev/quran'))}
        onOpen={(at) => router.push({ pathname: '/dev/quran', params: at })}
      />
    );
  }
  if (p.go === 'saved') {
    return (
      <SavedScreen
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/dev/quran'))}
        onBrowse={() => router.push('/dev/quran')}
        onDuas={() => router.push({ pathname: '/dev/quran', params: { go: 'special' } })}
        onOpen={(at) => router.push({ pathname: '/dev/quran', params: { ...at } })}
      />
    );
  }
  if (p.go === 'home' || p.go === 'khatam') {
    const readKhatam = () => router.push({ pathname: '/dev/quran', params: { go: 'khatam-read' } });
    return p.go === 'khatam' ? (
      <KhatamScreen onBack={() => router.back()} onRead={readKhatam} />
    ) : (
      <QuranHomeScreen
        onBrowse={() => router.push('/dev/quran')}
        onSaved={() => router.push({ pathname: '/dev/quran', params: { go: 'saved' } })}
        onSpecial={() => router.push({ pathname: '/dev/quran', params: { go: 'special' } })}
        onHifz={() => router.push({ pathname: '/dev/quran', params: { go: 'hifz' } })}
        onListen={() => router.push({ pathname: '/dev/quran', params: { go: 'listen' } })}
        onOpen={(at) => router.push({ pathname: '/dev/quran', params: at })}
        onKhatam={() => router.push({ pathname: '/dev/quran', params: { go: 'khatam' } })}
        onReadKhatam={readKhatam}
      />
    );
  }
  if (p.go === 'khatam-read') {
    return (
      <KhatamReader
        key={p.x}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/dev/quran'))}
      />
    );
  }
  if (spot) {
    return (
      <ReaderScreen
        key={`${p.go}:${p.surah}:${p.ayah}:${p.x}`}
        spot={spot}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/dev/quran'))}
      />
    );
  }
  return (
    <SurahListScreen
      note={`Quran prototype (dev)${last ? `, last read ${last.surah}:${last.ayah}` : ''}`}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      onOpen={(at) => router.push({ pathname: '/dev/quran', params: at })}
    />
  );
}

function Downloads({ reciter, sample }: { reciter?: string; sample?: string }) {
  const router = useRouter();
  const downloads = useSampleDownloads();
  useEffect(() => {
    if (sample) setSample(sample as SampleKind);
  }, [sample]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/dev/quran'));
  const chosen = RECITERS.find((r) => r.id === reciter);
  return chosen ? (
    <ReciterDownloadsScreen downloads={downloads} reciter={chosen.id} onBack={back} />
  ) : (
    <DownloadsScreen
      downloads={downloads}
      onBack={back}
      onReciter={(id) =>
        router.push({ pathname: '/dev/quran', params: { go: 'downloads', reciter: id } })
      }
    />
  );
}
