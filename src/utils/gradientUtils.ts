import { ColorGradient } from '../consts';

export function createCssGradientObject(
  color1: string,
  color2: string,
  angle: string = '90deg',
): string {
  return `linear-gradient(${angle}, ${color1}, ${color2})`;
}

type PaletteId = Exclude<ColorGradient, ColorGradient.None>;

export const paletteStops: Record<PaletteId, [string, string?]> = {
  [ColorGradient.Red]: ['#e77881', '#d7829e'],
  [ColorGradient.Blue]: ['#4e9ad0', '#51b9c9'],
  [ColorGradient.Green]: ['#4eba92', '#40ac9e'],
  [ColorGradient.Orange]: ['#efa052', '#e9bc67'],
  [ColorGradient.DarkGray]: ['#465363', '#596578'],
  [ColorGradient.LightGray]: ['#a5afbb', '#c2cad2'],
  [ColorGradient.Purple]: ['#996bc1', '#b382c9'],
  [ColorGradient.Pink]: ['#db70a0', '#e88ab0'],
  [ColorGradient.DarkBlue]: ['#354a86', '#4962a0'],
  [ColorGradient.Brown]: ['#714f44', '#87604e'],
  [ColorGradient.LightGreen]: ['#98ca87', '#75b78f'],
  [ColorGradient.DarkRed]: ['#923e4a', '#a74949'],
  [ColorGradient.Yellow]: ['#e8c85b', '#f1db83'],
  [ColorGradient.Roseanna]: ['#eca1af', '#f2ba9d'],
  [ColorGradient.Mauve]: ['#624968', '#805778'],
  [ColorGradient.Lush]: ['#79b654', '#a7ce6a'],
  [ColorGradient.PaleWood]: ['#e7cda7', '#cfa977'],
  [ColorGradient.Aubergine]: ['#943e74', '#713962'],
  [ColorGradient.OrangeCoral]: ['#f59b73', '#e57970'],
  [ColorGradient.Decent]: ['#69b2be', '#a4d3d9'],
  [ColorGradient.Dusk]: ['#40546a', '#576b82'],
  [ColorGradient.Dull]: ['#b5c5d9', '#94a9c2'],
  [ColorGradient.BlueColor]: ['#92bedb'],
  [ColorGradient.GreenColor]: ['#81bf81'],
  [ColorGradient.TealColor]: ['#54bbaa'],
  [ColorGradient.CoralColor]: ['#ed8875'],
  [ColorGradient.YellowColor]: ['#e7d371'],
  [ColorGradient.OrangeColor]: ['#e6a650'],
  [ColorGradient.AquaColor]: ['#8ad6cb'],
  [ColorGradient.PaleColor]: ['#e1bb98'],
  [ColorGradient.BrownColor]: ['#bc937e'],
  [ColorGradient.PinkColor]: ['#ca8abb'],
  [ColorGradient.RedColor]: ['#e67583'],
};

export const cssGradients = {
  ...Object.fromEntries(
    Object.entries(paletteStops).map(([id, [start, end]]) => [
      id,
      end ? createCssGradientObject(start, end, '45deg') : start,
    ]),
  ),
  [ColorGradient.None]: 'transparent',
} as Record<ColorGradient, string>;

const getRelativeLuminance = (hexColor: string) => {
  const channels = [0, 2, 4].map((offset) =>
    Number.parseInt(hexColor.slice(offset, offset + 2), 16) / 255,
  );
  const linearChannels = channels.map((channel) =>
    channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4,
  );

  return (
    linearChannels[0] * 0.2126 +
    linearChannels[1] * 0.7152 +
    linearChannels[2] * 0.0722
  );
};

export const getContrastingTextColor = (background: string) => {
  const colors = background.match(/#[0-9a-f]{6}/gi)?.map((color) =>
    getRelativeLuminance(color.slice(1)),
  );
  if (!colors?.length) return '#1f2937';

  const darkTextLuminance = getRelativeLuminance('1f2937');
  const getContrastRatio = (backgroundLuminance: number, textLuminance: number) =>
    (Math.max(backgroundLuminance, textLuminance) + 0.05) /
    (Math.min(backgroundLuminance, textLuminance) + 0.05);

  const darkContrast = Math.min(
    ...colors.map((color) => getContrastRatio(color, darkTextLuminance)),
  );
  const lightContrast = Math.min(
    ...colors.map((color) => getContrastRatio(color, 1)),
  );

  return darkContrast >= lightContrast ? '#1f2937' : '#fff';
};
