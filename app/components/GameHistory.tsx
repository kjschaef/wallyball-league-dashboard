'use client';

import { useState } from 'react';
import { ChevronRight, Trash2 } from 'lucide-react';

export interface GameScore {
  gameNumber: number;
  teamOneScore: number;
  teamTwoScore: number;
}

export interface MatchHistoryItem {
  id: number;
  date: string;
  teamOnePlayers: string[];
  teamTwoPlayers: string[];
  teamOneGamesWon: number;
  teamTwoGamesWon: number;
  gameScores?: GameScore[];
  eloDetails?: {
    teamOnePreAvg: number;
    teamTwoPreAvg: number;
    teamOneDelta: number;
    teamTwoDelta: number;
    isUpset: boolean;
    expectedT1WinRate: number;
    hasScoredGames?: boolean;
    averageMarginMultiplier?: number;
    gameBreakdowns?: Array<{
      gameNumber: number;
      isScored: boolean;
      teamOneScore?: number;
      teamTwoScore?: number;
      margin: number;
      multiplier: number;
      t1Won: boolean;
    }>;
    teamOnePlayerDetails?: Array<{
      id: number;
      name?: string;
      preElo: number;
      kFactor: number;
      delta: number;
      careerGames: number;
      isProvisional: boolean;
    }>;
    teamTwoPlayerDetails?: Array<{
      id: number;
      name?: string;
      preElo: number;
      kFactor: number;
      delta: number;
      careerGames: number;
      isProvisional: boolean;
    }>;
  } | null;
}

interface GameHistoryProps {
  games: MatchHistoryItem[];
  showAdminActions?: boolean;
  onDeleteMatch?: (matchId: number) => void;
}

