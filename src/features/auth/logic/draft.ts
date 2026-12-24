// The email being typed, carried between the sign-in, sign-up and reset screens. In memory only: not in the
// route (routes are recorded in crash reports as patterns, and may be logged) and never saved.
let email = '';

export const emailDraft = {
  get: () => email,
  set: (next: string) => {
    email = next.trim();
  },
};
