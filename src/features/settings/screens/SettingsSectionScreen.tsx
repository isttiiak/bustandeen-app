import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { PageHead } from '@/ui/PageHead';
import { Screen } from '@/ui/Screen';

import { SECTION_PAGE } from '../components/SectionPages';
import { isSettingsSection, SECTION_TITLE } from '../sections';

/** One group of settings on its own page: `/settings/reminders`, `/settings/look` and so on. */
export function SettingsSectionScreen() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  if (!isSettingsSection(section)) return <Redirect href="/more" />;
  const Page = SECTION_PAGE[section];
  return (
    <Screen scroll testID={`settings-page-${section}`}>
      <PageHead
        title={t(SECTION_TITLE[section])}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/more'))}
      />
      <Page />
    </Screen>
  );
}
