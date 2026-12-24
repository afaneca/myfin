import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { queryClient } from '../../data/react-query.ts';
import investServices from './investServices.ts';
import InvestServices, {
  AddAssetRequest,
  AddInvestTransactionRequest,
  EditAssetRequest,
  EditInvestTransactionRequest,
} from './investServices.ts';

const QUERY_KEY_GET_INVEST_STATS = 'QUERY_KEY_GET_INVEST_STATS';
const QUERY_KEY_GET_ASSETS = 'QUERY_KEY_GET_ASSETS';
const QUERY_KEY_GET_INVEST_TRX = 'QUERY_KEY_GET_INVEST_TRX';
const QUERY_KEY_GET_ASSETS_SUMMARY = 'QUERY_KEY_GET_ASSETS_SUMMARY';
const QUERY_KEY_GET_CASH_VALUATION_PREVIEW =
  'QUERY_KEY_GET_CASH_VALUATION_PREVIEW';
const QUERY_KEY_GET_ANNUAL_INVESTMENT_REPORT =
  'QUERY_KEY_GET_ANNUAL_INVESTMENT_REPORT';

export function useGetInvestStats() {
  async function getInvestStats() {
    const data = await investServices.getInvestStats();
    return data.data;
  }

  return useQuery({
    queryKey: [QUERY_KEY_GET_INVEST_STATS],
    queryFn: getInvestStats,
    placeholderData: keepPreviousData,
  });
}

export function useGetAssets() {
  async function getAssets() {
    const data = await investServices.getAssets();
    return data.data;
  }

  return useQuery({
    queryKey: [QUERY_KEY_GET_ASSETS],
    queryFn: getAssets,
    placeholderData: keepPreviousData,
  });
}

export function useRemoveAsset() {
  async function removeAsset(assetId: bigint) {
    const result = await InvestServices.removeAsset(assetId);

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ASSETS],
    });
    return result;
  }

  return useMutation({
    mutationFn: removeAsset,
  });
}

export function useUpdateAssetValue() {
  async function updateAssetValue(request: {
    assetId: bigint;
    newValue: number;
    month?: number;
    year?: number;
  }) {
    const result = await InvestServices.updateAssetValue(
      request.assetId,
      request.newValue,
      request.month,
      request.year,
    );

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ASSETS],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_CASH_VALUATION_PREVIEW],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_INVEST_STATS],
    });
    return result;
  }

  return useMutation({
    mutationFn: updateAssetValue,
  });
}

export function useRemoveAssetValueSnapshot() {
  async function removeAssetValueSnapshot(request: {
    assetId: bigint;
    month: number;
    year: number;
  }) {
    const result = await InvestServices.removeAssetValueSnapshot(
      request.assetId,
      request.month,
      request.year,
    );

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ASSETS],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_CASH_VALUATION_PREVIEW],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_INVEST_STATS],
    });
    return result;
  }

  return useMutation({
    mutationFn: removeAssetValueSnapshot,
  });
}

export function useRestoreCalculatedAssetValue() {
  async function restoreCalculatedAssetValue(request: {
    assetId: bigint;
    month: number;
    year: number;
  }) {
    const result = await InvestServices.restoreCalculatedAssetValue(
      request.assetId,
      request.month,
      request.year,
    );

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ASSETS],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_CASH_VALUATION_PREVIEW],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_INVEST_STATS],
    });
    return result;
  }

  return useMutation({
    mutationFn: restoreCalculatedAssetValue,
  });
}

export function useAddAsset() {
  async function addAsset(request: AddAssetRequest) {
    const result = await investServices.addAsset(request);

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ASSETS],
    });
    return result;
  }

  return useMutation({
    mutationFn: addAsset,
  });
}

export function useGetCashValuationPreview(
  assetId: bigint | undefined,
  replaceTyped = false,
  enabled = true,
) {
  async function getCashValuationPreview() {
    const data = await investServices.getCashValuationPreview(
      assetId as bigint,
      replaceTyped,
    );
    return data.data;
  }

  return useQuery({
    queryKey: [
      QUERY_KEY_GET_CASH_VALUATION_PREVIEW,
      String(assetId),
      replaceTyped,
    ],
    queryFn: getCashValuationPreview,
    enabled: enabled && assetId != null,
    placeholderData: keepPreviousData,
  });
}

export function useApplyCashValuation() {
  async function applyCashValuation(request: {
    assetId: bigint;
    replaceTyped: boolean;
  }) {
    const result = await investServices.applyCashValuation(
      request.assetId,
      request.replaceTyped,
    );

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ASSETS],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_INVEST_STATS],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_CASH_VALUATION_PREVIEW],
    });
    return result;
  }

  return useMutation({
    mutationFn: applyCashValuation,
  });
}

const QUERY_KEY_GET_MARKET_STATUS = 'QUERY_KEY_GET_MARKET_STATUS';
const QUERY_KEY_MARKET_SEARCH = 'QUERY_KEY_MARKET_SEARCH';
const QUERY_KEY_MARKET_QUOTE = 'QUERY_KEY_MARKET_QUOTE';

