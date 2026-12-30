import {
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  Collapse,
  Divider,
  ListItemText,
  Paper,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  DriveFileMove,
  InfoOutlined,
  Sync,
  TrendingUp,
} from '@mui/icons-material';
import { Trans, useTranslation } from 'react-i18next';
import { useMemo } from 'react';
import { useGetAssets } from '../../../services/invest/investHooks.ts';
import { InvestAsset } from '../../../services/invest/investServices.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import { useMarketChangesCategoryName } from './useMarketChangesCategoryName.ts';

type Props = {
  /** Null while the account isn't saved yet */
  accountId: bigint | null;
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  assetIds: bigint[];
  onAssetIdsChange: (assetIds: bigint[]) => void;
  onMoveOlderUpdates: () => void;
};

const assetLabel = (asset: InvestAsset) =>
  asset.ticker ? `${asset.name} (${asset.ticker})` : asset.name;

/** The "Follow the value of my assets" box of the account form, for investment accounts. */
const FollowAssetValueBox = (props: Props) => {
  const { t } = useTranslation();
  const formatMoney = useFormatNumberAsCurrency().invoke;
  const categoryName = useMarketChangesCategoryName();
  const assetsRequest = useGetAssets();

  const options = useMemo(
    () =>
      [...(assetsRequest.data ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    [assetsRequest.data],
  );
  const selected = options.filter((asset) =>
    props.assetIds.some((id) => String(id) === String(asset.asset_id)),
  );
  const total = selected.reduce(
    (sum, asset) => sum + (asset.current_value ?? 0),
    0,
  );
  // An asset belongs to one account at most
  const belongsToAnotherAccount = (asset: InvestAsset) =>
    asset.account_id != null &&
    String(asset.account_id) !== String(props.accountId);

  return (
    <Paper
      variant="outlined"
      sx={{ mt: 0.5, borderRadius: 1.5, overflow: 'hidden' }}
    >
      {/* The whole row is the switch's label, so a click anywhere on it toggles the switch */}
      <Stack
        component="label"
        direction="row"
        alignItems="center"
        gap={2}
        px={2}
        py={1.5}
        sx={{
          cursor: 'pointer',
          transition: (theme) =>
            theme.transitions.create('background-color', {
              duration: theme.transitions.duration.shortest,
            }),
          '&:hover': { bgcolor: 'action.hover' },
        }}
      >
        <TrendingUp color="action" />
        <Stack flex={1}>
          <Stack direction="row" alignItems="center" gap={0.5}>
            <Typography fontWeight={500}>
              {t('accounts.assetValue.followTitle')}
            </Typography>
            <Tooltip
              placement="right"
              enterTouchDelay={0}
              leaveTouchDelay={8000}
              title={
                <Stack gap={0.75} py={0.25}>
                  <span>{t('accounts.assetValue.followTooltipStep1')}</span>
                  <span>{t('accounts.assetValue.followTooltipStep2')}</span>
                  <span>
                    <Trans
                      i18nKey="accounts.assetValue.followTooltipStep3"
                      components={{
                        icon: (
                          <Sync
                            sx={{ fontSize: 14, verticalAlign: 'middle' }}
                          />
                        ),
                      }}
                    />
                  </span>
                  <span>
                    {t('accounts.assetValue.followTooltipEnd', {
                      category: categoryName,
                    })}
                  </span>
                </Stack>
              }
            >
              <InfoOutlined
                fontSize="small"
                color="action"
                tabIndex={0}
                aria-label={t('accounts.assetValue.followTitle')}
                // Only shows the tooltip, without toggling the switch
                onClick={(event) => event.preventDefault()}
              />
            </Tooltip>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {t('accounts.assetValue.followHint')}
          </Typography>
        </Stack>
        <Switch
          checked={props.enabled}
          onChange={(_event, checked) => props.onEnabledChange(checked)}
          slotProps={{
            input: { 'aria-label': t('accounts.assetValue.followTitle') },
          }}
        />
      </Stack>
      <Collapse in={props.enabled} timeout="auto" unmountOnExit>
        <Box px={2} pb={1.5}>
          <Autocomplete
            multiple
            disableCloseOnSelect
            loading={assetsRequest.isLoading}
            options={options}
            value={selected}
            onChange={(_event, value) =>
              props.onAssetIdsChange(value.map((asset) => asset.asset_id))
            }
            getOptionLabel={assetLabel}
            getOptionDisabled={belongsToAnotherAccount}
            isOptionEqualToValue={(option, value) =>
              String(option.asset_id) === String(value.asset_id)
            }
            noOptionsText={t('accounts.assetValue.noAssets')}
            renderOption={(optionProps, asset, { selected: isSelected }) => {
              const { key, ...rest } = optionProps;
              return (
                <li key={key} {...rest}>
                  <Checkbox checked={isSelected} sx={{ mr: 1 }} />
                  <ListItemText
                    primary={assetLabel(asset)}
                    secondary={
                      belongsToAnotherAccount(asset)
                        ? t('accounts.assetValue.inAnotherAccount')
                        : formatMoney(asset.current_value ?? 0)
                    }
                  />
                </li>
              );
            }}
            renderValue={(value, getItemProps) =>
              value.map((asset, index) => {
                const { key, ...itemProps } = getItemProps({ index });
                return (
                  <Chip
                    key={key}
                    size="small"
                    label={assetLabel(asset)}
                    {...itemProps}
                  />
                );
              })
            }
            renderInput={(params) => (
              <TextField
                {...params}
                margin="dense"
                label={t('accounts.assetValue.assetsField')}
                placeholder={
                  selected.length === 0
                    ? t('accounts.assetValue.assetsPlaceholder')
                    : undefined
                }
                helperText={t('accounts.assetValue.totalValue', {
                  value: formatMoney(total),
                })}
              />
            )}
          />
        </Box>
        {/* Moving needs a saved account, whose transactions it lists */}
        {props.accountId != null && (
          <>
            <Divider />
            <Stack direction="row" alignItems="center" gap={2} px={2} py={1.25}>
              <DriveFileMove color="action" />
              <Stack flex={1}>
                <Typography variant="body2" fontWeight={500}>
                  {t('accounts.assetValue.moveRowTitle')}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {t('accounts.assetValue.moveRowHint')}
                </Typography>
              </Stack>
              <Button size="small" onClick={props.onMoveOlderUpdates}>
                {t('accounts.assetValue.moveRowButton')}
              </Button>
            </Stack>
          </>
        )}
      </Collapse>
    </Paper>
  );
};

export default FollowAssetValueBox;
