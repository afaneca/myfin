import { Search } from '@mui/icons-material';
import {
  Box,
  IconButton,
  InputAdornment,
  Popover,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorGradient } from '../../consts';
import {
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
} from '../../services/category/categoryIcons.tsx';
import type { Goal } from '../../services/goal/goalServices.ts';
import { cssGradients } from '../../utils/gradientUtils.ts';

export const DEFAULT_GOAL_ICON_KEY = 'goal';

// Same list and order as the API, so a goal with no saved colour looks the same everywhere.
const GOAL_AUTO_COLOR_GRADIENTS = [
  ColorGradient.BlueColor,
  ColorGradient.TealColor,
  ColorGradient.PinkColor,
  ColorGradient.OrangeColor,
  ColorGradient.GreenColor,
  ColorGradient.CoralColor,
  ColorGradient.AquaColor,
  ColorGradient.YellowColor,
];

export const GOAL_COLOR_OPTIONS = Object.values(ColorGradient).filter(
  (color) => color !== ColorGradient.None,
);

export const GOAL_ICON_OPTIONS = [
  { key: DEFAULT_GOAL_ICON_KEY, label: 'Goal' },
  ...CATEGORY_ICON_OPTIONS.filter((option) => option.key !== 'category'),
];

export const getGoalIconKey = (goal?: Pick<Goal, 'icon_key'>) =>
  goal?.icon_key || DEFAULT_GOAL_ICON_KEY;

export const getGoalColorGradient = (
  goal: Pick<Goal, 'goal_id' | 'color_gradient'>,
) =>
  goal.color_gradient ||
  GOAL_AUTO_COLOR_GRADIENTS[
    Number(BigInt(goal.goal_id) % BigInt(GOAL_AUTO_COLOR_GRADIENTS.length))
  ];

/** One CSS colour for a colour key: the colour itself, or the middle of a gradient. */
export const getGoalTint = (colorGradient: string | null | undefined) => {
  const css = cssGradients[colorGradient as ColorGradient] ?? '';
  const stops = css.match(/#[0-9a-f]{6}/gi) ?? [];
  if (stops.length === 0) return cssGradients[ColorGradient.BlueColor];
  if (stops.length === 1) return stops[0];
  return `color-mix(in srgb, ${stops[0]} 50%, ${stops[stops.length - 1]})`;
};

/** Colours for a goal's tile and badge, readable in light and dark mode. */
export const useGoalColors = (colorGradient: string | null | undefined) => {
  const theme = useTheme();
  const tint = getGoalTint(colorGradient);
  const paper = theme.palette.background.paper;
  const isDark = theme.palette.mode === 'dark';

  return {
    tint,
    surface: `color-mix(in srgb, ${tint} ${isDark ? 22 : 16}%, ${paper})`,
    fill: `color-mix(in srgb, ${tint} ${isDark ? 40 : 30}%, ${paper})`,
    ink: `color-mix(in srgb, ${tint} ${isDark ? 55 : 45}%, ${theme.palette.text.primary})`,
    badge: `color-mix(in srgb, ${paper} 75%, transparent)`,
    line: `color-mix(in srgb, ${tint} 30%, transparent)`,
  };
};

type PickerProps = {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  iconKey: string;
  colorGradient: string;
  onIconChange: (iconKey: string) => void;
  onColorChange: (colorGradient: string) => void;
};

export const GoalAppearancePicker = ({
  anchorEl,
  onClose,
  iconKey,
  colorGradient,
  onIconChange,
  onColorChange,
}: PickerProps) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const selectedTint = getGoalTint(colorGradient);

  const icons = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return GOAL_ICON_OPTIONS;
    return GOAL_ICON_OPTIONS.filter(
      (option) =>
        option.label.toLowerCase().includes(search) ||
        option.key.replaceAll('_', ' ').includes(search),
    );
  }, [query]);

  return (
    <Popover
      open={anchorEl !== null}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      slotProps={{
        paper: { sx: { width: 380, maxWidth: 'calc(100vw - 32px)', p: 2 } },
      }}
    >
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        {t('goals.colour')}
      </Typography>
      <Box
        role="radiogroup"
        aria-label={t('goals.colour')}
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(30px, 1fr))',
          gap: 1,
          mb: 2,
        }}
      >
        {GOAL_COLOR_OPTIONS.map((color) => {
          const isSelected = color === colorGradient;
          return (
            <Box
              key={color}
              component="button"
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={color.replace(/-(gradient|color)$/, '')}
              onClick={() => onColorChange(color)}
              sx={{
                width: 30,
                height: 30,
                p: 0,
                border: 'none',
                borderRadius: '50%',
                cursor: 'pointer',
                justifySelf: 'center',
                background: cssGradients[color],
                outline: isSelected
                  ? `3px solid ${theme.palette.primary.main}`
                  : 'none',
                outlineOffset: 2,
                '&:focus-visible': {
                  outline: `3px solid ${theme.palette.primary.main}`,
                },
              }}
            />
          );
        })}
      </Box>

      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        {t('goals.icon')}
      </Typography>
      <TextField
        size="small"
        fullWidth
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('goals.searchIcons')}
        sx={{ mb: 1 }}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <Search fontSize="small" />
              </InputAdornment>
            ),
          },
        }}
      />
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(8, 1fr)',
          gap: 0.5,
          maxHeight: 184,
          overflowY: 'auto',
        }}
      >
        {icons.map((option) => {
          const isSelected = option.key === iconKey;
          return (
            <Tooltip key={option.key} title={option.label}>
              <IconButton
                size="small"
                aria-label={option.label}
                aria-pressed={isSelected}
                onClick={() => onIconChange(option.key)}
                sx={
                  isSelected
                    ? {
                        bgcolor: `color-mix(in srgb, ${selectedTint} 30%, transparent)`,
                        '&:hover': {
                          bgcolor: `color-mix(in srgb, ${selectedTint} 40%, transparent)`,
                        },
                      }
                    : undefined
                }
              >
                <CategoryIcon iconKey={option.key} fontSize="small" />
              </IconButton>
            </Tooltip>
          );
        })}
        {icons.length === 0 && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ gridColumn: '1 / -1', py: 1, textAlign: 'center' }}
          >
            {t('goals.noIconsFound')}
          </Typography>
        )}
      </Box>
    </Popover>
  );
};

/** Goals in the order they get money: higher priority first, the older goal first on a tie. */
export const compareGoalFundingOrder = (
  first: Pick<Goal, 'priority' | 'goal_id'>,
  second: Pick<Goal, 'priority' | 'goal_id'>,
) => {
  if (first.priority !== second.priority)
    return second.priority - first.priority;
  return Number(BigInt(first.goal_id) - BigInt(second.goal_id));
};

/** Position (1, 2, 3...) of every goal that isn't archived, by funding order. */
export const getGoalPositions = (goals: Goal[]) =>
  new Map(
    goals
      .filter((goal) => !goal.is_archived)
      .sort(compareGoalFundingOrder)
      .map((goal, index) => [String(goal.goal_id), index + 1]),
  );