/** Whether this server offers market prices. False with an older API. */
export function useGetMarketStatus() {
  return useQuery({
    queryKey: [QUERY_KEY_GET_MARKET_STATUS],
    queryFn: async () => {
      try {
        return (await investServices.getMarketStatus()).data;
      } catch {
        return { enabled: false, provider: '' };
      }
    },
    staleTime: 60 * 60 * 1000,
  });
}

export function useSearchMarketSymbols(query: string) {
  return useQuery({
    queryKey: [QUERY_KEY_MARKET_SEARCH, query],
    queryFn: async () => (await investServices.searchMarketSymbols(query)).data,
    enabled: query.trim().length >= 2,
    staleTime: 60 * 60 * 1000,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useGetMarketQuote(symbol: string | null | undefined) {
  return useQuery({
    queryKey: [QUERY_KEY_MARKET_QUOTE, symbol],
    queryFn: async () =>
      (await investServices.getMarketQuote(symbol as string)).data,
    enabled: !!symbol,
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
}

/** Shares the preview key with the cash-like preview, so the same refreshes clear both. */
export function useGetMarketValuationPreview(
  assetId: bigint | undefined,
  replaceTyped = false,
  enabled = true,
) {
  return useQuery({
    queryKey: [
      QUERY_KEY_GET_CASH_VALUATION_PREVIEW,
      'market',
      String(assetId),
      replaceTyped,
    ],
    queryFn: async () =>
      (
        await investServices.getMarketValuationPreview(
          assetId as bigint,
          replaceTyped,
        )
      ).data,
    enabled: enabled && assetId != null,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useApplyMarketValuation() {
  async function applyMarketValuation(request: {
    assetId: bigint;
    replaceTyped: boolean;
  }) {
    const result = await investServices.applyMarketValuation(
      request.assetId,
      request.replaceTyped,
    );
    await refreshInvestmentData();
    return result;
  }

  return useMutation({ mutationFn: applyMarketValuation });
}

export function useDismissMarketSplit() {
  async function dismissMarketSplit(assetId: bigint) {
    const result = await investServices.dismissMarketSplit(assetId);
    void queryClient.invalidateQueries({ queryKey: [QUERY_KEY_GET_ASSETS] });
    return result;
  }

  return useMutation({ mutationFn: dismissMarketSplit });
}

export function useEditAsset() {
  async function editAsset(request: EditAssetRequest) {
    const result = await investServices.editAsset(request);

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ASSETS],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_CASH_VALUATION_PREVIEW],
    });
    return result;
  }

  return useMutation({
    mutationFn: editAsset,
  });
}

export function useGetInvestTransactions(
  page: number,
  pageSize: number,
  query?: string,
) {
  async function getTransactions() {
    const data = await InvestServices.getTransactions(page, pageSize, query);
    return data.data;
  }

  return useQuery({
    queryKey: [QUERY_KEY_GET_INVEST_TRX, page, pageSize, query],
    queryFn: getTransactions,
    placeholderData: keepPreviousData,
  });
}

const refreshInvestmentData = () =>
  Promise.all(
    [
      QUERY_KEY_GET_INVEST_TRX,
      QUERY_KEY_GET_ASSETS,
      QUERY_KEY_GET_INVEST_STATS,
      QUERY_KEY_GET_ANNUAL_INVESTMENT_REPORT,
      QUERY_KEY_GET_CASH_VALUATION_PREVIEW,
    ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
  );

export function useAddInvestTransaction() {
  async function addTransaction(request: AddInvestTransactionRequest) {
    const result = await investServices.addTransaction(request);

    await refreshInvestmentData();
    return result;
  }

  return useMutation({
    mutationFn: addTransaction,
  });
}

export function useEditInvestTransaction() {
  async function editTransaction(args: {
    trxId: bigint;
    request: EditInvestTransactionRequest;
  }) {
    const result = await investServices.editTransaction(
      args.trxId,
      args.request,
    );

    await refreshInvestmentData();
    return result;
  }

  return useMutation({
    mutationFn: editTransaction,
  });
}

export function useRemoveInvestTransaction() {
  async function removeTransaction(trxId: bigint) {
    const result = await investServices.removeTransaction(trxId);

    await refreshInvestmentData();
    return result;
  }

  return useMutation({
    mutationFn: removeTransaction,
  });
}

export function useGetAssetsSummary() {
  async function getAssetsSummary() {
    const data = await InvestServices.getAssetsSummary();
    return data.data;
  }

  return useQuery({
    queryKey: [QUERY_KEY_GET_ASSETS_SUMMARY],
    queryFn: getAssetsSummary,
    placeholderData: keepPreviousData,
  });
}

export function useGetAnnualInvestmentReport(
  year: number,
  enabled = true,
  assetIds?: string[],
) {
  async function getAnnualInvestmentReport() {
    const data = await InvestServices.getAnnualInvestmentReport(year, assetIds);
    return data.data;
  }

  return useQuery({
    queryKey: [QUERY_KEY_GET_ANNUAL_INVESTMENT_REPORT, year, assetIds ?? null],
    queryFn: getAnnualInvestmentReport,
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useRecalculateInvestHoldings() {
  async function recalculateHoldings() {
    const result = await InvestServices.recalculateHoldings();
    await refreshInvestmentData();
    return result.data;
  }

  return useMutation({
    mutationFn: recalculateHoldings,
  });
}
