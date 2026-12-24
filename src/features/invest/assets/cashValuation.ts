import type { TFunction } from 'i18next';
import type {
  AssetValuationMode,
  CashValuationNote,
  ValuationSource,
} from '../../../services/invest/investServices.ts';

/** MyFin works out the value of these assets itself, so it never asks the user for one. */
export const isAutoValued = (mode: AssetValuationMode | null | undefined) =>
  mode === 'cash' || mode === 'price';

/** What moved the balance in a month, such as "+€7.63 interest" and "+€1,000.00 in". */
export const getCashValuationNoteParts = (
  t: TFunction,
  formatCurrency: (value: number) => string,
  note: CashValuationNote | undefined,
): string[] => {
  if (!note) return [];
  return [
    note.interest > 0 &&
      t('investments.cashValuation.noteInterest', {
        amount: formatCurrency(note.interest),
      }),
    note.money_in > 0 &&
      t('investments.cashValuation.noteIn', {
        amount: formatCurrency(note.money_in),
      }),
    note.money_out > 0 &&
      t('investments.cashValuation.noteOut', {
        amount: formatCurrency(note.money_out),
      }),
    note.fees > 0 &&
      t('investments.cashValuation.noteFees', {
        amount: formatCurrency(note.fees),
      }),
  ].filter((part): part is string => Boolean(part));
};

export const isTypedSource = (source: ValuationSource | null | undefined) =>
  source === 'observed' || source === 'legacy';

export const getValuationSourceLabel = (
  t: TFunction,
  source: ValuationSource | null | undefined,
  mode?: AssetValuationMode,
) => {
  if (!source) return t('investments.cashValuation.sourceNone');
  if (isTypedSource(source)) return t('investments.cashValuation.sourceManual');
  if (source === 'auto')
    return mode === 'price'
      ? t('investments.marketValuation.sourceMarket')
      : t('investments.cashValuation.sourceTransactions');
  return t('investments.cashValuation.sourceCarried');
};
