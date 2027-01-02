import { usePathname, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Image, Keyboard, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSavedProfile } from '@/features/auth/profile';
import { authStore, useAuth, type AuthStore } from '@/features/auth/store';
import { getSavedPlace, useSavedPlace } from '@/features/place/store';
import { IconButton } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { useReduceMotion } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { saveOnboarded } from '../api/onboarded';
import { AccountPage, ChoicesPage } from '../components/AccountPages';
import { DayPage, LookPage, NotePage, WelcomePage } from '../components/FirstPages';
import { Garden } from '../components/Garden';
import { PlacePage, RemindersPage, TimesPage } from '../components/PlacePages';
import { useGardenDay } from '../hooks';
import { canSkip, nextStep, previousStep, progress, skipTo, type Step } from '../logic/flow';
import { endReplay, finishStory, goTo, leaveAfterNote, noteRead, useStory } from '../store';

/** The app's own sign-in pages, which the story steps aside for. */
const AUTH_PAGES = ['/sign-in', '/sign-up', '/forgot-password', '/delete-account'];

/** How much of its full size the garden keeps, where a page needs the room for its words. */
const SIZE: Record<Step, number> = {
  welcome: 1,
  day: 0.94,
  place: 0.94,
  times: 0.48,
  note: 0.7,
  reminders: 0.56,
  look: 0.84,
  account: 0.8,
  choices: 0.7,
};
const TYPING_SIZE = 0.36;

const splashIcon = require('../../../../assets/images/splash-icon.png') as number;
const LOGO = 120;
/** The logo stands where the phone's own start screen left it, then the garden opens. */
const LOGO_HOLD_MS = 300;
const OPEN_MS = 900;
const LEAVE_MS = 750;
/** Without a connection the server cannot say whether the account is new. */
const WAIT_FOR_SERVER_MS = 8000;

/** The first-start story, over a Home that is already drawn. Nothing at all once it is done. */
export function Onboarding({ store = authStore() }: { store?: AuthStore }) {
  return useStory().open ? <Story store={store} /> : null;
}

