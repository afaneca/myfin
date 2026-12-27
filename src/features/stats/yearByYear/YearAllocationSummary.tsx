import { Link, useSearchParams } from 'react-router-dom';
import { YEAR_COMPARISON_PATH } from '../../../utils/postLoginRedirect';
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
} from '@mui/icons-material';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks';
import type {
  AllocationKind,
  YearAllocation,
} from '../../../services/stats/statServices';
import AllocationTransactions, {
  type Selection,
} from './AllocationTransactions';

type Detail = AllocationKind | 'remaining';
const cards = [
  ['spending', ShoppingBagOutlined],
  ['savings', SavingsOutlined],
  ['investments', TrendingUp],
  ['remaining', AccountBalanceWalletOutlined],
] as const;
const components: AllocationKind[] = [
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
  const theme = useTheme();
  const [params, setParams] = useSearchParams();
  const closeComparison = () => setParams({}, { replace: true });
  const money = useFormatNumberAsCurrency().invoke;
  const [detail, setDetail] = useState<Detail | null>(null);
  const [selection, select] = useState<Selection | null>(null);
  const [explain, setExplain] = useState(false);
  const colors =
    theme.palette.mode === 'light'
      ? {
          income: '#155f9b',
          spending: '#b83b4b',
          savings: '#167451',
          investments: '#1667b0',
          remaining: '#7746a5',
        }
      : {
          income: '#85c5ff',
          spending: '#ff9399',
          savings: '#67dbad',
          investments: '#85c5ff',
          remaining: '#c7adff',
        };
  const income = data.income.net;
  const pct = (amount: number) =>
    income > 0
      ? (amount / income).toLocaleString(i18n.language, {
          style: 'percent',
          maximumFractionDigits: 1,
        })
      : '—';
  const label = (kind: Detail) => t('allocation.' + kind);
  const amount = (kind: Detail) =>
    kind === 'remaining' ? data.remaining : data[kind].net;

  const close = () => {
    setDetail(null);
    select(null);
    setExplain(false);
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
          <Typography fontWeight={600}>{money(income)}</Typography>
          <ChevronRight fontSize="small" color="action" />
        </ButtonBase>
        <Button
          component={Link}
          to={YEAR_COMPARISON_PATH}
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
          {t('allocation.rate')}{' '}
          <Box
            component="strong"
            color={data.saved < 0 ? colors.spending : colors.savings}
          >
            {pct(data.saved)}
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
                {money(amount(kind))}
              </Typography>
              <Typography color={colors[kind]} fontWeight={500} variant="body2">
                {pct(amount(kind))}
              </Typography>
            </Stack>
          </ButtonBase>
        ))}
      </Box>
      <Typography mt={2} variant="body2" color="text.secondary">
        {t('allocation.saved', { value: money(data.saved) })}{' '}
        {t('allocation.allocated', { value: money(data.allocated) })}
        {income > 0 && ' (' + pct(data.allocated) + ')'}
      </Typography>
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
                    onClick={() => select(null)}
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
                      {money(amount(detail))}
                    </Typography>
                    {income > 0 && detail !== 'income' && (
                      <Typography
                        variant="body2"
                        fontWeight={500}
                        color={colors[detail]}
                      >
                        {t('allocation.share', { value: pct(amount(detail)) })}
                      </Typography>
                    )}
                  </Stack>
                  {(detail === 'savings' || detail === 'investments') && (
                    <Typography variant="body2" color="text.secondary" mt={0.7}>
                      {t('allocation.flows', {
                        added: money(data[detail].deposits),
                        removed: money(data[detail].withdrawals),
                      })}
                    </Typography>
                  )}
                  <AllocationRows data={data} detail={detail} select={select} />
                  <Divider />
                  <ButtonBase
                    onClick={() => setExplain(!explain)}
                    aria-expanded={explain}
                    sx={{ gap: 0.5, mt: 2.4, color: colors.income }}
                  >
                    <Typography variant="body2">
                      {t('allocation.explain')}
                    </Typography>
                    <ChevronRight
                      sx={{
                        fontSize: 16,
                        transform: explain ? 'rotate(90deg)' : 'none',
                      }}
                    />
                  </ButtonBase>
                  {explain && (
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
  select,
}: {
  data: YearAllocation;
  detail: Detail;
  select: (selection: Selection) => void;
}) {
  const { t } = useTranslation();
  const money = useFormatNumberAsCurrency().invoke;
  const transfer = detail === 'savings' || detail === 'investments';
  const rows =
    detail === 'remaining'
      ? components.map((kind) => ({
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
    gridTemplateColumns: transfer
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
  const middle = {
    display: { xs: 'none', sm: 'block' },
    color: 'text.secondary',
  };
  return (
    <Box mt={3}>
      <Box sx={{ ...columns, color: 'text.secondary', fontSize: 13, pb: 1.25 }}>
        <span>
          {transfer
            ? t('common.account')
            : detail === 'remaining'
              ? t('allocation.breakdown')
              : t('transactions.category')}
        </span>
        {transfer && (
          <>
            <Box sx={middle}>{t('allocation.deposits')}</Box>
            <Box sx={middle}>{t('allocation.withdrawals')}</Box>
          </>
        )}
        <span>{transfer ? t('allocation.net') : t('common.amount')}</span>
      </Box>
      {rows.map(({ kind, id, name, net, deposits, withdrawals }) => (
        <Box key={id ?? kind}>
          <Divider />
          <ButtonBase
            onClick={() => select({ kind, id, name })}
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
            {transfer && (
              <>
                <Box sx={middle}>{deposits ? money(deposits) : '—'}</Box>
                <Box sx={middle}>{withdrawals ? money(withdrawals) : '—'}</Box>
              </>
            )}
            <Box fontWeight={600}>{money(net)}</Box>
          </ButtonBase>
        </Box>
      ))}
    </Box>
  );
}
