// The order of the first-start story (tasks/P9-onboarding.md). Pure, so it is tested without a device.

export const STEPS = [
  'welcome',
  'day',
  'place',
  'times',
  'note',
  'reminders',
  'look',
  'account',
  'choices',
] as const;
export type Step = (typeof STEPS)[number];
export const isStep = (v: unknown): v is Step => STEPS.includes(v as Step);

export interface FlowFacts {
  hasPlace: boolean;
  signedIn: boolean;
}

/** Whether a step has anything to ask now. `choices` is only for an account that has just been made, so it is entered by
 *  name (`goTo`) and never by walking on. */
function applies(step: Step, { hasPlace, signedIn }: FlowFacts): boolean {
  if (step === 'times' || step === 'reminders') return hasPlace;
  if (step === 'account') return !signedIn;
  return step !== 'choices';
}

/** The step after this one; null: the story is over. */
export function nextStep(step: Step, facts: FlowFacts): Step | null {
  return STEPS.slice(STEPS.indexOf(step) + 1).find((s) => applies(s, facts)) ?? null;
}

/** The step before; null on the first one, and after an account was made, which cannot be taken back here. */
export function previousStep(step: Step, facts: FlowFacts): Step | null {
  if (step === 'choices') return null;
  return (
    STEPS.slice(0, STEPS.indexOf(step))
      .reverse()
      .find((s) => applies(s, facts)) ?? null
  );
}

/** Skip leaves the story, but the honest note (D61) is shown once first. */
export const skipTo = (noteSeen: boolean): Step | null => (noteSeen ? null : 'note');

/** The first page starts the story, and the note and the account page have their own way on. */
export const canSkip = (step: Step): boolean =>
  ['day', 'place', 'times', 'reminders', 'look'].includes(step);

/** The steps this person will see, for "Step 3 of 8". */
export function progress(step: Step, facts: FlowFacts): { at: number; of: number } {
  const shown = STEPS.filter((s) => s === step || applies(s, facts));
  return { at: shown.indexOf(step) + 1, of: shown.length };
}
