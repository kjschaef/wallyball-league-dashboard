"use client";

import { useState, useEffect } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceArea,
  ResponsiveContainer
} from 'recharts';
import { format, parseISO } from 'date-fns';
import { X } from 'lucide-react';
import { PerformanceControls } from './PerformanceControls';
import { formatTooltip } from '../lib/tooltip';
import { filterStandingsPlayers } from '../lib/playerFiltering';
import type { StandingsQualification } from '../lib/types';

const COLORS = [
  "#1D4ED8", // Wallyball Royal Blue
  "#D97706", // Maple Amber
  "#15803D", // Court Emerald
  "#DC2626", // Varsity Crimson
  "#191D23", // Scoreboard Charcoal
  "#0891B2", // Deep Cyan
  "#7C3AED", // Royal Violet
  "#B45309", // Burnt Ochre
  "#0F766E", // Pine Teal
  "#BE185D", // Berry Red
  "#4338CA", // Cobalt Indigo
  "#4D7C0F", // Olive Moss
];

interface PerformanceTrendProps {
  isExporting?: boolean;
  season?: string;
  showAllPlayers?: boolean;
  onSeasonChange?: (season: string | undefined) => void;
  onShowAllPlayersChange?: (showAll: boolean) => void;
  focusedPlayerId?: number | null;
  onClearFocus?: () => void;
}

interface PlayerStats {
  id: number;
  name: string;
  record: {
    wins: number;
    losses: number;
    totalGames: number;
  };
  winPercentage: number;
  actualWinPercentage?: number;
  qualification?: StandingsQualification;
}

