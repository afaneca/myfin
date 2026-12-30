import { axios } from '../../data/axios.ts';

export enum AssetType {
  FixedIncome = 'fixed',
  Crypto = 'crypto',
  Etf = 'etf',
  Ppr = 'ppr',
  IndexFunds = 'index',
  InvestmentFunds = 'if',
  P2pLoans = 'p2p',
  Stocks = 'stock',
}

export type YearlyRoi = {
  beginning_value: number;
  contributions: number;
  ending_value: number;
  fees_taxes: number;
  roi_amount: number;
  roi_value: number;
  roi_percentage: number;
  return_metrics: PeriodReturnMetrics;
  total_inflow: number;
  total_net_flows: number;
  total_outflow: number;
  value_total_amount: number;
  withdrawals: number;
};

export type ReturnMetricStatus =
  | 'ok'
  | 'insufficient_data'
  | 'no_solution'
  | 'invalid_data';

export type ReturnDataIssue = {
  asset_id?: number;
  asset_name?: string;
  code:
    | 'before_first_activity'
    | 'cash_flow_timing_sensitivity'
    | 'income_after_large_withdrawal'
    | 'missing_valuation'
    | 'possible_rollover_corruption'
    | 'missing_opening_valuation';
  month?: number;
  year: number;
};

export type PeriodReturnMetrics = {
  duration_days?: number;
  absolute_return_value: number;
  cash_flows: {
    contributions: number;
    withdrawals: number;
    net: number;
    external_income: number;
    fees_and_costs: number;
  };
  simple_roi: {
    percentage: number | null;
    denominator: number | null;
    status: ReturnMetricStatus;
  };
  portfolio_return: {
    cumulative_percentage: number | null;
    annualized_percentage: number | null;
    method: 'linked_monthly_modified_dietz';
    status: ReturnMetricStatus;
    data_issues?: ReturnDataIssue[];
  };
  personal_return: {
    annualized_percentage: number | null;
    method: 'xirr';
    status: ReturnMetricStatus;
  };
};

export type YearlyAssetReturn = {
  beginning_value: number;
  ending_value: number;
  return_metrics: PeriodReturnMetrics;
};

export type AssetReturnMetrics = {
  by_year?: { [year: string]: YearlyAssetReturn };
  current_year: PeriodReturnMetrics;
  global: PeriodReturnMetrics;
};

export type AssetClassReturnStats = {
  type: AssetType;
  asset_count: number;
  invested_value: number;
  cost_basis?: number | null;
  fees_taxes: number;
  current_value: number;
  allocation_percentage: number;
  return_metrics: Pick<AssetReturnMetrics, 'current_year' | 'global'>;
};

export type ValuationSource =
  | 'observed'
  | 'carried'
  | 'generated'
  | 'legacy'
  | 'auto';

export type AssetValuationMode = 'manual' | 'cash' | 'price';

/** Asset types that can follow a market price. */
export const PRICE_ELIGIBLE_ASSET_TYPES: ReadonlyArray<AssetType> = [
  AssetType.Etf,
  AssetType.Stocks,
  AssetType.Crypto,
  AssetType.IndexFunds,
  AssetType.InvestmentFunds,
];

export type MonthlySnapshot = {
  asset_broker: string;
  asset_id: bigint;
  asset_name: string;
  asset_ticker: string;
  current_value: number;
  invested_amount: number;
  month: number;
  units: number;
  year: number;
  valuation_source: ValuationSource;
  /** The market close behind the month's value, for market-priced assets. */
  price_used?: number | null;
  validation_status: 'valid' | 'invalid' | 'needs_valuation' | 'suspicious';
  validation_reasons: Array<
    | 'before_first_activity'
    | 'missing_valuation'
    | 'possible_rollover_corruption'
  >;
};

