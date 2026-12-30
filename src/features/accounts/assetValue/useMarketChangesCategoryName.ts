import { useTranslation } from 'react-i18next';
import { useGetCategories } from '../../../services/category/CategoryHooks.tsx';
import { MARKET_CHANGES_SYSTEM_KEY } from '../../../services/category/categoryServices.ts';

/**
 * The Market changes category's name as the user named it, or the default name in the app's
 * language before MyFin has created it.
 */
export function useMarketChangesCategoryName() {
  const { t } = useTranslation();
  const categories = useGetCategories();
  return (
    categories.data?.find(
      (category) => category.system_key === MARKET_CHANGES_SYSTEM_KEY,
    )?.name ?? t('accounts.assetValue.categoryName')
  );
}
