import { findNodeHandle, Share, type ViewInstance } from 'react-native';

import nativeShare from '../../modules/bustan-share';

// Pictures of a view, for the share sheet or the phone's own pictures. Android only for now: on iOS, and in a build made before
// the module was added, `canShareImage` is false and only text can be shared.

export const canShareImage = nativeShare !== null;
export const canSaveImage = nativeShare?.canSave ?? false;

/** Draws the view into a PNG, as large as it is on the screen's own pixels. Answers with the file's name. */
async function capture(view: ViewInstance | null, name: string): Promise<string> {
  const tag = findNodeHandle(view);
  if (!nativeShare || tag == null) throw new Error('No view to draw');
  return nativeShare.capture(tag, name);
}

export async function shareImage(
  view: ViewInstance | null,
  name: string,
  title: string
): Promise<void> {
  await nativeShare?.share(await capture(view, name), title);
}

export async function saveImage(view: ViewInstance | null, name: string): Promise<void> {
  await nativeShare?.save(await capture(view, name));
}

export async function shareText(text: string): Promise<void> {
  await Share.share({ message: text });
}
