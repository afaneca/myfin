const version: string = import.meta.env.PACKAGE_VERSION;
const commit: string = import.meta.env.VITE_BUILD_COMMIT;

export const buildInfo = {
  version,
  commit: commit || undefined,
  buildDate: import.meta.env.VITE_BUILD_DATE || undefined,
  /** Version plus commit as SemVer build metadata, e.g. 10.10.0+abc1234. */
  displayVersion: commit ? `${version}+${commit}` : version,
  /** The commit page for deployed builds, otherwise the releases page. */
  url: commit
    ? `https://github.com/afaneca/myfin/commit/${commit}`
    : 'https://github.com/afaneca/myfin/releases',
};
