import { openBrowserAsync } from 'expo-web-browser';
import { Linking } from 'react-native';

/**
 * Opens a page of our website over the app. Not `Linking` first: a phone with the website installed as an app hands the
 * link to that app, which can start on its own Home instead of the page. A phone without such a browser gets the link.
 */
export async function openPage(url: string): Promise<void> {
  try {
    await openBrowserAsync(url);
  } catch {
    await Linking.openURL(url).catch(() => undefined);
  }
}
