import { Link, useSearchParams } from 'react-router-dom';
import CompareYearsDialog from './CompareYearsDialog';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  alpha,
  Box,
  Button,
  ButtonBase,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  Typography,
  TextField,
  MenuItem,
  useTheme,
} from '@mui/material';
import {
  ArrowBack,
  TableChartOutlined,
  ChevronRight,
  Close,
  AccountBalanceWalletOutlined,
  SavingsOutlined,
  ShoppingBagOutlined,
  TrendingUp,
  ShowChart,
} from '@mui/icons-material';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks';
import type {
  AllocationKind,
  YearAllocation,
} from '../../../services/stats/statServices';
import InfoTooltip from './InfoTooltip';
import AllocationTransactions, {
  type Selection,
} from './AllocationTransactions';

type Detail = AllocationKind | 'remaining';

/** Theme colours for each part of the allocation, shared by the cards, chart and comparison. */
export function useAllocationColors(): Record<Detail, string> {
  const { palette } = useTheme();
  return {
    income: palette.primary.main,
    spending: palette.error.main,
    savings: palette.success.main,
    investments: palette.info.main,
    remaining: palette.warning.main,
  };
}

const cards = [
  ['spending', ShoppingBagOutlined],
  ['savings', SavingsOutlined],
  ['investments', TrendingUp],
  ['remaining', AccountBalanceWalletOutlined],
] as const;
const remainingBreakdown: AllocationKind[] = [
  'income',
  'spending',
  'savings',
  'investments',
];