export function PerformanceTrend({
  isExporting: _isExporting = false,
  season: initialSeason,
  showAllPlayers = false,
  onSeasonChange,
  onShowAllPlayersChange,
  focusedPlayerId = null,
  onClearFocus,
}: PerformanceTrendProps) {
  const [metric, setMetric] = useState<'winPercentage' | 'elo'>('winPercentage');
  const [playerStats, setPlayerStats] = useState<PlayerStats[]>([]);
  const [chartData, setChartData] = useState<Array<{ date: string; [key: string]: unknown }>>([]);
  const [trendsData, setTrendsData] = useState<any[]>([]);
  const [dateRange, setDateRange] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [season, setSeason] = useState<string | undefined>(initialSeason);
  const [compare, setCompare] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [zoomRange, setZoomRange] = useState<{ start: string; end: string } | null>(null);
  const [dragSelection, setDragSelection] = useState<{ start: string | null; end: string | null }>({
    start: null,
    end: null,
  });
  const [shouldAnimateLines, setShouldAnimateLines] = useState(true);

  const resetZoom = () => {
    setShouldAnimateLines(true);
    setZoomRange(null);
    setDragSelection({ start: null, end: null });
  };

  const getDateIndex = (date: string) => chartData.findIndex((point) => point.date === date);

  const visibleChartData = (() => {
    if (!zoomRange) return chartData;

    const startIndex = getDateIndex(zoomRange.start);
    const endIndex = getDateIndex(zoomRange.end);

    if (startIndex === -1 || endIndex === -1) {
      return chartData;
    }

    const [left, right] = startIndex < endIndex ? [startIndex, endIndex] : [endIndex, startIndex];
    return chartData.slice(left, right + 1);
  })();

  const yAxisDomain = (() => {
    const values = visibleChartData.flatMap((point) =>
      playerStats
        .map((player) => point[player.name])
        .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
    );

    if (values.length === 0) {
      return metric === 'winPercentage' ? [0, 100] : [1400, 1600];
    }

    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);

    if (metric === 'winPercentage') {
      const padding = Math.max(2, (maxValue - minValue) * 0.1 || 5);
      return [
        Math.max(0, Math.floor((minValue - padding) * 10) / 10),
        Math.min(100, Math.ceil((maxValue + padding) * 10) / 10),
      ];
    }

    const padding = 25;
    return [
      Math.max(1000, Math.floor((minValue - padding) / 25) * 25),
      Math.ceil((maxValue + padding) / 25) * 25,
    ];
  })();

  const handleChartMouseDown = (state: { activeLabel?: string }) => {
    if (!state.activeLabel) return;

    setShouldAnimateLines(false);
    setDragSelection({
      start: state.activeLabel,
      end: state.activeLabel,
    });
  };

  const handleChartMouseMove = (state: { activeLabel?: string }) => {
    if (!dragSelection.start || !state.activeLabel) return;

    setDragSelection((current) => (
      current.start
        ? { ...current, end: state.activeLabel ?? current.end }
        : current
    ));
  };

  const handleChartMouseUp = () => {
    if (!dragSelection.start || !dragSelection.end) {
      setDragSelection({ start: null, end: null });
      return;
    }

    const startIndex = getDateIndex(dragSelection.start);
    const endIndex = getDateIndex(dragSelection.end);

    if (startIndex === -1 || endIndex === -1 || startIndex === endIndex) {
      setDragSelection({ start: null, end: null });
      return;
    }

    const [left, right] = startIndex < endIndex ? [startIndex, endIndex] : [endIndex, startIndex];
    setShouldAnimateLines(true);
    setZoomRange({
      start: chartData[left].date,
      end: chartData[right].date,
    });
    setDragSelection({ start: null, end: null });
  };

  useEffect(() => {
    setSeason(initialSeason);
  }, [initialSeason]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setError(null);
        const seasonParam = season ? `season=${season}` : '';
        const [statsResponse, trendsResponse] = await Promise.all([
          fetch(`/api/player-stats${seasonParam ? `?${seasonParam}` : ''}`),
          fetch(`/api/player-trends${seasonParam ? `?${seasonParam}` : ''}`)
        ]);

        if (!statsResponse.ok || !trendsResponse.ok) {
          throw new Error('Failed to fetch data');
        }

        let statsData = await statsResponse.json();
        if (!Array.isArray(statsData)) {
          statsData = [];
        }
        statsData = filterStandingsPlayers(statsData, showAllPlayers).players;
        const trendsDataResponse = await trendsResponse.json();

        setPlayerStats(statsData);
        setTrendsData(trendsDataResponse);

        if (Array.isArray(trendsDataResponse) && trendsDataResponse.length > 0) {
          const allDates = new Set<string>();
          let lastLoggedGameDate: string | null = null;

          trendsDataResponse.forEach((playerTrend: any) => {
            if (playerTrend.dailyStats) {
              const dates = Object.keys(playerTrend.dailyStats).sort();
              let prevTotalGames = -1;

              dates.forEach(date => {
                const stats = playerTrend.dailyStats[date];
                allDates.add(date);

                const totalGames = typeof stats.totalGames === 'number' ? stats.totalGames : NaN;
                if (prevTotalGames >= 0 && !isNaN(totalGames) && totalGames > prevTotalGames) {
                  if (!lastLoggedGameDate || date > lastLoggedGameDate) lastLoggedGameDate = date;
                }
                prevTotalGames = isNaN(totalGames) ? prevTotalGames : totalGames;
              });
            }
          });

          const sortedDates = Array.from(allDates).sort();
          let currentDateRange = sortedDates;

          if (season === 'current' && lastLoggedGameDate) {
            currentDateRange = sortedDates.filter(d => d <= lastLoggedGameDate!);
            if (!currentDateRange.includes(lastLoggedGameDate!)) currentDateRange.push(lastLoggedGameDate!);
            currentDateRange = Array.from(new Set(currentDateRange)).sort();
          }
          setDateRange(currentDateRange);

          const isHistoricalSeason = season && season !== 'current' && season !== 'lifetime';

          const newChartData = currentDateRange.map((date, index) => {
            const dataPoint: any = { date };
            const isLatestDate = index === currentDateRange.length - 1;

            trendsDataResponse.forEach((playerTrend: any) => {
              if (!statsData.find((p: any) => p.name === playerTrend.name)) return;
              if (playerTrend.dailyStats) {
                const stats = playerTrend.dailyStats[date];

                if (stats) {
                  const valueForMetric = metric === 'winPercentage' ? stats.winPercentage : stats[metric];

                  if (isLatestDate && metric === 'winPercentage' && !isHistoricalSeason) {
                    const currentPlayer = statsData.find((p: any) => p.name === playerTrend.name);
                    const totalsMatch = currentPlayer?.record?.totalGames === stats.totalGames;
                    dataPoint[playerTrend.name] = currentPlayer && totalsMatch ? currentPlayer.winPercentage : valueForMetric;
                  } else {
                    dataPoint[playerTrend.name] = valueForMetric;
                  }
                } else {
                  const previousDates = sortedDates.filter(d => d < date);
                  let lastKnownValue = null;
                  for (let i = previousDates.length - 1; i >= 0; i--) {
                    const prevStats = playerTrend.dailyStats[previousDates[i]];
                    if (prevStats) {
                      lastKnownValue = prevStats[metric];
                      break;
                    }
                  }
                  if (lastKnownValue !== null) {
                    dataPoint[playerTrend.name] = lastKnownValue;
                  }
                }
              }
            });

            return dataPoint;
          });

          setChartData(newChartData);
          setShouldAnimateLines(true);
          setZoomRange(null);
          setDragSelection({ start: null, end: null });
        }
      } catch (err) {
        console.error('Error fetching data:', err);
        setError('Failed to load performance data. Please try refreshing the page.');
        setPlayerStats([]);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [metric, season, showAllPlayers]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-12 bg-[#F1ECE1] rounded-md animate-pulse" />
        <div className="h-[360px] flex items-center justify-center bg-[#FAF7F2] rounded-lg border border-dashed border-[#191D23]/25 text-sm font-medium text-[#525866]">
          Loading performance trend...
        </div>
      </div>
    );
  }

  const effectiveCompare = compare.length > 0 ? compare : (focusedPlayerId !== null ? [focusedPlayerId] : []);
  const focusedPlayerName = focusedPlayerId !== null
    ? playerStats.find((p) => p.id === focusedPlayerId)?.name
    : null;

  return (
    <div className="space-y-4">
      <PerformanceControls
        season={season}
        metric={metric}
        compare={compare}
        showAllPlayers={showAllPlayers}
        onChange={(opts) => {
          if (opts.season !== undefined) {
            const newSeason = opts.season as string | undefined;
            setSeason(newSeason);
            if (onSeasonChange) onSeasonChange(newSeason);
          }
          if (opts.metric !== undefined) setMetric(opts.metric);
          if (opts.compare !== undefined) setCompare(opts.compare);
          if (opts.showAllPlayers !== undefined) {
            if (onShowAllPlayersChange) onShowAllPlayersChange(opts.showAllPlayers);
          }
          if (opts.action === 'reset') {
            setMetric('winPercentage');
            setCompare([]);
            setSeason(undefined);
            if (onShowAllPlayersChange) onShowAllPlayersChange(false);
            if (onClearFocus) onClearFocus();
          }
        }}
      />

      {error ? (
        <div className="bg-red-50 border-[1.5px] border-red-700 text-red-900 px-4 py-3 rounded-md text-sm" role="alert">
          <strong className="font-bold">Error: </strong>
          <span>{error}</span>
        </div>
      ) : (
        <div className="w-full space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525866]">
            <span>Drag across dates to zoom, or click a player row below to isolate their trend line.</span>
            <div className="flex items-center gap-2">
              {focusedPlayerId !== null && compare.length === 0 && onClearFocus && (
                <button
                  type="button"
                  onClick={onClearFocus}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-bold bg-[#191D23] text-[#F59E0B] hover:bg-[#191D23]/90 transition-colors"
                >
                  <span>{focusedPlayerName ? `Focused: ${focusedPlayerName}` : 'Clear focus'}</span>
                  <X className="w-3 h-3" />
                  <span className="sr-only">Clear focus</span>
                </button>
              )}
              {zoomRange && (
                <button
                  type="button"
                  onClick={resetZoom}
                  className="rounded border-[1.5px] border-[#191D23] bg-[#FAF7F2] px-2.5 py-1 text-xs font-bold text-[#191D23] transition hover:bg-[#F1ECE1]"
                >
                  Reset zoom
                </button>
              )}
            </div>
          </div>
          <div className="h-[420px] w-full pb-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={visibleChartData}
                margin={{ top: 10, right: 20, left: 0, bottom: 20 }}
                onMouseDown={handleChartMouseDown}
                onMouseMove={handleChartMouseMove}
                onMouseUp={handleChartMouseUp}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DEC9" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: '#525866', fontSize: 12 }}
                  axisLine={{ stroke: '#191D23', strokeOpacity: 0.25 }}
                  tickFormatter={(date) => {
                    try {
                      return format(parseISO(date), "MMM d");
                    } catch {
                      return date;
                    }
                  }}
                />
                <YAxis
                  domain={yAxisDomain}
                  tick={{ fill: '#525866', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => metric === 'winPercentage' ? `${Math.round(value)}%` : `${Math.round(value)}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#191D23',
                    border: '1.5px solid #191D23',
                    borderRadius: '8px',
                    color: '#FAF7F2',
                    boxShadow: '3px 3px 0 #1D4ED8',
                    fontSize: '12px',
                  }}
                  labelStyle={{ color: '#F59E0B', fontWeight: 700, marginBottom: '4px' }}
                  labelFormatter={(date) => {
                    try {
                      return format(parseISO(date as string), "MMM d, yyyy");
                    } catch {
                      return date;
                    }
                  }}
                  formatter={(value: number, name: string, props: any) =>
                    formatTooltip(value, name, props, metric, trendsData, playerStats, dateRange)
                  }
                  itemSorter={(item) => -Number(item.value)}
                />
                <Legend wrapperStyle={{ paddingTop: '14px', paddingBottom: '8px', fontSize: '12px' }} />
                {dragSelection.start && dragSelection.end && (
                  <ReferenceArea
                    x1={dragSelection.start}
                    x2={dragSelection.end}
                    strokeOpacity={0.4}
                    fill="#1D4ED8"
                    fillOpacity={0.14}
                  />
                )}
                {playerStats.map((player, index) => {
                  const isCompared = effectiveCompare.length === 0 ? true : effectiveCompare.includes(player.id);
                  const strokeOpacity = effectiveCompare.length === 0 ? 0.9 : (isCompared ? 1 : 0.14);
                  const strokeWidth = isCompared ? (effectiveCompare.length > 0 ? 3.5 : 2.5) : 1.25;
                  return (
                    <Line
                      key={player.id}
                      type="monotone"
                      dataKey={player.name}
                      isAnimationActive={shouldAnimateLines}
                      stroke={COLORS[index % COLORS.length]}
                      strokeWidth={strokeWidth}
                      strokeOpacity={strokeOpacity}
                      activeDot={{ r: isCompared ? 6 : 0 }}
                      dot={false}
                      connectNulls={true}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
