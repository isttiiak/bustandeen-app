import { onScreen } from '@/features/quran/logic/readerText';

/** An āyah in pieces to hide one by one. A pause mark stays with its word (`onScreen` ties them), so it never gives one away.
 *  Joined with spaces, the pieces are the text on screen. */
export const recallWords = (ayah: string): string[] => onScreen(ayah).split(' ').filter(Boolean);

/** How many words one press of the hint shows or hides: a tenth, as a step of the website's slider, but at least one. */
export const hintStep = (words: number): number => Math.max(1, Math.round(words / 10));
