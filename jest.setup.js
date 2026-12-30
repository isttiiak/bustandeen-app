/* global jest */
// Native-module stand-ins for unit tests (no device). Reanimated and Worklets need native code that
// does not exist under Jest, and Reanimated 4's own mock does not load here, so this is a small
// hand-written stand-in for the parts the app uses. Animations resolve immediately.
jest.mock('react-native-worklets', () => ({}));

jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View, Text, ScrollView, FlatList } = require('react-native');

  const useSharedValue = (initial) => {
    const ref = React.useRef(null);
    if (!ref.current) {
      const box = { value: initial };
      box.get = () => box.value;
      box.set = (v) => {
        box.value = typeof v === 'function' ? v(box.value) : v;
      };
      ref.current = box;
    }
    return ref.current;
  };
  const resolve = (v) => v;
  const chain = () => {
    const c = {};
    ['duration', 'delay', 'springify', 'easing'].forEach((k) => (c[k] = () => c));
    return c;
  };
  const createAnimatedComponent = (C) => C;

  const Animated = {
    View,
    Text,
    ScrollView,
    FlatList,
    createAnimatedComponent,
  };
  /** Straight lines between the points, held at both ends (the app only clamps). */
  const interpolate = (x, from, to) => {
    if (x <= from[0]) return to[0];
    for (let i = 1; i < from.length; i++)
      if (x <= from[i])
        return to[i - 1] + ((x - from[i - 1]) / (from[i] - from[i - 1])) * (to[i] - to[i - 1]);
    return to[to.length - 1];
  };
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    useSharedValue,
    useAnimatedStyle: (fn) => fn(),
    // One function on `onScroll` gets every event, as in the library. A test names the event: `{ nativeEvent, on: 'onEndDrag' }`.
    useAnimatedScrollHandler: (h) => (e) => {
      if (typeof h === 'function') return h(e.nativeEvent);
      return h[e.on ?? 'onScroll']?.(e.nativeEvent);
    },
    interpolate,
    Extrapolation: { CLAMP: 'clamp' },
    useAnimatedProps: (fn) => fn(),
    useDerivedValue: (fn) => ({ get: fn }),
    useAnimatedReaction: () => {},
    cancelAnimation: () => {},
    useReducedMotion: () => false,
    ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
    ReducedMotionConfig: () => null,
    withTiming: (to, _config, cb) => {
      if (cb) cb(true);
      return to;
    },
    withSpring: resolve,
    withDelay: (_ms, v) => v,
    withRepeat: (v) => v,
    withSequence: (...v) => v[v.length - 1],
    runOnJS: (fn) => fn,
    Easing: {
      out: (f) => f,
      cubic: (x) => x,
      ease: (x) => x,
      linear: (x) => x,
      inOut: (f) => f,
      back: () => (x) => x,
    },
    FadeIn: chain(),
    FadeOut: chain(),
    FadeInDown: chain(),
    FadeInLeft: chain(),
    FadeInRight: chain(),
    ZoomIn: chain(),
  };
});

jest.mock('react-native-gesture-handler', () => {
  const { View, ScrollView } = require('react-native');
  const gesture = () => {
    const g = {};
    [
      'onUpdate',
      'onEnd',
      'onBegin',
      'onStart',
      'onFinalize',
      'enabled',
      'runOnJS',
      'activeOffsetX',
      'failOffsetY',
    ].forEach((k) => (g[k] = () => g));
    return g;
  };
  return {
    GestureHandlerRootView: View,
    ScrollView,
    GestureDetector: ({ children }) => children,
    Gesture: { Pan: gesture, Tap: gesture },
  };
});

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default
);

// The encrypted key-value store needs native code (MMKV and the OS keystore). Unit tests get an in-memory
// stand-in with the same functions; the real thing is checked on a device (task P2-07, /dev/storage).
jest.mock('./src/lib/kv', () => {
  const data = new Map();
  return {
    kv: {
      getString: (k) => (typeof data.get(k) === 'string' ? data.get(k) : undefined),
      setString: (k, v) => void data.set(k, v),
      getBoolean: (k) => (typeof data.get(k) === 'boolean' ? data.get(k) : undefined),
      setBoolean: (k, v) => void data.set(k, v),
      getNumber: (k) => (typeof data.get(k) === 'number' ? data.get(k) : undefined),
      setNumber: (k, v) => void data.set(k, v),
      remove: (k) => void data.delete(k),
      clearAll: () => data.clear(),
    },
  };
});

// Local reminders need native code. The stand-in keeps what is waiting and lets a test choose what the phone allows
// (`__phone`); the real library is measured on a device (task P7-09).
jest.mock('expo-notifications', () => {
  const phone = {
    waiting: new Map(),
    shown: true,
    canAskAgain: true,
    exact: true,
    asked: 0,
    muted: [],
    channels: new Map(),
  };
  return {
    __phone: phone,
    AndroidImportance: { NONE: 2, HIGH: 6 },
    SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily' },
    setNotificationHandler: () => {},
    setNotificationChannelAsync: async (id, channel) => {
      phone.channels.set(id, channel);
      return null;
    },
    deleteNotificationChannelAsync: async (id) => void phone.channels.delete(id),
    getNotificationChannelAsync: async (id) => ({ importance: phone.muted.includes(id) ? 2 : 6 }),
    getPermissionsAsync: async () => ({ granted: phone.shown, canAskAgain: phone.canAskAgain }),
    requestPermissionsAsync: async () => {
      phone.asked += 1;
      return { granted: phone.shown, canAskAgain: phone.canAskAgain };
    },
    getExactAlarmPermissionsAsync: async () => ({ granted: phone.exact }),
    requestExactAlarmPermissionsAsync: async () => {
      phone.exact = true;
      return { granted: true };
    },
    getAllScheduledNotificationsAsync: async () => [...phone.waiting.values()],
    cancelScheduledNotificationAsync: async (id) => void phone.waiting.delete(id),
    scheduleNotificationAsync: async (r) => {
      phone.waiting.set(r.identifier, r);
      return r.identifier;
    },
  };
});

// @bustandeen/core bound as in the app (src/platform/coreEnv.ts), over the in-memory kv above.
require('./src/platform/coreEnv');
