import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { Button } from '@/ui/Button';
import { Dialog, useToast, type DialogAction } from '@/ui/Overlays';

import { saveBeforeSignOut, type SignOutSyncDeps, type Unsynced } from '../logic/signOutSync';
import { appSignOutSync } from '../signOutSync';
import type { AuthStore } from '../store';

/** "Sign Out" and its question: what is not saved yet, and saving it first (web `Navbar.tsx`, v5.190.12). */
export function SignOutButton({
  store,
  uid,
  sync = appSignOutSync,
}: {
  store: AuthStore;
  uid: string;
  sync?: SignOutSyncDeps;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  /** Null: the phone's storage could not be read, so nothing is claimed about it. */
  const [unsynced, setUnsynced] = useState<Unsynced | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  /** The server refused something for good while the question was open: it no longer waits, but is not saved. */
  const refused = useRef(false);
  const [refusedShown, setRefusedShown] = useState(false);

  // As long as the question is open: an answer may come after the try has given up.
  useEffect(() => {
    if (!open) return;
    refused.current = false;
    return sync.onRefused(uid, () => {
      refused.current = true;
    });
  }, [open, sync, uid]);

  const ask = async () => {
    setUnsynced(await sync.summarise(uid).catch(() => null));
    setSaveFailed(false);
    setOpen(true);
  };

  const signOut = async () => {
    setOpen(false);
    await store.signOut().catch(() => toast.show(t('app.signOut.failed'), 'warning'));
  };

  const saveThenSignOut = async () => {
    setSaving(true);
    setSaveFailed(false);
    const left = await saveBeforeSignOut(sync, uid).catch(() => null);
    setSaving(false);
    // The server ended the sign-in, or another account came in, meanwhile: not this account's to end.
    if (store.get().user?.uid !== uid) return;
    if (left?.total === 0) {
      if (refused.current) toast.show(t('app.signOut.refused'), 'warning');
      await signOut();
      return;
    }
    if (left) setUnsynced(left);
    // In the dialog: a toast would show behind it.
    setRefusedShown(refused.current);
    setSaveFailed(true);
  };

  const waiting = unsynced !== null && unsynced.total > 0;
  const part = (key: string, count: number) =>
    count > 0 ? [t(key, { count, n: digits(count, lang) })] : [];
  const message = !unsynced
    ? undefined
    : waiting
      ? t('app.signOut.waiting', {
          summary: [
            ...part('nav.unsyncedZikr', unsynced.zikrCounts),
            ...part('nav.unsyncedOther', unsynced.changes),
          ].join(', '),
        })
      : t(unsynced.refusedZikr ? 'app.zikrSync.refused' : 'nav.signOutMsg');

  const cancel: DialogAction = {
    label: t('common.cancel'),
    onPress: () => setOpen(false),
    disabled: saving,
    testID: 'sign-out-cancel',
  };
  const actions: DialogAction[] = waiting
    ? [
        {
          label: t(
            saving
              ? 'nav.signOutSyncing'
              : saveFailed
                ? 'nav.signOutSyncAgain'
                : 'nav.signOutSyncFirst'
          ),
          onPress: () => void saveThenSignOut(),
          variant: 'primary',
          loading: saving,
          testID: 'sign-out-save',
        },
        {
          label: t('nav.signOutAnyway'),
          onPress: () => void signOut(),
          variant: 'danger',
          disabled: saving,
          testID: 'sign-out-anyway',
        },
        cancel,
      ]
    : [
        {
          label: t('nav.signOut'),
          onPress: () => void signOut(),
          variant: 'primary',
          testID: 'sign-out-confirm',
        },
        cancel,
      ];

  return (
    <>
      <Button
        fill
        variant="secondary"
        label={t('nav.signOut')}
        onPress={() => void ask()}
        testID="sign-out"
      />
      <Dialog
        visible={open}
        onClose={() => {
          if (!saving) setOpen(false);
        }}
        title={t('nav.signOutConfirm')}
        message={message}
        note={
          saveFailed
            ? [
                ...(refusedShown ? [t('app.signOut.refused')] : []),
                t('nav.signOutSyncFailed'),
              ].join(' ')
            : undefined
        }
        actions={actions}
      />
    </>
  );
}
