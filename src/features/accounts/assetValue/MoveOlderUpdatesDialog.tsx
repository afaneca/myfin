import {
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  InputAdornment,
  LinearProgress,
  Stack,
  TextField,
  Typography,
  useTheme,
} from '@mui/material';
import { DriveFileMove, Search, Undo } from '@mui/icons-material';
import { debounce } from 'lodash';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useGetOlderAssetValueUpdates,
  useMoveOlderAssetValueUpdates,
} from '../../../services/account/accountHooks.ts';
import { useGetCategories } from '../../../services/category/CategoryHooks.tsx';
import { Category } from '../../../services/category/categoryServices.ts';
import {
  AlertSeverity,
  useSnackbar,
} from '../../../providers/SnackbarProvider.tsx';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import { useMarketChangesCategoryName } from './useMarketChangesCategoryName.ts';

type Props = {
  accountId: bigint;
  accountName: string;
  onClose: () => void;
};

const yearOf = (timestamp: number) => new Date(timestamp * 1000).getFullYear();

/**
 * Moves value changes the user added to an account by hand into Market changes, so past
 * years leave them out of income and expenses too. Lists only this account's income and
 * expenses, all ticked.
 */
const MoveOlderUpdatesDialog = ({ accountId, accountName, onClose }: Props) => {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const snackbar = useSnackbar();
  const formatMoney = useFormatNumberAsCurrency().invoke;
  const categoryName = useMarketChangesCategoryName();
  const categoriesRequest = useGetCategories();
  const moveRequest = useMoveOlderAssetValueUpdates();

  // Undefined until the user picks: then the account's most used category is suggested
  const [category, setCategory] = useState<Category | null | undefined>();
  const [descriptionInput, setDescriptionInput] = useState('');
  const [description, setDescription] = useState('');
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const updateDescription = useMemo(
    () => debounce((value: string) => setDescription(value), 300),
    [],
  );
  useEffect(() => () => updateDescription.cancel(), [updateDescription]);

  const allRequest = useGetOlderAssetValueUpdates(accountId, {});
  const suggested = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of allRequest.data ?? []) {
      if (row.category_id == null) continue;
      const key = String(row.category_id);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const [top] = [...counts].sort((a, b) => b[1] - a[1]);
    return top
      ? (categoriesRequest.data?.find(
          (item) => String(item.category_id) === top[0],
        ) ?? null)
      : null;
  }, [allRequest.data, categoriesRequest.data]);
  const selectedCategory = category === undefined ? suggested : category;

  const filteredRequest = useGetOlderAssetValueUpdates(accountId, {
    category_id: selectedCategory?.category_id,
    description: description || undefined,
  });
  const rows = filteredRequest.data ?? [];
  const selectedIds = rows
    .filter((row) => !unticked.has(String(row.transaction_id)))
    .map((row) => row.transaction_id);
  const allSelected = rows.length > 0 && selectedIds.length === rows.length;
  const years = rows.map((row) => yearOf(row.date_timestamp));
  const firstYear = Math.min(...years);
  const lastYear = Math.max(...years);

  const categoryOptions = (categoriesRequest.data ?? []).filter(
    (item) => !item.system_key,
  );

  const toggle = (id: bigint) =>
    setUnticked((current) => {
      const next = new Set(current);
      const key = String(id);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const move = () =>
    moveRequest.mutate(
      { accountId, transactionIds: selectedIds },
      {
        onSuccess: (result) => {
          snackbar.showSnackbar(
            t('accounts.assetValue.moved', { count: result.moved }),
            AlertSeverity.SUCCESS,
          );
          onClose();
        },
        onError: () =>
          snackbar.showSnackbar(
            t('common.somethingWentWrongTryAgain'),
            AlertSeverity.ERROR,
          ),
      },
    );

  return (
    <Dialog open fullWidth maxWidth="md" onClose={onClose}>
      <DialogTitle>
        {t('accounts.assetValue.moveTitle', { category: categoryName })}
      </DialogTitle>
      <DialogContent>
        <Stack direction={{ xs: 'column', md: 'row' }} gap={{ md: 2 }}>
          <Box flex={1}>
            <Autocomplete
              options={categoryOptions}
              value={selectedCategory ?? null}
              onChange={(_event, value) => {
                setCategory(value);
                setUnticked(new Set());
              }}
              getOptionLabel={(option) => option.name}
              isOptionEqualToValue={(option, value) =>
                String(option.category_id) === String(value.category_id)
              }
              renderInput={(params) => (
                <TextField
                  {...params}
                  margin="dense"
                  label={t('accounts.assetValue.fromCategory')}
                />
              )}
            />
          </Box>
          <Box flex={1}>
            <TextField
              margin="dense"
              fullWidth
              label={t('accounts.assetValue.descriptionContains')}
              value={descriptionInput}
              onChange={(event) => {
                setDescriptionInput(event.target.value);
                updateDescription(event.target.value);
                setUnticked(new Set());
              }}
              slotProps={{
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <Search />
                    </InputAdornment>
                  ),
                },
              }}
            />
          </Box>
        </Stack>
        {filteredRequest.isFetching && <LinearProgress sx={{ mt: 1 }} />}
        {rows.length === 0 && !filteredRequest.isFetching && (
          <Typography color="text.secondary" mt={2}>
            {t('accounts.assetValue.noneFound', { account: accountName })}
          </Typography>
        )}
        {rows.length > 0 && (
          <>
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              flexWrap="wrap"
              mt={2}
              mb={0.5}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    checked={allSelected}
                    indeterminate={selectedIds.length > 0 && !allSelected}
                    onChange={() =>
                      setUnticked(
                        allSelected
                          ? new Set(rows.map((row) => String(row.transaction_id)))
                          : new Set(),
                      )
                    }
                  />
                }
                label={
                  allSelected
                    ? t('accounts.assetValue.foundAllSelected', {
                        count: rows.length,
                        account: accountName,
                      })
                    : t('accounts.assetValue.foundSomeSelected', {
                        count: rows.length,
                        selected: selectedIds.length,
                        account: accountName,
                      })
                }
              />
              <Typography variant="body2" color="text.secondary">
                {firstYear === lastYear
                  ? firstYear
                  : t('accounts.assetValue.yearRange', {
                      from: firstYear,
                      to: lastYear,
                    })}
              </Typography>
            </Stack>
            <Box
              sx={{
                border: 1,
                borderColor: 'divider',
                borderRadius: 1,
                maxHeight: 360,
                overflowY: 'auto',
              }}
            >
              {rows.map((row, index) => (
                <Stack
                  key={String(row.transaction_id)}
                  direction="row"
                  alignItems="center"
                  px={1}
                  py={0.25}
                  gap={1}
                  sx={{ borderTop: index ? 1 : 0, borderColor: 'divider' }}
                >
                  <Checkbox
                    size="small"
                    checked={!unticked.has(String(row.transaction_id))}
                    onChange={() => toggle(row.transaction_id)}
                    slotProps={{ input: { 'aria-label': row.description } }}
                  />
                  <Typography width={96} flexShrink={0} variant="body2">
                    {new Date(row.date_timestamp * 1000).toLocaleDateString(
                      i18n.language,
                    )}
                  </Typography>
                  <Typography flex={1} minWidth={0} variant="body2" noWrap>
                    {row.description}
                  </Typography>
                  <Typography
                    width={140}
                    flexShrink={0}
                    variant="body2"
                    color="text.secondary"
                    noWrap
                    sx={{ display: { xs: 'none', sm: 'block' } }}
                  >
                    {accountName}
                  </Typography>
                  <Typography
                    width={110}
                    flexShrink={0}
                    textAlign="right"
                    variant="body2"
                    fontWeight={500}
                    color={
                      row.amount < 0
                        ? theme.palette.error.main
                        : theme.palette.success.main
                    }
                  >
                    {(row.amount < 0 ? '−' : '+') +
                      formatMoney(Math.abs(row.amount))}
                  </Typography>
                </Stack>
              ))}
            </Box>
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ pr: 3, pb: 2 }}>
        <Button variant="outlined" startIcon={<Undo />} onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          variant="contained"
          startIcon={<DriveFileMove />}
          disabled={selectedIds.length === 0 || moveRequest.isPending}
          onClick={move}
        >
          {t('accounts.assetValue.moveButton', { count: selectedIds.length })}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default MoveOlderUpdatesDialog;