export function GameHistory({
  games,
  showAdminActions = false,
  onDeleteMatch,
}: GameHistoryProps) {
  const [expandedGameId, setExpandedGameId] = useState<number | null>(null);
  const [mathOpenIds, setMathOpenIds] = useState<Set<number>>(new Set());

  const toggleGameExpansion = (gameId: number) => {
    setExpandedGameId((prev) => (prev === gameId ? null : gameId));
  };

  const toggleMath = (gameId: number) => {
    setMathOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(gameId)) next.delete(gameId);
      else next.add(gameId);
      return next;
    });
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  };

  const formatTeamNames = (players: string[]) => {
    if (players.length === 0) return 'TBD';
    if (players.length === 1) return players[0];
    if (players.length === 2) return `${players[0]} & ${players[1]}`;
    return `${players.slice(0, -1).join(', ')} & ${players[players.length - 1]}`;
  };

  const getWinningTeam = (game: MatchHistoryItem) => {
    if (game.teamOneGamesWon > game.teamTwoGamesWon) return 'teamOne';
    if (game.teamTwoGamesWon > game.teamOneGamesWon) return 'teamTwo';
    return 'tie';
  };

  if (games.length === 0) {
    return (
      <div className="varsity-card-sm text-center py-10 px-4 text-[#525866] text-sm">
        No match results found with the current filters.
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {games.map((game) => {
        const winningTeam = getWinningTeam(game);
        const hasGameScores =
          (game.gameScores && game.gameScores.length > 0) ||
          !!game.eloDetails?.hasScoredGames;
        const elo = game.eloDetails;
        const isExpanded = expandedGameId === game.id;
        const isMathOpen = mathOpenIds.has(game.id);

        return (
          <div key={game.id} className="varsity-card-sm overflow-hidden">
            {/* Summary Row */}
            <div className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-3">
              <button
                type="button"
                className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
                onClick={() => toggleGameExpansion(game.id)}
                aria-expanded={isExpanded}
                title="View match details"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#525866]">
                    <span className="font-mono font-semibold">{formatDate(game.date)}</span>
                    {elo?.isUpset && (
                      <span
                        title="Upset victory: Lower-ranked team won this match"
                        className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-extrabold uppercase tracking-wide bg-[#FEF3C7] text-[#92400E] border border-[#191D23]"
                      >
                        Upset
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                    <span
                      className={
                        winningTeam === 'teamOne'
                          ? 'font-extrabold text-[#191D23]'
                          : 'font-medium text-[#525866]'
                      }
                    >
                      {formatTeamNames(game.teamOnePlayers)}
                    </span>
                    <span className="text-xs font-bold uppercase text-[#525866]/70">vs</span>
                    <span
                      className={
                        winningTeam === 'teamTwo'
                          ? 'font-extrabold text-[#191D23]'
                          : 'font-medium text-[#525866]'
                      }
                    >
                      {formatTeamNames(game.teamTwoPlayers)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
                  {hasGameScores && game.gameScores && game.gameScores.length > 0 && (
                    <span className="font-mono text-xs font-semibold text-[#525866] bg-[#F1ECE1] border border-[#191D23]/20 px-2 py-0.5 rounded">
                      {game.gameScores.map((gs) => `${gs.teamOneScore}-${gs.teamTwoScore}`).join(', ')}
                    </span>
                  )}

                  {/* Matte Charcoal Scoreboard Tile */}
                  <div className="inline-flex items-center gap-1.5 bg-[#191D23] text-white font-mono text-sm font-extrabold px-2.5 py-1 rounded-md border border-[#191D23]">
                    <span className={winningTeam === 'teamOne' ? 'text-[#F59E0B]' : 'text-slate-400'}>
                      {game.teamOneGamesWon}
                    </span>
                    <span className="text-slate-500">-</span>
                    <span className={winningTeam === 'teamTwo' ? 'text-[#F59E0B]' : 'text-slate-400'}>
                      {game.teamTwoGamesWon}
                    </span>
                  </div>

                  <span
                    className={`p-0.5 text-[#525866] transition-transform duration-200 ${
                      isExpanded ? 'rotate-90 text-[#191D23]' : ''
                    }`}
                    aria-hidden="true"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </div>
              </button>

              {showAdminActions && onDeleteMatch && (
                <button
                  type="button"
                  onClick={() => onDeleteMatch(game.id)}
                  className="p-2 rounded-md text-[#525866] hover:text-red-700 hover:bg-red-50 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                  title="Delete match"
                  aria-label="Delete match"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Expanded Box Score Details */}
            {isExpanded && (() => {
              const totalGames = game.teamOneGamesWon + game.teamTwoGamesWon;
              const t1Rate = elo ? (elo.expectedT1WinRate <= 1 ? elo.expectedT1WinRate : elo.expectedT1WinRate / 100) : 0.5;
              const t1Odds = Math.round(t1Rate * 100);
              const t2Odds = Math.max(0, Math.min(100, 100 - t1Odds));
              const isScored = hasGameScores && (elo?.hasScoredGames ?? true);
              const avgMultiplier = elo?.averageMarginMultiplier ?? (isScored ? 1.4 : 1.0);
              const t1ExpectedGames = Number((totalGames * t1Rate).toFixed(2));
              const t2ExpectedGames = Number((totalGames * (1 - t1Rate)).toFixed(2));
              const t1Diff = Number((game.teamOneGamesWon - t1ExpectedGames).toFixed(2));
              const t2Diff = Number((game.teamTwoGamesWon - t2ExpectedGames).toFixed(2));

              type RosterEntry = {
                name: string;
                kFactor?: number;
                delta?: number;
                isProvisional?: boolean;
              };

              const team1Players: RosterEntry[] =
                elo?.teamOnePlayerDetails && elo.teamOnePlayerDetails.length > 0
                  ? elo.teamOnePlayerDetails.map((pd, idx) => ({
                      name: game.teamOnePlayers[idx] || pd.name || `Player ${pd.id}`,
                      kFactor: pd.kFactor,
                      delta: pd.delta,
                      isProvisional: pd.isProvisional,
                    }))
                  : game.teamOnePlayers.map((name) => ({ name }));

              const team2Players: RosterEntry[] =
                elo?.teamTwoPlayerDetails && elo.teamTwoPlayerDetails.length > 0
                  ? elo.teamTwoPlayerDetails.map((pd, idx) => ({
                      name: game.teamTwoPlayers[idx] || pd.name || `Player ${pd.id}`,
                      kFactor: pd.kFactor,
                      delta: pd.delta,
                      isProvisional: pd.isProvisional,
                    }))
                  : game.teamTwoPlayers.map((name) => ({ name }));

              return (
                <div className="px-3.5 sm:px-4 pb-4 pt-3 border-t-[1.5px] border-[#191D23] bg-[#FAF7F2] space-y-3">
                  {/* Team Rosters & Rating Deltas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-white rounded-lg border border-[#191D23]/25 p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#525866] pb-1.5 border-b border-[#E5DEC9]">
                        <span>Team 1 {elo ? `· Avg ${elo.teamOnePreAvg}` : ''}</span>
                        {elo && (
                          <span className={`font-mono ${elo.teamOneDelta >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                            {elo.teamOneDelta > 0 ? `+${elo.teamOneDelta}` : elo.teamOneDelta} Elo
                          </span>
                        )}
                      </div>
                      {team1Players.map((player, idx) => (
                        <div key={idx} className="flex items-center justify-between text-sm py-0.5">
                          <span className="font-semibold text-[#191D23]">
                            {player.name}
                            {player.isProvisional && (
                              <span className="ml-1.5 text-[10px] font-mono font-bold bg-[#FEF3C7] text-[#92400E] px-1 py-0.5 rounded border border-[#191D23]/30">
                                PROV
                              </span>
                            )}
                          </span>
                          {typeof player.delta === 'number' && (
                            <span
                              className={`font-mono text-xs font-bold ${
                                player.delta > 0 ? 'text-[#15803D]' : player.delta < 0 ? 'text-[#DC2626]' : 'text-[#525866]'
                              }`}
                            >
                              {player.delta > 0 ? `+${player.delta}` : player.delta}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="bg-white rounded-lg border border-[#191D23]/25 p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#525866] pb-1.5 border-b border-[#E5DEC9]">
                        <span>Team 2 {elo ? `· Avg ${elo.teamTwoPreAvg}` : ''}</span>
                        {elo && (
                          <span className={`font-mono ${elo.teamTwoDelta >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                            {elo.teamTwoDelta > 0 ? `+${elo.teamTwoDelta}` : elo.teamTwoDelta} Elo
                          </span>
                        )}
                      </div>
                      {team2Players.map((player, idx) => (
                        <div key={idx} className="flex items-center justify-between text-sm py-0.5">
                          <span className="font-semibold text-[#191D23]">
                            {player.name}
                            {player.isProvisional && (
                              <span className="ml-1.5 text-[10px] font-mono font-bold bg-[#FEF3C7] text-[#92400E] px-1 py-0.5 rounded border border-[#191D23]/30">
                                PROV
                              </span>
                            )}
                          </span>
                          {typeof player.delta === 'number' && (
                            <span
                              className={`font-mono text-xs font-bold ${
                                player.delta > 0 ? 'text-[#15803D]' : player.delta < 0 ? 'text-[#DC2626]' : 'text-[#525866]'
                              }`}
                            >
                              {player.delta > 0 ? `+${player.delta}` : player.delta}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Individual Game Score Tiles */}
                  {hasGameScores && game.gameScores && game.gameScores.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                      {game.gameScores.map((gs) => {
                        const t1Wins = gs.teamOneScore > gs.teamTwoScore;
                        const margin = Math.abs(gs.teamOneScore - gs.teamTwoScore);
                        const mult = margin <= 1 ? 1.0 : Math.min(2.0, 1.0 + Math.log(margin) * 0.35);
                        return (
                          <div
                            key={gs.gameNumber}
                            className="bg-white rounded-lg border border-[#191D23]/25 p-2.5 text-center"
                          >
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#525866]">
                              Game {gs.gameNumber}
                            </div>
                            <div className="font-mono text-base font-extrabold mt-0.5">
                              <span className={t1Wins ? 'text-[#15803D]' : 'text-[#525866]'}>
                                {gs.teamOneScore}
                              </span>
                              <span className="text-[#525866] mx-1">–</span>
                              <span className={!t1Wins ? 'text-[#15803D]' : 'text-[#525866]'}>
                                {gs.teamTwoScore}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-[#525866] mt-0.5">
                              +{margin} pt · {mult.toFixed(2)}x
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="bg-white rounded-lg border border-[#191D23]/20 px-3 py-2 text-xs text-[#525866]">
                      Match recorded with game wins only (unscored · 1.0x baseline multiplier).
                    </div>
                  )}

                  {/* Progressive Disclosure: Elo Math Toggle */}
                  {elo && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-[#525866] font-medium">
                          Pre-match win odds:{' '}
                          <span className="font-mono font-bold text-[#191D23]">
                            {t1Odds}% vs {t2Odds}%
                          </span>
                          {' · '}MOV Multiplier:{' '}
                          <span className="font-mono font-bold text-[#191D23]">
                            {isScored ? `${avgMultiplier}x` : '1.0x'}
                          </span>
                        </span>
                        <button
                          type="button"
                          aria-expanded={isMathOpen}
                          onClick={() => toggleMath(game.id)}
                          className="font-bold text-[#1D4ED8] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
                        >
                          {isMathOpen ? 'Hide Elo math' : 'View Elo math'}
                        </button>
                      </div>

                      {isMathOpen && (
                        <div className="bg-white rounded-lg border border-[#191D23]/25 p-3 space-y-3 text-xs">
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="border-b border-[#E5DEC9] text-[11px] uppercase text-[#525866]">
                                  <th className="pb-1.5 font-bold">Team</th>
                                  <th className="pb-1.5 font-bold text-center">Odds</th>
                                  <th className="pb-1.5 font-bold text-center">Expected</th>
                                  <th className="pb-1.5 font-bold text-center">Actual</th>
                                  <th className="pb-1.5 font-bold text-right">Diff</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#F1ECE1] font-mono">
                                <tr>
                                  <td className="py-1.5 font-sans font-bold text-[#191D23]">Team 1</td>
                                  <td className="py-1.5 text-center">{t1Odds}%</td>
                                  <td className="py-1.5 text-center">{t1ExpectedGames}</td>
                                  <td className="py-1.5 text-center font-bold">{game.teamOneGamesWon}</td>
                                  <td className={`py-1.5 text-right font-bold ${t1Diff >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                                    {t1Diff >= 0 ? `+${t1Diff}` : t1Diff}
                                  </td>
                                </tr>
                                <tr>
                                  <td className="py-1.5 font-sans font-bold text-[#191D23]">Team 2</td>
                                  <td className="py-1.5 text-center">{t2Odds}%</td>
                                  <td className="py-1.5 text-center">{t2ExpectedGames}</td>
                                  <td className="py-1.5 text-center font-bold">{game.teamTwoGamesWon}</td>
                                  <td className={`py-1.5 text-right font-bold ${t2Diff >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                                    {t2Diff >= 0 ? `+${t2Diff}` : t2Diff}
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[11px]">
                            <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded p-2 text-[#191D23]">
                              <div className="font-sans font-bold text-[#525866] mb-0.5">Team 1 Formula</div>
                              Δ = K × ({game.teamOneGamesWon} − {t1ExpectedGames}) × {isScored ? avgMultiplier : '1.0'} ={' '}
                              <span className={elo.teamOneDelta >= 0 ? 'text-[#15803D] font-bold' : 'text-[#DC2626] font-bold'}>
                                {elo.teamOneDelta > 0 ? `+${elo.teamOneDelta}` : elo.teamOneDelta}
                              </span>
                            </div>
                            <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded p-2 text-[#191D23]">
                              <div className="font-sans font-bold text-[#525866] mb-0.5">Team 2 Formula</div>
                              Δ = K × ({game.teamTwoGamesWon} − {t2ExpectedGames}) × {isScored ? avgMultiplier : '1.0'} ={' '}
                              <span className={elo.teamTwoDelta >= 0 ? 'text-[#15803D] font-bold' : 'text-[#DC2626] font-bold'}>
                                {elo.teamTwoDelta > 0 ? `+${elo.teamTwoDelta}` : elo.teamTwoDelta}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        );
      })}
    </div>
  );
}