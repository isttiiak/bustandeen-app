import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { setLang } from '@/features/settings/langStore';
import { setThemeMode } from '@/theme/ThemeProvider';
import { isThemeName } from '@/theme/tokens';

import { RayhanahPage } from '../components/RayhanahPage';
import { EditSheet } from '../components/EditSheet';
import { EndSheet } from '../components/EndSheet';
import { GhuslSheet } from '../components/GhuslSheet';
import { PastSheet } from '../components/PastSheet';
import { RayhanahSettings } from '../components/RayhanahSettings';
import { StartSheet } from '../components/StartSheet';
import { STATES, type PreviewState } from './fixtures';

/** Rayhanah preview (dev): one state of her page on made-up dates, for the pictures the owner approves. Nothing is read or
 *  saved. `/dev/rayhanah?state=on-days&theme=light&lang=bn` */
export const PREVIEW_NAME = 'Rayhanah preview (dev)';

export function RayhanahPreview() {
  const p = useLocalSearchParams<{ state?: string; theme?: string; lang?: string }>();
  const router = useRouter();
  const key = p.state && p.state in STATES ? (p.state as keyof typeof STATES) : 'off-days';
  const s: PreviewState = STATES[key];
  const [closed, setClosed] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  useEffect(() => {
    if (p.theme && isThemeName(p.theme)) setThemeMode(p.theme);
    if (p.lang === 'en' || p.lang === 'bn') setLang(p.lang);
  }, [p.theme, p.lang]);
  const none = () => undefined;
  const close = () => setClosed(key);
  const sheet = closed === key ? null : (s.sheet ?? null);
  const { record, today } = s;
  if (sheet === 'settings')
    return (
      <RayhanahSettings
        key={key}
        record={record}
        today={today}
        discreet={!!s.discreet}
        flowers
        offline={false}
        busy={false}
        onBack={close}
        onSchool={none}
        onDiscreet={none}
        onFlowers={none}
        onPregnancy={none}
      />
    );
  return (
    <>
      <RayhanahPage
        key={key}
        record={record}
        today={today}
        name={p.lang === 'bn' ? 'আমিনা' : 'Amina'}
        offline={!!s.offline}
        waiting={!!record.active?.waiting}
        busy={false}
        fasts={s.fasts}
        plan={s.plan ?? null}
        ramadanIn={null}
        onSchool={none}
        onBack={() => router.back()}
        onSettings={none}
        onAgain={none}
        onStart={() => setClosed(null)}
        onEnd={none}
        onEditActive={s.offline ? null : none}
        onStillGoing={none}
        onLastDay={none}
        onReopen={none}
        onEdit={none}
        onPast={none}
        onFasting={none}
        fertile={!!s.fertile}
        onFertile={none}
      />
      <StartSheet
        visible={sheet === 'start'}
        onClose={close}
        record={record}
        today={today}
        date={date ?? today}
        onDate={setDate}
        fastOpen={!!s.fastOpen}
        onBegin={close}
      />
      <EndSheet
        visible={sheet === 'end'}
        onClose={close}
        active={record.active}
        school={record.school}
        schoolChosen={record.schoolChosen}
        onSchool={none}
        today={today}
        onEnd={close}
      />
      <PastSheet
        visible={sheet === 'past'}
        onClose={close}
        record={record}
        today={today}
        onAdd={close}
      />
      <EditSheet
        record={record}
        log={sheet === 'edit' ? (record.logs[0] ?? null) : null}
        today={today}
        busy={false}
        onSchool={none}
        onSave={close}
        onDelete={close}
        onClose={close}
      />
      <GhuslSheet visible={sheet === 'ghusl'} onClose={close} />
    </>
  );
}
