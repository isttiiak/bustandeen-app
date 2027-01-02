import { requireOptionalNativeModule } from 'expo';

// Android only. Null on iOS, and in a build made before this module was added.
export interface BustanShareModule {
  /** Android 10 and later: pictures can be saved without a permission. */
  canSave: boolean;
  /** Draws the view with this tag, as large as it is, into a PNG. Answers with the name of the file. */
  capture: (viewTag: number, name: string) => Promise<string>;
  /** Opens the share sheet with a captured picture. */
  share: (file: string, title: string) => Promise<void>;
  /** Puts a captured picture into Pictures/Bustandeen. */
  save: (file: string) => Promise<void>;
}

export default requireOptionalNativeModule<BustanShareModule>('BustanShare');
