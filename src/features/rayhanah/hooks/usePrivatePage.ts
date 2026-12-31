import { useFocusEffect } from 'expo-router';

import { holdPrivateScreen } from '@/platform/privateScreen';

/** For her own pages: no screenshot and no recent-apps picture while the page is in front (Android). */
export const usePrivatePage = () => useFocusEffect(holdPrivateScreen);