export default function YearAllocationSummary({
  data,
  year,
  years,
  onYear,
  onSaved,
}: {
  data: YearAllocation;
  year: number;
  years: number[];
  onYear: (year: number) => void;
  onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const closeComparison = () => setParams({}, { replace: true });
  const formatMoney = useFormatNumberAsCurrency().invoke;
  const [detail, setDetail] = useState<Detail | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const colors = useAllocationColors();
  const income = data.income.net;
  const shareOfIncome = (amount: number) =>
    income > 0
      ? (amount / income).toLocaleString(i18n.language, {
          style: 'percent',
          maximumFractionDigits: 1,
        })
      : '—';
  const label = (kind: Detail) => t('allocation.' + kind);
  const amountOf = (kind: Detail) =>
    kind === 'remaining' ? data.remaining : data[kind].net;

  const close = () => {
    setDetail(null);
    setSelection(null);
    setShowExplanation(false);
  };

  return (
    <>
      <Stack
        direction="row"
        alignItems="center"
        flexWrap="wrap"
        gap={2}
        mb={2.5}
      >
        <TextField
          select
          size="small"
          sx={{ minWidth: 115 }}
          label={t('stats.year')}
          value={year}
          onChange={(e) => onYear(Number(e.target.value))}
        >
          {years.map((y) => (
            <MenuItem key={y} value={y}>
              {y}
            </MenuItem>
          ))}
        </TextField>
        <ButtonBase onClick={() => setDetail('income')} sx={{ gap: 0.75 }}>
          <Typography color="text.secondary" variant="body2">
            {label('income')}
          </Typography>
          <Typography fontWeight={600}>{formatMoney(income)}</Typography>
          <ChevronRight fontSize="small" color="action" />
        </ButtonBase>
        <Button
          component={Link}
          to={{ search: '?compare=years' }}
          startIcon={<TableChartOutlined />}
          sx={{ textTransform: 'none', px: 0.5 }}
        >
          {t('compareYears.link')}
        </Button>
        {params.get('compare') === 'years' && (
          <CompareYearsDialog
            year={year}
            years={years}
            onClose={closeComparison}
            onSelect={(value) => {
              closeComparison();
              onYear(value);
            }}
          />
        )}
        <Typography variant="body2" sx={{ ml: { sm: 'auto' } }}>
          {t('allocation.rate')}
          <InfoTooltip title={t('allocation.tooltips.rate')} />{' '}
          <Box
            component="strong"
            color={data.saved < 0 ? colors.spending : colors.savings}
          >
            {shareOfIncome(data.saved)}
          </Box>
        </Typography>
      </Stack>
      <Box
        display="grid"
        gridTemplateColumns={{
          xs: 'minmax(0,1fr)',
          sm: 'repeat(2,minmax(0,1fr))',
          lg: 'repeat(4,minmax(0,1fr))',
        }}
        gap={1.5}
      >
        {cards.map(([kind, Icon]) => (
          <ButtonBase
            key={kind}
            onClick={() => setDetail(kind)}
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'stretch',
              textAlign: 'left',
              p: { xs: 1.2, sm: 1.75 },
              borderRadius: 1.4,
              border: '1px solid',
              borderColor: alpha(colors[kind], 0.33),
              bgcolor: alpha(colors[kind], 0.055),
              '&:hover': { bgcolor: alpha(colors[kind], 0.14) },
            }}
          >
            <Stack direction="row" alignItems="center" gap={1} mb={1.25}>
              <Icon
                sx={{
                  color: colors[kind],
                  fontSize: 21,
                  display: { xs: 'none', sm: 'block' },
                }}
              />
              <Typography variant="body2" fontWeight={500}>
                {label(kind)}
                <InfoTooltip
                  title={t('allocation.tooltips.' + kind)}
                  focusable={false}
                />
              </Typography>
              <ChevronRight
                sx={{ ml: 'auto', fontSize: 18, color: 'text.secondary' }}
              />
            </Stack>
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="baseline"
              flexWrap="wrap"
              mt="auto"
              columnGap={1}
            >
              <Typography
                sx={{ fontSize: { xs: 17, sm: 22 }, overflowWrap: 'anywhere' }}
                fontWeight={600}
              >
                {formatMoney(amountOf(kind))}
              </Typography>
              <Typography color={colors[kind]} fontWeight={500} variant="body2">
                {shareOfIncome(amountOf(kind))}
              </Typography>
            </Stack>
          </ButtonBase>
        ))}
      </Box>
      <Typography mt={2} variant="body2" color="text.secondary">
        {t('allocation.saved', { value: formatMoney(data.saved) })}{' '}
        {t('allocation.allocated', { value: formatMoney(data.allocated) })}
        {income > 0 && ' (' + shareOfIncome(data.allocated) + ')'}
      </Typography>
      {Boolean(data.market_changes) && (
        <Typography
          mt={0.5}
          variant="body2"
          color="text.secondary"
          sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
        >
          <ShowChart fontSize="small" />
          {t('allocation.marketChangesLeftOut', {
            amount:
              ((data.market_changes ?? 0) > 0 ? '+' : '') +
              formatMoney(data.market_changes ?? 0),
          })}
          <InfoTooltip title={t('allocation.marketChangesTooltip')} />
        </Typography>
      )}
      <Dialog
        open={detail !== null}
        onClose={close}
        fullWidth
        maxWidth="sm"
        PaperProps={{
          sx: {
            backgroundImage: 'none',
            borderRadius: 2,
            m: 1.5,
            width: 'calc(100% - 24px)',
            fontVariantNumeric: 'tabular-nums',
          },
        }}
      >
        {detail && (
          <>
            <DialogTitle sx={{ px: { xs: 2, sm: 3.5 }, pt: 2.5, pb: 1 }}>
              <Stack direction="row" gap={1} alignItems="center">
                {selection && (
                  <IconButton
                    aria-label={t('common.goBack')}
                    onClick={() => setSelection(null)}
                  >
                    <ArrowBack />
                  </IconButton>
                )}
                <Typography
                  fontSize={18}
                  component="span"
                  fontWeight={500}
                  sx={{ overflowWrap: 'anywhere' }}
                >
                  {selection?.name ?? label(detail)}
                </Typography>
                <Typography color="text.secondary" component="span">
                  {year}
                </Typography>
                <IconButton
                  key={selection ? 'list' : 'summary'}
                  autoFocus
                  aria-label={t('common.close')}
                  sx={{ ml: 'auto', mr: -1 }}
                  onClick={close}
                >
                  <Close fontSize="small" />
                </IconButton>
              </Stack>
            </DialogTitle>
            <DialogContent sx={{ px: { xs: 2, sm: 3.5 }, pb: 2.5 }}>
              {selection ? (
                <AllocationTransactions
                  year={year}
                  selection={selection}
                  onSaved={onSaved}
                />
              ) : (
                <>
                  <Stack
                    direction="row"
                    alignItems="baseline"
                    gap={1.5}
                    mt={1}
                    flexWrap="wrap"
                  >
                    <Typography
                      sx={{
                        fontSize: 34,
                        fontWeight: 600,
                        letterSpacing: -1,
                        lineHeight: 1.2,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {formatMoney(amountOf(detail))}
                    </Typography>
                    {income > 0 && detail !== 'income' && (
                      <Typography
                        variant="body2"
                        fontWeight={500}
                        color={colors[detail]}
                      >
                        {t('allocation.share', {
                          value: shareOfIncome(amountOf(detail)),
                        })}
                      </Typography>
                    )}
                  </Stack>
                  {(detail === 'savings' || detail === 'investments') && (
                    <Typography variant="body2" color="text.secondary" mt={0.7}>
                      {t('allocation.flows', {
                        added: formatMoney(data[detail].deposits),
                        removed: formatMoney(data[detail].withdrawals),
                      })}
                    </Typography>
                  )}
                  <AllocationRows
                    data={data}
                    detail={detail}
                    onSelect={setSelection}
                  />
                  <Divider />
                  <ButtonBase
                    onClick={() => setShowExplanation(!showExplanation)}
                    aria-expanded={showExplanation}
                    sx={{ gap: 0.5, mt: 2.4, color: colors.income }}
                  >
                    <Typography variant="body2">
                      {t('allocation.explain')}
                    </Typography>
                    <ChevronRight
                      sx={{
                        fontSize: 16,
                        transform: showExplanation ? 'rotate(90deg)' : 'none',
                      }}
                    />
                  </ButtonBase>
                  {showExplanation && (
                    <Typography variant="body2" mt={1} color="text.secondary">
                      {t('allocation.help.' + detail)}
                    </Typography>
                  )}
                </>
              )}
            </DialogContent>
          </>
        )}
      </Dialog>
    </>
  );
}

function AllocationRows({
  data,
  detail,
  onSelect,
}: {
  data: YearAllocation;
  detail: Detail;
  onSelect: (selection: Selection) => void;
}) {
  const { t } = useTranslation();
  const formatMoney = useFormatNumberAsCurrency().invoke;
  const byAccount = detail === 'savings' || detail === 'investments';
  const rows =
    detail === 'remaining'
      ? remainingBreakdown.map((kind) => ({
          kind,
          name: t('allocation.' + kind),
          id: undefined,
          deposits: 0,
          withdrawals: 0,
          net: kind === 'income' ? data.income.net : -data[kind].net,
        }))
      : data[detail].items.map((item) => ({
          ...item,
          kind: detail,
          id: item.id ?? 0,
          name: item.name ?? t('allocation.uncategorized'),
        }));
  if (!rows.length)
    return (
      <Typography my={3}>{t('common.noTransactionsToDisplay')}</Typography>
    );
  const columns = {
    display: 'grid',
    gridTemplateColumns: byAccount
      ? {
          xs: 'minmax(0,1fr) auto',
          sm: 'minmax(0,1.65fr) repeat(3,minmax(0,1fr))',
        }
      : 'minmax(0,1fr) auto',
    gap: 1,
    alignItems: 'center',
    textAlign: 'right',
    width: '100%',
    overflowWrap: 'anywhere',
    '& > :first-child': { textAlign: 'left' },
  };
  const middleColumn = {
    display: { xs: 'none', sm: 'block' },
    color: 'text.secondary',
  };
  return (
    <Box mt={3}>
      <Box sx={{ ...columns, color: 'text.secondary', fontSize: 13, pb: 1.25 }}>
        <span>
          {byAccount
            ? t('common.account')
            : detail === 'remaining'
              ? t('allocation.breakdown')
              : t('transactions.category')}
        </span>
        {byAccount && (
          <>
            <Box sx={middleColumn}>{t('allocation.deposits')}</Box>
            <Box sx={middleColumn}>{t('allocation.withdrawals')}</Box>
          </>
        )}
        <span>{byAccount ? t('allocation.net') : t('common.amount')}</span>
      </Box>
      {rows.map(({ kind, id, name, net, deposits, withdrawals }) => (
        <Box key={id ?? kind}>
          <Divider />
          <ButtonBase
            onClick={() => onSelect({ kind, id, name })}
            sx={{
              ...columns,
              py: 1.9,
              fontSize: 15,
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <Stack direction="row" alignItems="center" gap={0.7}>
              <ChevronRight
                sx={{ color: 'text.secondary', fontSize: 17, ml: -0.45 }}
              />
              {name}
            </Stack>
            {byAccount && (
              <>
                <Box sx={middleColumn}>
                  {deposits ? formatMoney(deposits) : '—'}
                </Box>
                <Box sx={middleColumn}>
                  {withdrawals ? formatMoney(withdrawals) : '—'}
                </Box>
              </>
            )}
            <Box fontWeight={600}>{formatMoney(net)}</Box>
          </ButtonBase>
        </Box>
      ))}
    </Box>
  );
}
