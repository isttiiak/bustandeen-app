/** The pages behind the rows of More, in the order they stand there (owner, 2026-12-31). */
export const SETTINGS_SECTIONS = [
  'look',
  'reminders',
  'place',
  'dates',
  'home',
  'motion',
  'help',
] as const;

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export const SECTION_TITLE = {
  reminders: 'fasting.remindersTitle',
  place: 'app.settings.place',
  dates: 'app.settings.dates',
  look: 'settings.appearanceSection',
  home: 'app.settings.home',
  motion: 'app.settings.motion',
  help: 'app.settings.help',
} as const satisfies Record<SettingsSection, string>;

export const isSettingsSection = (v: unknown): v is SettingsSection =>
  SETTINGS_SECTIONS.includes(v as SettingsSection);