export type InvestAsset = {
  absolute_roi_value: number;
  asset_id: bigint;
  broker: string;
  current_value: number;
  currently_invested_value: number;
  avg_cost_per_unit?: number | null;
  realized_gain?: number | null;
  unrealized_gain?: number | null;
  net_cash_invested?: number;
  last_valuation_month?: string | null;
  valuation_mode?: AssetValuationMode;
  price_symbol?: string | null;
  price_currency?: string | null;
  /** 'ok', 'split' (a split since the asset was linked) or 'not_found'. */
  price_status?: string | null;
  /** When the price was last updated (unix seconds). */
  price_synced_at?: number | null;
  /** The price hasn't been updated for a few days. */
  price_stale?: boolean;
  price_split?: MarketSplit | null;
  valuation_warning?:
    | 'sold_out_with_value'
    | 'units_changed_since_valuation'
    | null;
  mixed_transaction_count?: number;
  fees_taxes: number;
  fees_taxes_amount: number;
  fees_taxes_units: number;
  invested_value: number;
  cost_basis?: number | null;
  name: string;
  price_per_unit: string;
  relative_roi_percentage: number | string;
  return_metrics?: AssetReturnMetrics;
  ticker: string;
  type: AssetType;
  units: number;
  withdrawn_amount: number;
  /** The investment account that follows this asset's value, if any */
  account_id?: bigint | null;
};

export type AssetDistributionItem = {
  type: AssetType;
  value: number;
  percentage: number;
};

export type GetInvestStatsResponse = {
  combined_roi_by_year: { [year: string]: YearlyRoi };
  current_value_distribution: AssetDistributionItem[];
  current_year_roi_percentage: number;
  current_year_roi_value: number;
  current_year_annualized_roi_percentage: number;
  global_roi_percentage: number;
  global_roi_value: number;
  monthly_snapshots: MonthlySnapshot[];
  net_investment_by_month?: Record<string, number>;
  return_metrics: {
    by_year: { [year: string]: PeriodReturnMetrics };
    current_year: PeriodReturnMetrics;
    global: PeriodReturnMetrics;
  };
  returns_by_asset_class: AssetClassReturnStats[];
  top_performing_assets: InvestAsset[];
  total_current_value: number;
  total_currently_invested_value: number;
};

const getInvestStats = () => {
  return axios.get<GetInvestStatsResponse>(`/invest/assets/stats`);
};

const getAssets = () => {
  return axios.get<InvestAsset[]>(`/invest/assets`);
};

const removeAsset = (assetId: bigint) => {
  return axios.delete<string>(`invest/assets/${assetId}`);
};

const updateAssetValue = (
  assetId: bigint,
  newValue: number,
  month?: number,
  year?: number,
) => {
  return axios.put<string>(`invest/assets/${assetId}/value`, {
    new_value: newValue,
    month: month,
    year: year,
  });
};

const removeAssetValueSnapshot = (
  assetId: bigint,
  month: number,
  year: number,
) => {
  return axios.delete<string>(
    `invest/assets/${assetId}/value/${year}/${month}`,
  );
};

export type AddAssetRequest = {
  name: string;
  type: AssetType;
  ticker: string;
  broker: string;
  valuation_mode?: AssetValuationMode;
  price_symbol?: string;
};

const addAsset = (request: AddAssetRequest) => {
  return axios.post<string>(`invest/assets`, request);
};

export type EditAssetRequest = AddAssetRequest & {
  asset_id: bigint;
};

const editAsset = (request: EditAssetRequest) => {
  return axios.put<string>(`invest/assets/${request.asset_id}`, {
    name: request.name,
    type: request.type,
    ticker: request.ticker,
    broker: request.broker,
    valuation_mode: request.valuation_mode,
    price_symbol: request.price_symbol,
  });
};

export type MarketSplit = {
  date: string;
  numerator: number;
  denominator: number;
};

export type MarketSymbol = {
  symbol: string;
  name: string | null;
  exchange: string | null;
  type: string | null;
};

export type MarketQuote = MarketSymbol & {
  currency: string;
  price: number;
  /** YYYY-MM-DD */
  date: string;
  main_currency: string;
  currency_matches: boolean;
};

export type MarketValuationMonth = {
  month: number;
  year: number;
  current_value: number | null;
  current_source: ValuationSource | null;
  units: number;
  price: number | null;
  computed_value: number | null;
  result: 'add' | 'replace' | 'keep' | 'missing';
};

