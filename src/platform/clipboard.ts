import { Clipboard } from 'react-native';

/** Puts plain text on the phone's clipboard. React Native's own module, which it marks as leaving some day; the replacement
 *  is expo-clipboard, a new package that needs the owner's yes (CLAUDE.md rule 10). */
export function copyText(text: string): void {
  Clipboard.setString(text);
}
