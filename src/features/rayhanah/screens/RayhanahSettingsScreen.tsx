import { Redirect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useToast } from '@/ui/Overlays';

import { RayhanahSettings } from '../components/RayhanahSettings';
import { useCalendarFlowersChoice, useDiscreetChoice } from '../hooks/useHerChoices';
import { usePrivatePage } from '../hooks/usePrivatePage';
import { useRayhanah, useSetPregnancy } from '../hooks/useRayhanah';
import { cycleWrites } from '../store';

/** Rayhanah settings. Opened from her page, which has read her days; without them it goes back there. */
export function RayhanahSettingsScreen() {
  usePrivatePage();
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const { record, today, failed } = useRayhanah();
  const [discreet, setDiscreet] = useDiscreetChoice();
  const [flowers, setFlowers] = useCalendarFlowersChoice();
  const pregnancy = useSetPregnancy();
  if (!record) return <Redirect href="/rayhanah" />;
  return (
    <RayhanahSettings
      record={record}
      today={today}
      discreet={discreet}
      flowers={flowers}
      offline={failed}
      busy={pregnancy.isPending}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/rayhanah'))}
      onSchool={(s) => void cycleWrites().setSchool(s)}
      onDiscreet={setDiscreet}
      onFlowers={setFlowers}
      onPregnancy={(due) =>
        pregnancy.mutate(due, {
          onError: () => toast.show(t('rayhanah.pregnant.failed'), 'warning'),
        })
      }
    />
  );
}
