import { requireOptionalNativeModule } from 'expo';

// Android only (D44). Null on iOS, and in a build made before this module was added.
export interface BustanGoogleModule {
  /** The build has Firebase's web client id, without which Google gives no token. */
  isConfigured: () => boolean;
  /** Shows Google's account sheet. Null when the person closed it; rejects with a `google/...` code. */
  getIdToken: () => Promise<string | null>;
  /** Forgets which account was used, for the next sign-in on this phone. */
  clearState: () => Promise<void>;
}

export default requireOptionalNativeModule<BustanGoogleModule>('BustanGoogle');
