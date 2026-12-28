import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScrollViewInstance, ViewInstance } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { useToast } from '@/ui/Overlays';

import { placeLabel, placeOf } from '../logic/placeLabel';
import type { StoredPlace } from '../logic/places';

/** What every screen with a PlacePicker does: say which place was saved, and bring the search field with the offered
 *  cities to the top, above the keyboard. The screen is a `<Screen scroll form scrollRef={scrollRef}>`; a sheet gives its scroll view the ref and the
 *  keyboard's height as bottom padding. */
export function usePickerScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const toast = useToast();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const onSuggested = useCallback((field: ViewInstance) => {
    const content = scrollRef.current?.getInnerViewRef();
    if (!content) return;
    field.measureLayout(content, (_x, y) =>
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true })
    );
  }, []);

  const saySaved = useCallback(
    (place: StoredPlace) => {
      toast.show(
        t('place.saved', { name: placeOf(placeLabel(place.name, lang), lang) }),
        'success'
      );
      // The picker leaves the page: back to what the place was chosen for.
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    },
    [toast, t, lang]
  );
  return { scrollRef, onSuggested, saySaved };
}
