import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { useAuth } from '@/features/auth/store';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/Icon';
import { useToast } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { STORE_URL } from '../logic/config';
import { updateCheck, useUpdateView } from '../store';

/** At the top of Home: maintenance first, else the hint that a newer version is in the store. */
export function UpdateNotice() {
  const { maintenance, newer } = useUpdateView();
  if (maintenance) return <Maintenance message={maintenance.message} />;
  return newer ? <Newer version={newer.version} /> : null;
}

function Words({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  return (
    <>
      <Icon name={icon} size={22} color="gold" />
      <View className="flex-1 gap-1">
        <Text weight="semibold">{title}</Text>
        {body ? (
          <Text variant="small" tone="muted">
            {body}
          </Text>
        ) : null}
      </View>
    </>
  );
}

function Maintenance({ message }: { message: { en: string; bn: string } }) {
  const { t } = useTranslation();
  const lang = useLang();
  const signedIn = useAuth().status === 'signed_in';
  const own = t(signedIn ? 'app.update.maintenanceBody' : 'app.update.maintenanceGuest');
  return (
    <Card className="flex-row items-start gap-3 p-4" testID="home-maintenance">
      <Words icon="info" title={t('app.update.maintenanceTitle')} body={message[lang] || own} />
    </Card>
  );
}

function Newer({ version }: { version: string }) {
  const { t } = useTranslation();
  const lang = useLang();
  const toast = useToast();
  const openStore = () =>
    void Linking.openURL(STORE_URL).catch(() => toast.show(t('app.update.storeFailed'), 'warning'));
  return (
    <Card className="gap-3 p-4" testID="home-new-version">
      <View className="flex-row items-start gap-3">
        <Words
          icon="sparkles"
          title={t('app.update.newerTitle')}
          body={version ? t('app.update.newerBody', { version: digits(version, lang) }) : ''}
        />
        <IconButton
          icon="close"
          label={t('app.update.close')}
          onPress={() => updateCheck().closeHint()}
          testID="new-version-close"
        />
      </View>
      <Button
        variant="secondary"
        label={t('app.update.newerButton')}
        accessibilityRole="link"
        onPress={openStore}
        testID="new-version-open"
      />
    </Card>
  );
}
