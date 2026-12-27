import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Box,
  LinearProgress,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableRow,
  TablePagination,
  Typography,
} from '@mui/material';
import type { AllocationFilter } from '../../../services/stats/statServices';
import { useAllocationTransactions } from '../../../services/stats/statHooks';
import { getTransactionDay } from '../../../utils/dateUtils';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks';
import type { Transaction } from '../../../services/trx/trxServices';
import AddEditTransactionDialog from '../../transactions/AddEditTransactionDialog';

export type Selection = Pick<AllocationFilter, 'kind' | 'id'> & {
  name: string;
};

export default function AllocationTransactions({
  year,
  selection,
  onSaved,
}: {
  year: number;
  selection: Selection;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const money = useFormatNumberAsCurrency();
  const [page, setPage] = useState(0);
  const [direction, setDirection] =
    useState<AllocationFilter['direction']>('all');
  const [editing, setEditing] = useState<Transaction | null>(null);
  const { kind, id } = selection;
  const transfer = kind === 'savings' || kind === 'investments';
  // The remaining cash calculation subtracts expenses and net deposits.
  const sign = id === undefined && kind !== 'income' ? -1 : 1;
  const pageSize = 10;
  const { data, isError } = useAllocationTransactions({
    year,
    kind,
    id,
    page,
    page_size: pageSize,
    direction,
  });
  const last = Math.max(0, Math.ceil((data?.count ?? 0) / pageSize) - 1);
  useEffect(() => {
    if (data && page > last) setPage(last);
  }, [data, page, last]);
  return (
    <>
      {transfer && (
        <Tabs
          value={direction}
          variant="fullWidth"
          onChange={(_, value) => {
            setDirection(value);
            setPage(0);
          }}
          sx={{
            '& .MuiTab-root': { minWidth: 0, px: 0.5, textTransform: 'none' },
          }}
        >
          {(['all', 'deposits', 'withdrawals'] as const).map((key) => (
            <Tab value={key} label={t('allocation.' + key)} key={key} />
          ))}
        </Tabs>
      )}
      {isError ? (
        <Alert severity="error">{t('common.somethingWentWrongTryAgain')}</Alert>
      ) : !data ? (
        <LinearProgress />
      ) : (
        <>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="baseline"
            my={2}
          >
            <Typography color="text.secondary">
              {t('allocation.filteredTotal')}
            </Typography>
            <Typography variant="h6">
              {money.invoke(data.total * sign)}
            </Typography>
          </Stack>
          {!data.count ? (
            <Typography color="text.secondary">
              {t('common.noTransactionsToDisplay')}
            </Typography>
          ) : (
            <Table size="small" aria-label={selection.name}>
              <TableBody>
                {data.results.map((row) => {
                  const route = [row.account_from_name, row.account_to_name]
                    .filter(Boolean)
                    .join(' → ');
                  return (
                    <TableRow
                      hover
                      key={String(row.transaction_id)}
                      sx={{ '& td': { py: 1, px: 0 } }}
                    >
                      <TableCell>
                        <Box
                          component="button"
                          onClick={() => setEditing(row)}
                          sx={{
                            width: '100%',
                            display: 'flex',
                            gap: 1,
                            alignItems: 'center',
                            textAlign: 'left',
                            border: 0,
                            p: 0,
                            bgcolor: 'transparent',
                            color: 'inherit',
                            cursor: 'pointer',
                            font: 'inherit',
                          }}
                        >
                          <Box
                            component="span"
                            sx={{
                              flex: 1,
                              minWidth: 0,
                              overflowWrap: 'anywhere',
                            }}
                          >
                            <Typography
                              component="span"
                              variant="body2"
                              display="block"
                            >
                              {row.description || row.category_name || route}
                            </Typography>
                            <Typography
                              component="span"
                              variant="caption"
                              color="text.secondary"
                            >
                              {getTransactionDay(row.date_timestamp).format(
                                'DD MMM YYYY',
                              )}
                              {(row.description || row.category_name) && route
                                ? ' / ' + route
                                : ''}
                            </Typography>
                          </Box>
                          <Typography
                            component="span"
                            color={
                              transfer
                                ? row.signed_amount * sign < 0
                                  ? 'error.main'
                                  : 'success.main'
                                : 'text.primary'
                            }
                            fontWeight={500}
                            variant="body2"
                          >
                            {transfer && row.signed_amount * sign > 0
                              ? '+'
                              : ''}
                            {money.invoke(row.signed_amount * sign)}
                          </Typography>
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {data.count > pageSize && (
            <TablePagination
              component="div"
              count={data.count}
              page={Math.min(page, last)}
              rowsPerPage={pageSize}
              rowsPerPageOptions={[]}
              onPageChange={(_, p) => setPage(p)}
            />
          )}
        </>
      )}
      {editing && (
        <AddEditTransactionDialog
          isOpen
          transaction={editing}
          onClose={() => setEditing(null)}
          onNegativeClick={() => setEditing(null)}
          onPositiveClick={() => {
            setEditing(null);
            onSaved();
          }}
        />
      )}
    </>
  );
}
