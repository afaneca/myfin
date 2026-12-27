import { PaletteOptions } from '@mui/material/styles';
import { LinearGradientDef } from '@nivo/core';
import { Theme as NivoTheme } from '@nivo/theming';
import { ColorGradient } from '../consts';
import { paletteStops } from './gradientUtils.ts';

export function generateNivoTheme(
  _mode: 'light' | 'dark',
  palette: PaletteOptions,
): Partial<NivoTheme> {
  return {
    text: {
      fontSize: 11,
      fill: palette.text?.primary || '',
      outlineWidth: 0,
      outlineColor: 'transparent',
      fontFamily: '',
      outlineOpacity: 1,
    },
    tooltip: {
      container: {
        background: palette.background?.paper || '#ffffff',
        color: palette.text?.primary || '#333333',
        fontSize: 12,
      },
      basic: {},
      chip: {},
      table: {},
      tableCell: {},
      tableCellValue: {},
    },
    grid: {
      line: {
        stroke: palette.background?.default,
        strokeWidth: 0.2,
      },
    },
  };
}

export const nivoGradients = Object.fromEntries(
  Object.entries(paletteStops).map(([id, [start, end = start]]) => [
    id,
    {
      id,
      type: 'linearGradient',
      colors: [
        { offset: 0, color: start },
        { offset: 100, color: end },
      ],
    } satisfies LinearGradientDef,
  ]),
);

export const generateDefsForGradients = () => {
  return Object.values(nivoGradients);
};

const getRandomColorGradient = (): string => {
  const gradients = Object.values(ColorGradient);
  return gradients[Math.floor(Math.random() * gradients.length)];
};

export const generateFillArrayForGradients = (
  defaultMatchId = getRandomColorGradient,
) => {
  return [
    ...Object.keys(nivoGradients).map((gradientId) => ({
      // @ts-expect-error 'd' could assume different structural identities
      match: (d) =>
        d.data.color === gradientId ||
        (d.data.data && d.data.data.color == gradientId),
      id: gradientId,
    })),
    {
      // catch-all
      match: () => true,
      id: defaultMatchId as () => string,
    },
  ];
};