export type MarketValuationPreview = {
  asset_id: bigint;
  symbol: string;
  currency: string;
  first_month: number | null;
  first_year: number | null;
  months: MarketValuationMonth[];
  add_count: number;
  replace_count: number;
  keep_count: number;
  missing_count: number;
  typed_count: number;
  current_value: number | null;
  splits: MarketSplit[];
};

const getMarketStatus = () =>
  axios.get<{ enabled: boolean; provider: string }>(
    'invest/assets/market/status',
  );

const searchMarketSymbols = (query: string) =>
  axios.get<MarketSymbol[]>('invest/assets/market/search', {
    params: { q: query },
  });

const getMarketQuote = (symbol: string) =>
  axios.get<MarketQuote>('invest/assets/market/quote', {
    params: { symbol },
  });

const getMarketValuationPreview = (assetId: bigint, replaceTyped = false) =>
  axios.post<MarketValuationPreview>(
    `invest/assets/${assetId}/market-valuation/preview`,
    { replace_typed: replaceTyped },
  );

const applyMarketValuation = (assetId: bigint, replaceTyped = false) =>
  axios.post<MarketValuationPreview & { months_written: number }>(
    `invest/assets/${assetId}/market-valuation/apply`,
    { replace_typed: replaceTyped },
  );

const dismissMarketSplit = (assetId: bigint) =>
  axios.post<string>(`invest/assets/${assetId}/market-split/dismiss`);

export type CashValuationNote = {
  interest: number;
  money_in: number;
  money_out: number;
  fees: number;
};

export type CashValuationMonth = {
  month: number;
  year: number;
  current_value: number | null;
  current_source: ValuationSource | null;
  computed_value: number;
  result: 'add' | 'replace' | 'keep';
  note: CashValuationNote;
};

export type CashValuationPreview = {
  asset_id: bigint;
  first_month: number | null;
  first_year: number | null;
  months: CashValuationMonth[];
  add_count: number;
  replace_count: number;
  keep_count: number;
  typed_count: number;
  current_value: number | null;
};

const getCashValuationPreview = (assetId: bigint, replaceTyped = false) => {
  return axios.post<CashValuationPreview>(
    `invest/assets/${assetId}/cash-valuation/preview`,
    { replace_typed: replaceTyped },
  );
};

const restoreCalculatedAssetValue = (
  assetId: bigint,
  month: number,
  year: number,
) => {
  return axios.post<string>(
    `invest/assets/${assetId}/value/${year}/${month}/use-calculated`,
  );
};

const applyCashValuation = (assetId: bigint, replaceTyped = false) => {
  return axios.post<CashValuationPreview & { months_written: number }>(
    `invest/assets/${assetId}/cash-valuation/apply`,
    { replace_typed: replaceTyped },
  );
};

export enum InvestTransactionType {
  Buy = 'B',
  Sell = 'S',
  Income = 'I',
  Cost = 'C',
}

export type InvestTransaction = {
  transaction_id: bigint;
  asset_id: bigint;
  asset_type: AssetType;
  broker: string;
  date_timestamp: number;
  fees_taxes_amount: number;
  fees_taxes_units: number;
  name: string;
  note: string;
  ticker: string;
  total_price: number;
  trx_type: InvestTransactionType;
  units: number;
};

export type InvestTransactionsPageResponse = {
  filtered_count: number;
  total_count: number;
  results: Array<InvestTransaction>;
};

const getTransactions = (page: number, page_size?: number, query?: string) => {
  return axios.get<InvestTransactionsPageResponse>(
    `/invest/trx/filteredByPage/${page}`,
    {
      params: {
        page_size,
        query,
      },
    },
  );
};

export type AddInvestTransactionRequest = {
  date_timestamp: number;
  note?: string;
  total_price: number;
  units: number;
  fees_amount: number;
  fees_units: number;
  asset_id: bigint;
  type: InvestTransactionType;
};

const addTransaction = (request: AddInvestTransactionRequest) => {
  return axios.post<string>(`/invest/trx`, request);
};

export type EditInvestTransactionRequest = {
  date_timestamp: number;
  note?: string;
  total_price: number;
  units: number;
  fees_amount: number;
  fees_units: number;
  asset_id: bigint;
  type: InvestTransactionType;
};

