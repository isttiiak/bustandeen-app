import { requireOptionalNativeModule } from 'expo';

// Android only. Null on iOS, and in a build made before this module was added.
export interface BustanPrivateScreenModule {
  /** While on: no screenshot, no screen recording, and an empty picture in recent apps. */
  setPrivate: (on: boolean) => Promise<void>;
}

export default requireOptionalNativeModule<BustanPrivateScreenModule>('BustanPrivateScreen');
