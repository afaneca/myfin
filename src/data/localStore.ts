import { Account, UserSession } from '../services/auth/authServices.ts';
import {
  DEFAULT_MY_FIN_THEME,
  MY_FIN_THEME_NAMES,
  type MyFinThemeName,
} from '../theme';

const storagePrefix = 'myfin';

const sessionDataTag = 'sessionData';
const userAccountsTag = 'accounts';
const uiModeTag = 'uiMode';
const lastTrxTag = 'lastTrxTag';
const favoriteCategoriesTag = 'favoriteCategories';
const yearCardCollapsedTag = 'yearCardCollapsed';
const budgetMatrixSelectionTag = 'budgetMatrixSelection';
const investReportAssetsTag = 'investReportAssets';

export type CachedTransaction = {
  account_from_id?: bigint;
  account_to_id?: bigint;
  amount: number;
  category_id?: bigint;
  date_timestamp?: number;
  entity_id?: bigint;
  is_essential: 0 | 1;
};

const isMyFinThemeName = (value: string | null): value is MyFinThemeName =>
  value !== null && (MY_FIN_THEME_NAMES as readonly string[]).includes(value);

const localStore = {
  getSessionData: (): UserSession => {
    return (
      JSON.parse(
        window.localStorage.getItem(
          `${storagePrefix}.${sessionDataTag}`,
        ) as string,
      ) ?? []
    );
  },
  setSessionData: (sessionData: UserSession) => {
    window.localStorage.setItem(
      `${storagePrefix}.${sessionDataTag}`,
      JSON.stringify(sessionData),
    );
  },
  setUserAccounts: (accounts: Account[]) => {
    window.localStorage.setItem(
      `${storagePrefix}.${userAccountsTag}`,
      JSON.stringify(accounts),
    );
  },
  clearSessionData: () => {
    window.localStorage.removeItem(`${storagePrefix}.${sessionDataTag}`);
    window.localStorage.removeItem(`${storagePrefix}.${userAccountsTag}`);
  },
  getUserAccounts: (): Array<Account> => {
    return (
      JSON.parse(
        window.localStorage.getItem(
          `${storagePrefix}.${userAccountsTag}`,
        ) as string,
      ) ?? []
    );
  },
  getUiMode: (): MyFinThemeName => {
    const storedTheme = window.localStorage.getItem(
      `${storagePrefix}.${uiModeTag}`,
    );
    return isMyFinThemeName(storedTheme) ? storedTheme : DEFAULT_MY_FIN_THEME;
  },
  setUiMode: (themeName: MyFinThemeName) => {
    window.localStorage.setItem(`${storagePrefix}.${uiModeTag}`, themeName);
  },
  toggleUiMode: () => {
    const currentTheme = localStore.getUiMode();
    const currentIndex = MY_FIN_THEME_NAMES.indexOf(currentTheme);
    const nextTheme =
      MY_FIN_THEME_NAMES[(currentIndex + 1) % MY_FIN_THEME_NAMES.length];
    localStore.setUiMode(nextTheme);
  },
  getLastCachedTrx: (): CachedTransaction | null => {
    return JSON.parse(
      window.localStorage.getItem(`${storagePrefix}.${lastTrxTag}`) as string,
    );
  },
  setLastCachedTrx: (trx: CachedTransaction) => {
    window.localStorage.setItem(
      `${storagePrefix}.${lastTrxTag}`,
      JSON.stringify(trx),
    );
  },
  getFavoriteCategoryIds: (userId: bigint | string): string[] => {
    try {
      const stored = JSON.parse(
        window.localStorage.getItem(
          `${storagePrefix}.${favoriteCategoriesTag}.${userId}`,
        ) ?? '[]',
      );
      return Array.isArray(stored) ? stored.map(String) : [];
    } catch {
      return [];
    }
  },
  setFavoriteCategoryIds: (userId: bigint | string, categoryIds: string[]) => {
    try {
      window.localStorage.setItem(
        `${storagePrefix}.${favoriteCategoriesTag}.${userId}`,
        JSON.stringify(categoryIds),
      );
    } catch {
      // Favorites are a convenience; ignore storage being unavailable.
    }
  },
  /** Whether the year card on the budgets list was left collapsed. */
  getYearCardCollapsed: (): boolean => {
    try {
      return (
        window.localStorage.getItem(
          `${storagePrefix}.${yearCardCollapsedTag}`,
        ) === 'true'
      );
    } catch {
      return false;
    }
  },
  setYearCardCollapsed: (collapsed: boolean) => {
    try {
      window.localStorage.setItem(
        `${storagePrefix}.${yearCardCollapsedTag}`,
        String(collapsed),
      );
    } catch {
      // Only a display preference; ignore storage being unavailable.
    }
  },
  /** Budgets last picked in the budget matrix, as id strings. */
  getBudgetMatrixSelection: (userId: bigint | string): string[] => {
    try {
      const stored = JSON.parse(
        window.localStorage.getItem(
          `${storagePrefix}.${budgetMatrixSelectionTag}.${userId}`,
        ) ?? '[]',
      );
      return Array.isArray(stored) ? stored.map(String) : [];
    } catch {
      return [];
    }
  },
  setBudgetMatrixSelection: (
    userId: bigint | string,
    budgetIds: string[] | null,
  ) => {
    const key = `${storagePrefix}.${budgetMatrixSelectionTag}.${userId}`;
    try {
      if (budgetIds && budgetIds.length > 0) {
        window.localStorage.setItem(key, JSON.stringify(budgetIds));
      } else {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Only a display preference; ignore storage being unavailable.
    }
  },
  /** Asset ids last picked for the annual investment report, or null for all of them. */
  getInvestReportAssets: (userId: bigint | string): string[] | null => {
    try {
      const stored = JSON.parse(
        window.localStorage.getItem(
          `${storagePrefix}.${investReportAssetsTag}.${userId}`,
        ) ?? 'null',
      );
      return Array.isArray(stored) ? stored.map(String) : null;
    } catch {
      return null;
    }
  },
  setInvestReportAssets: (
    userId: bigint | string,
    assetIds: string[] | null,
  ) => {
    const key = `${storagePrefix}.${investReportAssetsTag}.${userId}`;
    try {
      if (assetIds) {
        window.localStorage.setItem(key, JSON.stringify(assetIds));
      } else {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Only a display preference; ignore storage being unavailable.
    }
  },
};

export default localStore;