function Story({ store }: { store: AuthStore }) {
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const still = useReduceMotion();
  const { step, noteSeen, leaving, again } = useStory();
  const auth = useAuth(store);
  const signedIn = auth.status === 'signed_in';
  const uid = signedIn ? (auth.user?.uid ?? '') : '';
  const fresh = useSavedProfile(uid)?.fresh === true;
  const facts = { hasPlace: useSavedPlace() !== null, signedIn, again };

  const [typing, setTyping] = useState(false);
  const [opened, setOpened] = useState(still);
  const [closing, setClosing] = useState(false);
  const away = AUTH_PAGES.includes(pathname);

  // Small phones and large text need the room for the words: nothing to choose may hide below the edge.
  const share = (height < 700 ? 0.37 : 0.44) / Math.min(1.5, Math.max(1, fontScale));
  const full = Math.min(width - 32, 440, height * share);
  const scale = step === 'place' && typing ? TYPING_SIZE : SIZE[step];
  const top = insets.top + 8;
  const { day, part, pan, move } = useGardenDay(step, still, full);

  // The opening: the logo holds, then sinks into the ground as the garden comes up around it.
  const open = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    open.set(
      withDelay(
        LOGO_HOLD_MS,
        withTiming(1, { duration: OPEN_MS, easing: Easing.inOut(Easing.cubic) })
      )
    );
    const id = setTimeout(() => setOpened(true), LOGO_HOLD_MS + OPEN_MS * 0.6);
    return () => clearTimeout(id);
  }, [still, open]);

  const size = useSharedValue(scale);
  useEffect(() => {
    size.set(
      still ? scale : withTiming(scale, { duration: 420, easing: Easing.out(Easing.cubic) })
    );
  }, [scale, still, size]);

  // The end: through the arch into Home.
  const leave = useSharedValue(0);
  const finish = useCallback(() => {
    Keyboard.dismiss();
    haptic('success');
    setClosing(true);
    leave.set(
      withTiming(
        1,
        { duration: still ? 150 : LEAVE_MS, easing: Easing.inOut(Easing.cubic) },
        (done) => {
          if (done) runOnJS(finishStory)();
        }
      )
    );
  }, [leave, still]);

  const go = useCallback(
    (to: Step | null) => {
      Keyboard.dismiss();
      setTyping(false);
      if (to) goTo(to);
      else finish();
    },
    [finish]
  );
  const next = () => {
    if (step === 'note') noteRead();
    if (step === 'choices') void saveOnboarded(uid);
    // Read now: a place saved a moment ago is not in this render yet.
    const now = { signedIn, hasPlace: getSavedPlace() !== null, again };
    go(step === 'note' && leaving ? null : nextStep(step, now));
  };
  const skip = () => {
    if (!again && skipTo(noteSeen)) leaveAfterNote();
    else finish();
  };
  const back = () => {
    if (typing) {
      Keyboard.dismiss();
      setTyping(false);
      return;
    }
    const before = previousStep(step, facts);
    if (before) go(before);
    else if (again) finish();
  };

  // The phone's back button: a page back, and out of the app from the first one. Who only looks again is in the app already,
  // so there the first page leads back to Home.
  const onBack = useRef(back);
  useEffect(() => {
    onBack.current = back;
  });
  const leavesApp = step === 'welcome' && !again;
  useEffect(() => {
    if (away) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (leavesApp) BackHandler.exitApp();
      else onBack.current();
      return true;
    });
    return () => sub.remove();
  }, [away, leavesApp]);

  // Android may keep the code running after the app is closed. Looking again ends with the page, so the app opens on Home.
  useEffect(() => endReplay, []);

  // Signed in on the first page or on a sign-in page: that question is answered, and the story goes on.
  const { hasPlace } = facts;
  useEffect(() => {
    if (!signedIn || closing) return;
    if (away) router.dismissTo('/');
    if (away && step === 'welcome') goTo(hasPlace ? 'note' : 'place');
  }, [signedIn, away, step, hasPlace, closing, router]);

  // Signed in on the account page: a new account has two more questions, a known one is ready.
  const asked = signedIn && step === 'account' && !closing;
  // The answer to the sign-in says which, and is saved before the account counts as verified.
  const known = auth.verified;
  useEffect(() => {
    if (!asked) return;
    const id = setTimeout(
      () => (known && fresh ? goTo('choices') : finish()),
      known ? 0 : WAIT_FOR_SERVER_MS
    );
    return () => clearTimeout(id);
  }, [asked, known, fresh, finish]);

  const sceneTop = (height - LOGO) / 2 - top;
  const logo = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, 1.7 - 2.2 * open.get())),
    transform: [
      { translateY: -open.get() * (sceneTop - full * 0.72) },
      { scale: 1 - 0.75 * open.get() },
    ],
  }));
  const scene = useAnimatedStyle(() => ({
    opacity: Math.min(1, open.get() * 1.6),
    transform: [{ scale: size.get() * (0.9 + 0.1 * open.get()) * (1 + 1.6 * leave.get()) }],
  }));
  const cover = useAnimatedStyle(() => ({ opacity: 1 - Math.max(0, leave.get() - 0.25) / 0.75 }));
  const words = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, leave.get() * 6) }));

  const pageTop = top + full * scale;
  const { at, of } = progress(step, facts);
  const page = { top: pageTop, onNext: next, stepOf: t('onboarding.step', { at, of }) };
  const toSignIn = () => router.push('/sign-in');
  // Who comes this far is mostly new; the page has its own way to the sign-in.
  const toSignUp = () => router.push('/sign-up');

  return (
    <Animated.View
      // Kept while a sign-in page is in front, so the story is where it was on the way back.
      style={[StyleSheet.absoluteFill, away ? { display: 'none' } : null, cover]}
      className="bg-void"
      pointerEvents={closing ? 'none' : 'auto'}
      accessibilityViewIsModal
      // Android 10 drew the tab bar of the Home behind it over the story's own buttons. As one layer it covers Home.
      renderToHardwareTextureAndroid
      testID="onboarding"
    >
      <Animated.View
        style={[{ flex: 1, paddingBottom: insets.bottom }, words]}
        pointerEvents={closing ? 'none' : 'auto'}
      >
        {opened ? (
          <View key={step} style={{ flex: 1 }}>
            {step === 'welcome' ? (
              <WelcomePage {...page} onSignIn={signedIn || again ? null : toSignIn} />
            ) : step === 'day' ? (
              <DayPage {...page} part={part} onMove={move} />
            ) : step === 'place' ? (
              <PlacePage {...page} typing={typing} onTyping={setTyping} />
            ) : step === 'times' ? (
              <TimesPage {...page} onPlace={() => go('place')} />
            ) : step === 'note' ? (
              <NotePage {...page} />
            ) : step === 'reminders' ? (
              <RemindersPage {...page} />
            ) : step === 'look' ? (
              <LookPage {...page} />
            ) : step === 'account' ? (
              <AccountPage {...page} onEmail={toSignUp} store={store} waiting={signedIn} />
            ) : (
              <ChoicesPage {...page} uid={uid} />
            )}
          </View>
        ) : null}
      </Animated.View>

      <GestureDetector gesture={pan}>
        <Animated.View
          accessible={false}
          pointerEvents={step === 'day' ? 'auto' : 'none'}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            {
              position: 'absolute',
              top,
              left: (width - full) / 2,
              width: full,
              height: full,
              transformOrigin: ['50%', '0%', 0],
            },
            scene,
          ]}
        >
          <Garden step={step} day={day} size={full} still={still} />
        </Animated.View>
      </GestureDetector>

      {still ? null : (
        <Animated.View
          pointerEvents="none"
          style={[
            { position: 'absolute', top: (height - LOGO) / 2, left: (width - LOGO) / 2 },
            logo,
          ]}
        >
          <Image source={splashIcon} style={{ width: LOGO, height: LOGO }} />
        </Animated.View>
      )}

      {opened && !closing ? (
        <View
          pointerEvents="box-none"
          className="absolute inset-x-0 flex-row items-center justify-between px-2"
          style={{ top: insets.top }}
        >
          <View className="h-tap w-tap">
            {typing || previousStep(step, facts) ? (
              <IconButton
                plain
                icon="chevron-start"
                label={t('onboarding.back')}
                onPress={back}
                testID="story-back"
              />
            ) : null}
          </View>
          {canSkip(step, again) ? (
            <PressableScale
              onPress={skip}
              accessibilityRole="button"
              accessibilityLabel={t('onboarding.skip')}
              className="min-h-tap min-w-tap items-center justify-center px-3"
              testID="story-skip"
            >
              <Text tight variant="small" weight="semibold" tone="muted">
                {t('onboarding.skip')}
              </Text>
            </PressableScale>
          ) : null}
        </View>
      ) : null}
    </Animated.View>
  );
}
