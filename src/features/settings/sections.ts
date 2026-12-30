/** The pages behind the rows of More, in their order. */
export const SETTINGS_SECTIONS = [
  'reminders',
  'place',
  'dates',
  'look',
  'home',
  'motion',
  'help',
] as const;

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export const SECTION_TITLE = {
  reminders: 'fasting.remindersTitle',
  place: 'app.settings.place',
  dates: 'app.settings.dates',
  look: 'app.settings.look',
  home: 'app.settings.home',
  motion: 'app.settings.motion',
  help: 'app.settings.help',
} as const satisfies Record<SettingsSection, string>;

export const isSettingsSection = (v: unknown): v is SettingsSection =>
  SETTINGS_SECTIONS.includes(v as SettingsSection);
