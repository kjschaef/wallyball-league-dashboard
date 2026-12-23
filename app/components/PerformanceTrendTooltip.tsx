"use client";

import { format, parseISO } from 'date-fns';
import { formatTooltip, getReadableTooltipColor } from '../lib/tooltip';

export interface TooltipPayloadItem {
  name?: string;
  value?: unknown;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

interface PerformanceTrendTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  metric: 'winPercentage' | 'elo';
  trendsData: unknown[];
  playerStats: unknown[];
  dateRange: string[];
}

export function PerformanceTrendTooltip({
  active,
  payload,
  label,
  metric,
  trendsData,
  playerStats,
  dateRange,
}: PerformanceTrendTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const numericItems = payload
    .filter((entry): entry is TooltipPayloadItem & { value: number } =>
      typeof entry.value === 'number' && Number.isFinite(entry.value)
    )
    .sort((a, b) => Number(b.value) - Number(a.value));

  if (numericItems.length === 0) {
    return null;
  }

  let formattedDate = label ?? '';
  if (label) {
    try {
      formattedDate = format(parseISO(label), 'MMM d, yyyy');
    } catch {
      formattedDate = label;
    }
  }

  return (
    <div
      data-testid="performance-trend-tooltip"
      className="bg-[#191D23] border-[1.5px] border-[#191D23] rounded-lg px-3 py-2 text-xs font-bold text-[#FAF7F2] shadow-[3px_3px_0_#1D4ED8]"
    >
      {formattedDate && (
        <div className="text-[#F59E0B] font-bold mb-1">{formattedDate}</div>
      )}
      <ul className="space-y-1">
        {numericItems.map((entry, idx) => {
          const rawName = String(entry.name ?? entry.dataKey ?? '');
          const [displayValue, displayName] = formatTooltip(
            entry.value,
            rawName,
            entry,
            metric,
            trendsData,
            playerStats,
            dateRange
          );
          const readableColor = getReadableTooltipColor(entry.color);
          return (
            <li
              key={`${rawName}-${idx}`}
              data-testid="tooltip-row"
              className="flex items-center gap-2 font-bold"
              style={{ color: readableColor }}
            >
              <span
                className="inline-block h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: readableColor }}
                aria-hidden="true"
              />
              <span>
                {displayName} : {displayValue}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
