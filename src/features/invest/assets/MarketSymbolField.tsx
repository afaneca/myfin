import { ShowChart } from '@mui/icons-material';
import {
  Alert,
  Autocomplete,
  Box,
  CircularProgress,
  InputAdornment,
  TextField,
  Typography,
} from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useGetMarketQuote,
  useSearchMarketSymbols,
} from '../../../services/invest/investHooks.ts';
import type { MarketSymbol } from '../../../services/invest/investServices.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import {
  formatMarketDate,
  formatMarketPrice,
  formatUnits,
} from './marketValuation.ts';

type Props = {
  symbol: string | null;
  onSymbolChange: (symbol: string | null) => void;
  /** Called with whether the picked symbol can be saved (priced in the user's currency). */
  onValidityChange: (valid: boolean) => void;
  /** Units held now, for the value today. */
  units?: number;
};

const useDebounced = (value: string, delayMs: number) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timeout);
  }, [value, delayMs]);
  return debounced;
};

const MarketSymbolField = ({
  symbol,
  onSymbolChange,
  onValidityChange,
  units,
}: Props) => {
  const { t, i18n } = useTranslation();
  const formatCurrency = useFormatNumberAsCurrency();
  const [input, setInput] = useState(symbol ?? '');
  const query = useDebounced(input, 350);
  const search = useSearchMarketSymbols(
    query === symbol ? '' : query, // no search for the symbol already picked
  );
  const quote = useGetMarketQuote(symbol);

  const valid = !!symbol && !!quote.data?.currency_matches;
  useEffect(() => onValidityChange(valid), [valid]);

  // Kept as the same object between renders: Autocomplete puts the symbol back in the input
  // whenever its value changes, which would undo what the user is typing.
  const quoteName = quote.data?.name ?? null;
  const quoteExchange = quote.data?.exchange ?? null;
  const picked = useMemo<MarketSymbol | null>(
    () =>
      symbol
        ? { symbol, name: quoteName, exchange: quoteExchange, type: null }
        : null,
    [symbol, quoteName, quoteExchange],
  );
  const options = search.data ?? [];

  return (
    <Box sx={{ mt: 2 }}>
      <Autocomplete<MarketSymbol, false, false, false>
        value={picked}
        options={
          picked && !options.some((option) => option.symbol === picked.symbol)
            ? [picked, ...options]
            : options
        }
        filterOptions={(list) => list}
        getOptionLabel={(option) => option.symbol}
        isOptionEqualToValue={(option, value) => option.symbol === value.symbol}
        inputValue={input}
        onInputChange={(_, value) => setInput(value)}
        onChange={(_, value) => onSymbolChange(value?.symbol ?? null)}
        loading={search.isFetching}
        loadingText={t('investments.marketValuation.symbolSearching')}
        noOptionsText={
          search.isError
            ? t('investments.marketValuation.symbolSearchError')
            : t('investments.marketValuation.symbolNoResults')
        }
        renderOption={(props, option) => {
          const { key, ...optionProps } = props as typeof props & {
            key: string;
          };
          return (
            <Box component="li" key={key} {...optionProps}>
              <Box>
                <Typography variant="body2">
                  <Box component="span" sx={{ fontWeight: 700 }}>
                    {option.symbol}
                  </Box>
                  {option.name ? ` ${option.name}` : ''}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {[option.exchange, option.type].filter(Boolean).join(', ')}
                </Typography>
              </Box>
            </Box>
          );
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            required
            label={t('investments.marketValuation.symbolLabel')}
            helperText={t('investments.marketValuation.symbolHelp')}
            slotProps={{
              input: {
                ...params.InputProps,
                startAdornment: (
                  <InputAdornment position="start">
                    <ShowChart />
                  </InputAdornment>
                ),
                endAdornment: (
                  <>
                    {search.isFetching && (
                      <CircularProgress color="inherit" size={18} />
                    )}
                    {params.InputProps.endAdornment}
                  </>
                ),
              },
            }}
          />
        )}
      />
      {symbol && quote.isError && (
        <Alert severity="warning" variant="outlined" sx={{ mt: 2 }}>
          {t('investments.marketValuation.quoteError')}
        </Alert>
      )}
      {quote.data && !quote.data.currency_matches && (
        <Alert severity="warning" variant="outlined" sx={{ mt: 2 }}>
          {t('investments.marketValuation.currencyMismatch', {
            currency: quote.data.currency,
            mainCurrency: quote.data.main_currency,
          })}
        </Alert>
      )}
      {quote.data?.currency_matches && (
        <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
          {units
            ? t('investments.marketValuation.priceAlert', {
                price: formatMarketPrice(
                  quote.data.price,
                  formatCurrency.invoke,
                  quote.data.currency,
                  i18n.language,
                ),
                exchange: quote.data.exchange ?? quote.data.symbol,
                date: formatMarketDate(quote.data.date),
                units: formatUnits(units, i18n.language),
                value: formatCurrency.invoke(
                  Math.round(units * quote.data.price * 100) / 100,
                ),
              })
            : t('investments.marketValuation.priceAlertNoUnits', {
                price: formatMarketPrice(
                  quote.data.price,
                  formatCurrency.invoke,
                  quote.data.currency,
                  i18n.language,
                ),
                exchange: quote.data.exchange ?? quote.data.symbol,
                date: formatMarketDate(quote.data.date),
              })}
        </Alert>
      )}
    </Box>
  );
};

export default MarketSymbolField;
