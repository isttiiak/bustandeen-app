import { useNow } from '@/features/home/hooks';

import { civilToday, islamicToday, type Today } from '../data/source';
import type { ReviewLink } from './useReviewLink';

/** The calendar date and the Islamic day now, or the pretend ones of a dev link. */
export function useToday({ now: pretend, islamicNow }: ReviewLink): Today {
  const now = useNow(60_000);
  return {
    civil: pretend ?? civilToday(now),
    islamic: islamicNow ?? pretend ?? islamicToday(now),
  };
}
