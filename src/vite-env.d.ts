/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly PACKAGE_VERSION: string;
  /** Short commit hash, set on deploys from the master branch. Empty otherwise. */
  readonly VITE_BUILD_COMMIT: string;
  /** Build date (YYYY-MM-DD), set together with VITE_BUILD_COMMIT. Empty otherwise. */
  readonly VITE_BUILD_DATE: string;
}
