import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Close } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { useUserData } from '../../../providers/UserProvider';
import { useYearAllocationSummary } from '../../../services/stats/statHooks';
import type { YearTotals } from '../../../services/stats/statServices';

const desktop = [
  'income',
  'spending',
  'savings',
  'investments',
  'allocated',
  'remaining',
  'rate',
  'transferRate',
] as const;
const mobile = {
  transfers: ['savings', 'investments', 'allocated'],
  cashFlow: ['income', 'spending', 'remaining'],
  rates: ['saved', 'rate', 'transferRate'],
} as const;
type View = keyof typeof mobile;
type Column = (typeof desktop)[number] | 'saved';
const empty = {
  income: 0,
  spending: 0,
  savings: 0,
  investments: 0,
  allocated: 0,
  remaining: 0,
  saved: 0,
};

export default function CompareYearsDialog({
  year,
  years,
  onClose,
  onSelect,
}: {
  year: number;
  years: number[];
  onClose: () => void;
  onSelect: (year: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('md'));
  const [view, setView] = useState<View>('transfers');
  const { userSessionData } = useUserData();
  const { data, isError, refetch } = useYearAllocationSummary();
  const currency = userSessionData?.currency ?? 'EUR';
  const columns: readonly Column[] = phone ? mobile[view] : desktop;
  const rows = new Map(data?.map((row) => [row.year, row]));
  const money = new Intl.NumberFormat(i18n.language, {
    style: 'currency',
    currency,
  });
  const percent = new Intl.NumberFormat(i18n.language, {
    style: 'percent',
    maximumFractionDigits: 1,
  });
  const ratio = (amount: number, income: number) =>
    income > 0 ? percent.format(amount / income) : '—';
  const rateColor = theme.palette.mode === 'light' ? '#1667b0' : '#85c5ff';
  const savingsColor = theme.palette.mode === 'light' ? '#167451' : '#67dbad';
  function format(row: Omit<YearTotals, 'year'>, column: Column) {
    if (column === 'rate') return ratio(row.saved, row.income);
    if (column === 'transferRate') return ratio(row.allocated, row.income);
    return money.format(row[column]);
  }
  return (
    <Dialog
      open
      onClose={onClose}
      fullScreen={phone}
      fullWidth
      maxWidth="lg"
      PaperProps={{
        sx: { backgroundImage: 'none', fontVariantNumeric: 'tabular-nums' },
      }}
    >
      <DialogTitle sx={{ px: { xs: 2, md: 3 }, pt: 2, pb: 1.75 }}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
        >
          <Typography variant="h6" component="span" fontWeight={600}>
            {t('compareYears.title')}
          </Typography>
          <IconButton
            aria-label={t('common.close')}
            onClick={onClose}
            edge="end"
          >
            <Close />
          </IconButton>
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {years.length > 1 ? years[years.length - 1] + '–' + years[0] : year} /{' '}
          {currency}
        </Typography>
      </DialogTitle>
      {phone && (
        <Tabs
          value={view}
          onChange={(_, v) => setView(v)}
          variant="fullWidth"
          aria-label={t('compareYears.title')}
          sx={{
            '& .MuiTab-root': { textTransform: 'none', minWidth: 0, px: 0.5 },
          }}
        >
          {(['transfers', 'cashFlow', 'rates'] as const).map((tab) => (
            <Tab key={tab} value={tab} label={t('compareYears.' + tab)} />
          ))}
        </Tabs>
      )}
      <DialogContent sx={{ px: { xs: 0, md: 2 }, py: 0 }}>
        {isError ? (
          <Alert
            severity="error"
            action={
              <Button onClick={() => void refetch()}>
                {t('compareYears.retry')}
              </Button>
            }
          >
            {t('common.somethingWentWrongTryAgain')}
          </Alert>
        ) : !data ? (
          <LinearProgress />
        ) : (
          <>
            <Table
              size="small"
              stickyHeader
              aria-label={t('compareYears.title')}
              sx={{
                '& .MuiTableCell-root': {
                  px: { xs: 0.45, md: 1.1 },
                  py: 1.7,
                  borderColor: 'divider',
                  fontSize: { xs: 'clamp(11px,3.3vw,14px)', md: 14 },
                  lineHeight: 1.35,
                },
                '& .MuiTableCell-head': {
                  color: 'text.secondary',
                  fontWeight: 500,
                  verticalAlign: 'bottom',
                  fontSize: { xs: 12, md: 13 },
                  backgroundColor: 'background.paper',
                },
                '& tr>*:first-child': { pl: 1.4 },
                '& tr>*:last-child': { pr: 1.4 },
                '& tbody td': { whiteSpace: 'nowrap' },
              }}
            >
              <TableHead>
                <TableRow>
                  <TableCell>{t('stats.year')}</TableCell>
                  {columns.map((col) => (
                    <TableCell key={col} align="right">
                      {t(
                        (phone
                          ? 'compareYears.short.'
                          : 'compareYears.columns.') + col,
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {years.map((y) => {
                  const row = rows.get(y) ?? empty;
                  return (
                    <TableRow
                      key={y}
                      hover
                      selected={year === y}
                      onClick={() => onSelect(y)}
                      sx={{ cursor: 'pointer' }}
                    >
                      <TableCell component="th" scope="row">
                        <ButtonBase
                          aria-current={year === y ? 'true' : undefined}
                          sx={{
                            fontWeight: 600,
                            color: rateColor,
                            fontSize: 'inherit',
                            '&:focus-visible': {
                              outline: '2px solid currentColor',
                            },
                          }}
                        >
                          {y}
                        </ButtonBase>
                      </TableCell>
                      {columns.map((col) => (
                        <TableCell
                          align="right"
                          key={col}
                          sx={{
                            fontWeight:
                              col === 'allocated' || col === 'transferRate'
                                ? 600
                                : 400,
                            color:
                              col === 'transferRate'
                                ? rateColor
                                : col === 'rate'
                                  ? savingsColor
                                  : 'text.primary',
                          }}
                        >
                          {format(row, col)}
                          {col === 'allocated' && phone && (
                            <Box
                              component="span"
                              display="block"
                              color={rateColor}
                              fontSize={12}
                              mt={0.35}
                            >
                              {ratio(row.allocated, row.income)}
                            </Box>
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Box px={{ xs: 2, md: 1.5 }} py={2.25}>
              <Typography variant="body2" color="text.secondary">
                {t('compareYears.help.' + (phone ? view : 'rates'))}
              </Typography>
              <Typography variant="body2" mt={1.5} color="text.secondary">
                {t('compareYears.select')}
              </Typography>
            </Box>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
