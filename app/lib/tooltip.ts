export const TOOLTIP_FALLBACK_TEXT_COLOR = '#FAF7F2';
const MIN_TOOLTIP_LUMINANCE = 0.28;

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function parseHexColor(color: string): RgbColor | null {
  const trimmed = color.trim();
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (!match) return null;
  const raw = match[1];
  const hex =
    raw.length === 3
      ? raw
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : raw;
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  };
}

function toHex({ r, g, b }: RgbColor): string {
  const hex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
}

function rgbRelativeLuminance({ r, g, b }: RgbColor): number {
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** Compute WCAG 2.x relative luminance (0..1) for a 3- or 6-digit hex color. */
export function getRelativeLuminance(hex: string): number | null {
  const rgb = parseHexColor(hex);
  return rgb ? rgbRelativeLuminance(rgb) : null;
}

/**
 * Return a readable color for text rendered on the dark (#191D23) tooltip background.
 * - Missing, invalid, black, near-black, or dark achromatic colors map to #FAF7F2.
 * - Dark chromatic colors are lightened toward white while preserving hue.
 * - Already bright colors are returned normalized as #RRGGBB.
 */
export function getReadableTooltipColor(color?: string): string {
  if (!color) return TOOLTIP_FALLBACK_TEXT_COLOR;
  const rgb = parseHexColor(color);
  if (!rgb) return TOOLTIP_FALLBACK_TEXT_COLOR;

  const luminance = rgbRelativeLuminance(rgb);
  const maxChannel = Math.max(rgb.r, rgb.g, rgb.b);
  const minChannel = Math.min(rgb.r, rgb.g, rgb.b);
  const chroma = maxChannel - minChannel;

  if (luminance < 0.25 && (maxChannel < 60 || chroma < 24)) {
    return TOOLTIP_FALLBACK_TEXT_COLOR;
  }

  if (luminance >= MIN_TOOLTIP_LUMINANCE) {
    return toHex(rgb);
  }

  let lo = 0;
  let hi = 1;
  let best: RgbColor = { r: 255, g: 255, b: 255 };
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const candidate: RgbColor = {
      r: Math.round(rgb.r + (255 - rgb.r) * mid),
      g: Math.round(rgb.g + (255 - rgb.g) * mid),
      b: Math.round(rgb.b + (255 - rgb.b) * mid),
    };
    if (rgbRelativeLuminance(candidate) >= MIN_TOOLTIP_LUMINANCE) {
      best = candidate;
      hi = mid;
    } else {
      lo = mid;
    }
  }

  return toHex(best);
}

export function formatTooltip(
  value: number,
  name: string,
  _props: unknown,
  metric: string,
  _trendsData: unknown[],
  _playerStats: unknown[],
  _dateRange: string[]
) {
  const formattedValue = Number(value.toFixed(1));

  if (metric === 'winPercentage') {
    return [`${formattedValue}%`, name];
  }

  if (metric === 'elo') {
    return [`${Math.round(value)} Power Ranking`, name];
  }

  return [formattedValue, name];
}

export default formatTooltip;
