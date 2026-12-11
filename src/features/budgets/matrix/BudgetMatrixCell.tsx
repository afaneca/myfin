import { Refresh, Save } from '@mui/icons-material';
import {
  Box,
  Button,
  CircularProgress,
  IconButton,
  InputBase,
  Tooltip,
  Typography,
} from '@mui/material';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  BudgetBreakdownItem,
  BudgetCategoryTooltipData,
  BudgetMatrixCategory,
  BudgetMatrixValue,
} from '../../../services/budget/budgetServices.ts';
import { getMonthsFullName } from '../../../utils/dateUtils.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import BudgetBreakdownEditor from '../BudgetBreakdownEditor.tsx';
import { BudgetCategoryTooltipContent } from '../details/BudgetCategoryRow.tsx';

export type CellStatus = 'idle' | 'saving' | 'saved' | 'error';
export type CellState = {
  status: CellStatus;
  previous: number;
  retryValue: number;
};

export type MatrixCellBudget = {
  budgetId: bigint;
  month: number;
  year: number;
  isOpen: boolean;
};

/**
 * Stable callbacks shared by every cell. The parent keeps the object identity
 * fixed and forwards each call to its latest handlers, so a cell only
 * re-renders when its own data changes.
 */
export type MatrixCellActions = {
  setDraft: (key: string, value: string) => void;
  commit: (
    budget: MatrixCellBudget,
    category: BudgetMatrixCategory,
    isExpense: boolean,
    rawValue: string,
  ) => void;
  blur: (
    key: string,
    budget: MatrixCellBudget,
    category: BudgetMatrixCategory,
    isExpense: boolean,
    rawValue: string,
  ) => void;
  keyDown: (
    event: React.KeyboardEvent<HTMLElement>,
    row: number,
    column: number,
    budget: MatrixCellBudget,
    category: BudgetMatrixCategory,
    isExpense: boolean,
  ) => void;
  openBreakdown: (key: string) => void;
  closeBreakdown: () => void;
  saveBreakdown: (
    budget: MatrixCellBudget,
    category: BudgetMatrixCategory,
    isExpense: boolean,
    items: BudgetBreakdownItem[],
    amount: number,
  ) => Promise<void>;
  openTransactions: (
    budget: MatrixCellBudget,
    category: BudgetMatrixCategory,
    isExpense: boolean,
  ) => void;
};

export const getCellKey = (
  budgetId: bigint | number | string,
  categoryId: bigint | number | string,
  isExpense: boolean,
) =>
  `${budgetId.toString()}-${categoryId.toString()}-${isExpense ? 'expense' : 'income'}`;

export const getTooltipCategory = (
  category: BudgetMatrixCategory,
  value: BudgetMatrixValue | undefined,
): BudgetCategoryTooltipData | undefined =>
  value
    ? {
        ...category,
        ...value.tooltip,
        planned_amount_credit: value.planned_amount_credit,
        planned_amount_debit: value.planned_amount_debit,
        current_amount_credit: value.current_amount_credit,
        current_amount_debit: value.current_amount_debit,
      }
    : undefined;

const EMPTY_ITEMS: BudgetBreakdownItem[] = [];

const inputSx = {
  px: 0.5,
  minWidth: 0,
  height: 32,
  borderLeft: '2px solid',
  borderBottom: '1px solid',
  borderColor: 'divider',
  borderRadius: 0,
  fontSize: '0.8125rem',
  fontVariantNumeric: 'tabular-nums',
  '&:hover': { bgcolor: 'action.hover' },
  '&.Mui-focused': {
    bgcolor: 'action.selected',
    outline: '1px solid',
    outlineColor: 'primary.main',
  },
  '& input': { p: 0, textAlign: 'right' },
} as const;

const actualSx = {
  justifyContent: 'flex-end',
  minWidth: 0,
  minHeight: 32,
  fontSize: '0.8125rem',
  fontVariantNumeric: 'tabular-nums',
  borderRadius: 0,
  borderLeft: '1px solid',
  borderBottom: '1px solid',
  borderColor: 'divider',
  color: 'text.secondary',
  whiteSpace: 'nowrap',
} as const;

const balanceSx = {
  borderLeft: '1px solid',
  borderBottom: '1px solid',
  borderColor: 'divider',
  fontSize: '0.8125rem',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
} as const;

const savedIconSx = {
  mr: 0.25,
  fontSize: 12,
  color: 'success.main',
  opacity: 0.5,
} as const;

const mutedSx = { display: 'contents', '& > *': { opacity: 0.48 } } as const;
const regularSx = { display: 'contents' } as const;

type Props = {
  category: BudgetMatrixCategory;
  budget: MatrixCellBudget;
  value: BudgetMatrixValue;
  isExpense: boolean;
  row: number;
  column: number;
  draft: string | undefined;
  state: CellState | undefined;
  breakdownOpen: boolean;
  actions: MatrixCellActions;
};

