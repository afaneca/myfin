import {
  AnnualInvestmentReport,
  InvestTransactionType,
} from '../../../services/invest/investServices.ts';
import { convertUnixTimestampToDateString } from '../../../utils/dateUtils.ts';

export type InvestReportCsvHeaders = {
  acquisitionCost: string;
  acquisitionFees: string;
  asset: string;
  broker: string;
  buyDate: string;
  gainLoss: string;
  heldUnderOneYear: string;
  holdingDays: string;
  lotSource: string;
  lotSourceBuy: string;
  lotSourceIncome: string;
  matchedUnits: string;
  proceeds: string;
  sellDate: string;
  sellFees: string;
  ticker: string;
};

const escapeCsvValue = (value: string | number | boolean) => {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const formatCsvDate = (timestamp: number) =>
  convertUnixTimestampToDateString(timestamp, 'YYYY-MM-DD');

/**
 * One row per FIFO match (the level tax forms ask for), with plain numbers so
 * spreadsheet apps can sum them.
 */
export const buildInvestReportCsv = (
  report: AnnualInvestmentReport,
  headers: InvestReportCsvHeaders,
) => {
  const rows: (string | number | boolean)[][] = [
    [
      headers.asset,
      headers.ticker,
      headers.broker,
      headers.sellDate,
      headers.buyDate,
      headers.lotSource,
      headers.matchedUnits,
      headers.proceeds,
      headers.acquisitionCost,
      headers.acquisitionFees,
      headers.sellFees,
      headers.gainLoss,
      headers.holdingDays,
      headers.heldUnderOneYear,
    ],
  ];

  for (const asset of report.assets) {
    for (const sell of asset.sells) {
      for (const match of sell.fifo_matches) {
        rows.push([
          asset.name,
          asset.ticker,
          asset.broker,
          formatCsvDate(sell.date_timestamp),
          formatCsvDate(match.buy_transaction.date_timestamp),
          match.buy_transaction.trx_type === InvestTransactionType.Income
            ? headers.lotSourceIncome
            : headers.lotSourceBuy,
          match.matched_units,
          match.proceeds.toFixed(2),
          match.acquisition_cost.toFixed(2),
          match.acquisition_fees.toFixed(2),
          match.sell_fees.toFixed(2),
          match.gain_loss.toFixed(2),
          match.holding_days,
          match.held_under_one_year,
        ]);
      }
    }
  }

  return rows.map((row) => row.map(escapeCsvValue).join(',')).join('\r\n');
};