const editTransaction = (
  trxId: bigint,
  request: EditInvestTransactionRequest,
) => {
  return axios.put<string>(`/invest/trx/${trxId}`, request);
};

const removeTransaction = (trxId: bigint) => {
  return axios.delete<string>(`/invest/trx/${trxId}`);
};

export type AssetSummary = {
  asset_id: bigint;
  name: string;
  ticker: string;
  type: AssetType;
};

const getAssetsSummary = () => {
  return axios.get<AssetSummary[]>(`/invest/assets/summary`);
};

export type AnnualReportWarning = {
  amount?: number;
  asset_id?: number;
  code: string;
  message: string;
  transaction_id?: number;
  units?: number;
};

export type AnnualReportBaseTransaction = {
  date_timestamp: number;
  fees_amount: number;
  fees_units: number;
  note: string;
  total_price: number;
  transaction_id: number;
  trx_type: InvestTransactionType;
  units: number;
};

export type AnnualReportFifoMatch = {
  acquisition_cost: number;
  acquisition_fees: number;
  allocated_fees: number;
  buy_transaction: AnnualReportBaseTransaction;
  gain_loss: number;
  held_under_one_year: boolean;
  holding_days: number;
  matched_units: number;
  proceeds: number;
  sell_fees: number;
};

export type AnnualReportSummaryTotals = {
  fees: number;
  internal_fee_units: number;
  other_costs: number;
  realized_gain_loss: number;
  realized_gain_loss_over_one_year: number;
  realized_gain_loss_under_one_year: number;
  total_invested: number;
  total_withdrawn: number;
  transaction_fees: number;
};

export type AnnualReportSell = AnnualReportBaseTransaction & {
  fifo_matches: AnnualReportFifoMatch[];
  internal_fee_units: number;
  unmatched_units: number;
};

export type AnnualReportAsset = {
  asset_id: number;
  broker: string;
  buys: AnnualReportBaseTransaction[];
  name: string;
  sells: AnnualReportSell[];
  summary: AnnualReportSummaryTotals;
  ticker: string;
  type: AssetType;
  warnings: AnnualReportWarning[];
};

export type AnnualInvestmentReport = {
  assets: AnnualReportAsset[];
  generated_at: string;
  summary: AnnualReportSummaryTotals & {
    annual_roi_percentage: number;
    annual_roi_value: number;
    beginning_value: number;
    ending_value: number;
    return_metrics: PeriodReturnMetrics;
  };
  warnings: AnnualReportWarning[];
  year: number;
};

/** assetIds: only these assets; undefined for every asset. */
const getAnnualInvestmentReport = (year: number, assetIds?: string[]) => {
  return axios.get<AnnualInvestmentReport>(`/invest/reports/annual/${year}`, {
    params: assetIds ? { assets: assetIds } : undefined,
    // Repeat the key (assets=1&assets=2), which the API expects.
    paramsSerializer: { indexes: null },
  });
};

export type AssetValuationIssue = {
  asset_id: bigint;
  asset_name: string;
  code:
    | 'before_first_activity'
    | 'missing_valuation'
    | 'possible_rollover_corruption'
    | 'sold_out_with_value'
    | 'units_changed_since_valuation';
  /** First and last month of the problem, when it is tied to monthly valuations. */
  month?: number;
  year?: number;
  to_month?: number;
  to_year?: number;
};

export type RecalculateHoldingsResponse = {
  assets_recalculated: number;
  snapshots_updated: number;
  issues: AssetValuationIssue[];
};

const recalculateHoldings = () => {
  return axios.post<RecalculateHoldingsResponse>(`/invest/assets/recalculate`);
};

export default {
  getInvestStats,
  recalculateHoldings,
  getAssets,
  removeAsset,
  updateAssetValue,
  removeAssetValueSnapshot,
  addAsset,
  editAsset,
  getCashValuationPreview,
  applyCashValuation,
  restoreCalculatedAssetValue,
  getMarketStatus,
  searchMarketSymbols,
  getMarketQuote,
  getMarketValuationPreview,
  applyMarketValuation,
  dismissMarketSplit,
  getTransactions,
  addTransaction,
  editTransaction,
  removeTransaction,
  getAssetsSummary,
  getAnnualInvestmentReport,
};