function BudgetMatrixCell({
  category,
  budget,
  value,
  isExpense,
  row,
  column,
  draft,
  state,
  breakdownOpen,
  actions,
}: Props) {
  const { t } = useTranslation();
  const formatCurrency = useFormatNumberAsCurrency();
  const planned = isExpense
    ? value.planned_amount_debit
    : value.planned_amount_credit;
  const actual = isExpense
    ? value.current_amount_debit
    : value.current_amount_credit;
  const balance = isExpense ? planned - actual : actual - planned;
  const key = getCellKey(budget.budgetId, category.category_id, isExpense);
  const items =
    (isExpense ? value.expense_items : value.income_items) ?? EMPTY_ITEMS;
  const muted = category.exclude_from_budgets === 1;
  const tooltipCategory = getTooltipCategory(category, value);

  return (
    <Box sx={muted ? mutedSx : regularSx}>
      <Tooltip
        placement="right"
        enterDelay={350}
        disableHoverListener
        disableTouchListener
        title={
          tooltipCategory ? (
            <BudgetCategoryTooltipContent
              category={tooltipCategory}
              isDebit={isExpense}
              month={budget.month}
              year={budget.year}
              t={t}
            />
          ) : undefined
        }
      >
        <InputBase
          value={draft ?? String(planned)}
          disabled={!budget.isOpen}
          readOnly={items.length > 0}
          className="matrix-row-cell"
          onMouseDown={(event) => {
            // Select the whole value on the first click so typing replaces
            // it, instead of the browser placing the caret where clicked.
            const input = event.target;
            if (
              !(input instanceof HTMLInputElement) ||
              items.length > 0 ||
              document.activeElement === input
            )
              return;
            event.preventDefault();
            input.focus();
            input.select();
          }}
          onClick={() => {
            if (items.length) actions.openBreakdown(key);
          }}
          onChange={(event) => actions.setDraft(key, event.target.value)}
          onBlur={(event) => {
            if (draft !== undefined) {
              actions.blur(
                key,
                budget,
                category,
                isExpense,
                event.target.value,
              );
            }
          }}
          onKeyDown={(event) => {
            if (items.length && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault();
              actions.openBreakdown(key);
              return;
            }
            actions.keyDown(event, row, column, budget, category, isExpense);
          }}
          inputProps={{
            'aria-label': category.name + ' ' + t('budgetMatrix.budgetedValue'),
            'data-matrix-row': row,
            'data-matrix-col': column,
            inputMode: 'decimal',
          }}
          startAdornment={
            <BudgetBreakdownEditor
              open={breakdownOpen}
              onOpen={() => actions.openBreakdown(key)}
              onClose={actions.closeBreakdown}
              title={`${category.name} · ${t(isExpense ? 'common.debit' : 'common.credit')}`}
              items={items}
              total={planned}
              readOnly={!budget.isOpen}
              compact
              onSave={(next, amount) =>
                actions.saveBreakdown(budget, category, isExpense, next, amount)
              }
            />
          }
          endAdornment={
            state?.status === 'saved' ? (
              <Save sx={savedIconSx} />
            ) : state?.status === 'saving' ? (
              <CircularProgress size={13} />
            ) : state?.status === 'error' ? (
              <Tooltip title={t('budgetMatrix.retry')}>
                <IconButton
                  size="small"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() =>
                    actions.commit(
                      budget,
                      category,
                      isExpense,
                      String(state.retryValue),
                    )
                  }
                >
                  <Refresh fontSize="small" color="error" />
                </IconButton>
              </Tooltip>
            ) : null
          }
          sx={inputSx}
        />
      </Tooltip>
      <Tooltip
        title={
          <Box sx={{ textAlign: 'center' }}>
            {t('budgetMatrix.viewTransactions', {
              month: `${getMonthsFullName(budget.month)} ${budget.year}`,
            })}
          </Box>
        }
        placement="top"
        enterDelay={350}
      >
        <Button
          size="small"
          color="inherit"
          className="matrix-row-cell"
          onClick={() => actions.openTransactions(budget, category, isExpense)}
          sx={actualSx}
        >
          {formatCurrency.invoke(actual)}
        </Button>
      </Tooltip>
      <Typography
        variant="body2"
        textAlign="right"
        pr={1}
        color={balance < 0 ? 'error.main' : 'success.main'}
        display="flex"
        alignItems="center"
        justifyContent="flex-end"
        minHeight={32}
        className="matrix-row-cell"
        sx={balanceSx}
      >
        {formatCurrency.invoke(balance)}
      </Typography>
    </Box>
  );
}

export default memo(BudgetMatrixCell);
