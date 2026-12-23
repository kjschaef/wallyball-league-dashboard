'use client';

import { useState, useEffect } from 'react';
import { MINIMUM_GAMES_THRESHOLD } from '../lib/constants';
import { formatMonthShort } from '../../lib/seasons';
import {
  filterStandingsPlayers,
  isPlayerQualified,
  type StandingsFilterResult,
} from '../lib/playerFiltering';
import type { StandingsQualification } from '../lib/types';

interface StandingPlayer {
  id: number;
  name: string;
  record: {
    wins: number;
    losses: number;
    totalGames: number;
  };
  winPercentage: number;
  isProvisional?: boolean;
  qualification?: StandingsQualification;
}

interface QuarterlyStandingsTableProps {
  season?: string;
  showAllPlayers?: boolean;
  focusedPlayerId?: number | null;
  onSelectPlayer?: (playerId: number) => void;
  onOpenDossier?: (playerId: number) => void;
}

const DEFAULT_FILTER_META: Omit<StandingsFilterResult<StandingPlayer>, 'players'> = {
  isFilteringQualifiedOnly: false,
  isFallbackActive: false,
  qualifiedCount: 0,
  monthlyRequirementApplies: false,
  requiredMonths: [],
  totalSeasonMonths: 0,
};

export function QuarterlyStandingsTable({
  season,
  showAllPlayers = false,
  focusedPlayerId = null,
  onSelectPlayer,
  onOpenDossier,
}: QuarterlyStandingsTableProps) {
  const [standings, setStandings] = useState<StandingPlayer[]>([]);
  const [filterMeta, setFilterMeta] = useState<Omit<StandingsFilterResult<StandingPlayer>, 'players'>>(
    DEFAULT_FILTER_META
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadStandings() {
      setLoading(true);
      try {
        const queryParams = new URLSearchParams();
        if (season) queryParams.set('season', season);
        const res = await fetch(`/api/player-stats?${queryParams.toString()}`);
        if (!res.ok) throw new Error('Failed to fetch season stats');
        const data: StandingPlayer[] = await res.json();

        const result = filterStandingsPlayers(data || [], showAllPlayers);
        const sorted = [...result.players].sort((a, b) => {
          if (b.winPercentage !== a.winPercentage) return b.winPercentage - a.winPercentage;
          return (b.record?.wins ?? 0) - (a.record?.wins ?? 0);
        });

        setStandings(sorted);
        setFilterMeta({
          isFilteringQualifiedOnly: result.isFilteringQualifiedOnly,
          isFallbackActive: result.isFallbackActive,
          qualifiedCount: result.qualifiedCount,
          monthlyRequirementApplies: result.monthlyRequirementApplies,
          requiredMonths: result.requiredMonths,
          totalSeasonMonths: result.totalSeasonMonths,
        });
      } catch (err) {
        console.error('Error loading quarterly standings:', err);
      } finally {
        setLoading(false);
      }
    }

    loadStandings();
  }, [season, showAllPlayers]);

  if (loading) {
    return (
      <div className="varsity-card p-5 space-y-3">
        <div className="h-6 w-48 bg-[#F1ECE1] rounded animate-pulse" />
        <div className="h-32 bg-[#FAF7F2] rounded-lg animate-pulse" />
      </div>
    );
  }

  return (
    <div className="varsity-card p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5DEC9]">
        <div>
          <h2 className="font-display text-lg font-extrabold tracking-tight text-[#191D23]">
            Season Standings
          </h2>
          <p className="text-xs text-[#525866]">
            Ranked by Win % · Qualify: {MINIMUM_GAMES_THRESHOLD}+ games
            {filterMeta.monthlyRequirementApplies ? ' & 1+ game/month' : ''}
            {onSelectPlayer ? ' · Click row to filter chart' : ''}
          </p>
        </div>
        <span className="text-xs font-mono font-bold px-2.5 py-1 bg-[#191D23] text-[#F59E0B] rounded-md shrink-0">
          {filterMeta.isFilteringQualifiedOnly
            ? `${standings.length} Qualified`
            : `${standings.length} Active Players`}
        </span>
      </div>

      {filterMeta.isFallbackActive && standings.length > 0 && (
        <div
          data-testid="standings-fallback-notice"
          className="bg-[#FAF7F2] border border-[#191D23]/25 rounded-md px-3 py-2 text-xs text-[#525866]"
        >
          {filterMeta.monthlyRequirementApplies
            ? `No players have qualified yet (${MINIMUM_GAMES_THRESHOLD}+ games & 1+ game per month). Showing all active players.`
            : `No players have reached ${MINIMUM_GAMES_THRESHOLD} games yet. Showing all active players.`}
        </div>
      )}

      {standings.length === 0 ? (
        <div className="text-center py-8 text-[#525866] text-sm">
          No match records found for this season.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b-[1.5px] border-[#191D23] text-xs font-bold text-[#525866] uppercase tracking-wider">
                <th className="py-2 px-2 text-center w-10">#</th>
                <th className="py-2 px-3">Player</th>
                <th className="py-2 px-3 text-right">Win %</th>
                <th className="py-2 px-3 text-center">Record</th>
                <th className="py-2 px-3 text-right">Games</th>
                {onOpenDossier && <th className="py-2 pl-2 text-right">Bio</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DEC9]">
              {standings.map((player, idx) => {
                const rank = idx + 1;
                const winRate = player.winPercentage;
                const isFocused = focusedPlayerId === player.id;
                const totalGames = player.record?.totalGames ?? 0;
                const qualification = player.qualification;
                const qualified = isPlayerQualified(player);
                const meetsGames = qualification
                  ? qualification.meetsGamesRequirement
                  : totalGames >= MINIMUM_GAMES_THRESHOLD;
                const monthlyApplies = qualification?.monthlyRequirementApplies ?? false;
                const meetsMonthly = qualification ? qualification.meetsMonthlyRequirement : true;
                const missingMonths = qualification?.missingMonths ?? [];
                const monthsPlayed = qualification?.monthsPlayed ?? [];
                const requiredMonths = qualification?.requiredMonths ?? [];
                const dimRow = showAllPlayers && filterMeta.qualifiedCount > 0 && !qualified;
                const winRateColor =
                  winRate >= 55 ? 'text-[#15803D]' :
                  winRate >= 45 ? 'text-[#191D23]' :
                  'text-[#DC2626]';

                return (
                  <tr
                    key={player.id}
                    onClick={onSelectPlayer ? () => onSelectPlayer(player.id) : undefined}
                    className={`transition-colors ${
                      onSelectPlayer ? 'cursor-pointer' : ''
                    } ${isFocused ? 'bg-[#F1ECE1]' : 'hover:bg-[#FAF7F2]'} ${
                      dimRow ? 'opacity-80' : ''
                    }`}
                  >
                    <td className="py-2.5 px-2 text-center font-mono text-xs font-bold">
                      {rank <= 3 ? (
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded text-xs font-extrabold border border-[#191D23] ${
                            rank === 1
                              ? 'bg-[#F59E0B] text-[#191D23]'
                              : rank === 2
                                ? 'bg-[#191D23] text-white'
                                : 'bg-[#F1ECE1] text-[#191D23]'
                          }`}
                        >
                          {rank}
                        </span>
                      ) : (
                        <span className="text-[#525866]">{rank}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`font-bold text-[#191D23] ${isFocused ? 'underline decoration-[#1D4ED8] decoration-2 underline-offset-2' : ''}`}>
                          {player.name}
                        </span>
                        {!filterMeta.isFilteringQualifiedOnly && (
                          qualified ? (
                            <span
                              data-testid="qualification-badge-qualified"
                              title={
                                monthlyApplies
                                  ? `Qualified: ${totalGames}/${MINIMUM_GAMES_THRESHOLD}+ games and played ${monthsPlayed.length}/${requiredMonths.length} required months`
                                  : `Qualified: ${totalGames}/${MINIMUM_GAMES_THRESHOLD}+ games`
                              }
                              className="bg-[#DCFCE7] text-[#15803D] border border-[#15803D]/30 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded"
                            >
                              Qualified
                            </span>
                          ) : (
                            <>
                              {!meetsGames && (
                                <span
                                  data-testid="qualification-badge-games"
                                  title={`Needs ${Math.max(0, MINIMUM_GAMES_THRESHOLD - totalGames)} more game${MINIMUM_GAMES_THRESHOLD - totalGames === 1 ? '' : 's'} to qualify (${totalGames}/${MINIMUM_GAMES_THRESHOLD})`}
                                  className="bg-[#FEF3C7] text-[#92400E] border border-[#191D23]/30 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded"
                                >
                                  {totalGames}/{MINIMUM_GAMES_THRESHOLD} G
                                </span>
                              )}
                              {monthlyApplies && !meetsMonthly && missingMonths.length > 0 && (
                                <span
                                  data-testid="qualification-badge-months"
                                  title={`Missing required month${missingMonths.length === 1 ? '' : 's'}: ${missingMonths.map(formatMonthShort).join(', ')} (${monthsPlayed.length}/${requiredMonths.length} played)`}
                                  className="bg-[#FEE2E2] text-[#991B1B] border border-[#DC2626]/30 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded"
                                >
                                  Missed {missingMonths.map(formatMonthShort).join(', ')}
                                </span>
                              )}
                            </>
                          )
                        )}
                      </div>
                    </td>
                    <td className={`py-2.5 px-3 text-right font-mono font-bold ${winRateColor}`}>
                      {winRate.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-xs">
                      <span className="text-[#15803D] font-bold">{player.record?.wins ?? 0}</span>
                      <span className="text-[#525866] mx-1">-</span>
                      <span className="text-[#DC2626] font-bold">{player.record?.losses ?? 0}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs font-semibold text-[#525866]">
                      {totalGames}
                    </td>
                    {onOpenDossier && (
                      <td className="py-2.5 pl-2 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenDossier(player.id);
                          }}
                          className="text-xs font-bold text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded px-1"
                        >
                          Bio
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
