'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { X, Trophy, TrendingUp, Calendar, Layers } from 'lucide-react';
import { getSkillTier, getExperienceLevel } from '../lib/elo';
import { useSeasonChampions } from '../hooks/useSeasonChampions';

interface DossierPlayer {
  id: number;
  name: string;
  yearsPlayed?: number;
  record?: {
    wins: number;
    losses: number;
    totalGames: number;
  };
  winPercentage: number;
  lastGameDate?: string | null;
  elo?: number;
  isProvisional?: boolean;
  careerGames?: number;
}

interface DossierMatch {
  id: number;
  date: string;
  teamOnePlayers: string[];
  teamTwoPlayers: string[];
  teamOneGamesWon: number;
  teamTwoGamesWon: number;
}

interface PlayerDossierDrawerProps {
  playerId: number | null;
  onClose: () => void;
  onHighlightPlayer: (playerId: number) => void;
}

export function PlayerDossierDrawer({
  playerId,
  onClose,
  onHighlightPlayer,
}: PlayerDossierDrawerProps) {
  const router = useRouter();
  const [player, setPlayer] = useState<DossierPlayer | null>(null);
  const [recentMatches, setRecentMatches] = useState<DossierMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const { data: winners = [] } = useSeasonChampions();

  useEffect(() => {
    if (playerId === null) return;

    let cancelled = false;
    setLoading(true);

    const loadDossier = async () => {
      try {
        const [statsRes, matchesRes] = await Promise.all([
          fetch('/api/player-stats?season=lifetime'),
          fetch('/api/matches?limit=50'),
        ]);

        let found: DossierPlayer | null = null;
        if (statsRes.ok) {
          const statsData: DossierPlayer[] = await statsRes.json();
          found = (statsData || []).find((p) => p.id === playerId) || null;
        }

        let playerMatches: DossierMatch[] = [];
        if (matchesRes.ok && found) {
          const matchesData: DossierMatch[] = await matchesRes.json();
          playerMatches = (matchesData || [])
            .filter(
              (m) =>
                m.teamOnePlayers?.includes(found!.name) ||
                m.teamTwoPlayers?.includes(found!.name)
            )
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            .slice(0, 5);
        }

        if (!cancelled) {
          setPlayer(found);
          setRecentMatches(playerMatches);
        }
      } catch (err) {
        console.error('Failed to load player dossier:', err);
        if (!cancelled) {
          setPlayer(null);
          setRecentMatches([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadDossier();
    return () => {
      cancelled = true;
    };
  }, [playerId]);

  useEffect(() => {
    if (playerId === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [playerId, onClose]);

  if (playerId === null) return null;

  const championshipCount = winners.filter(
    (w) => w.player && w.player.id === playerId && w.status === 'complete' && !w.isAnnual
  ).length;

  const elo = player?.elo ?? 1500;
  const careerGames = player?.careerGames ?? player?.record?.totalGames ?? 0;
  const tier = getSkillTier(elo, !!player?.isProvisional);
  const expLevel = getExperienceLevel(careerGames);

  const handleHighlightChart = () => {
    onHighlightPlayer(playerId);
    onClose();
    router.push('/');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Player dossier"
    >
      <button
        type="button"
        aria-label="Close player dossier backdrop"
        onClick={onClose}
        className="fixed inset-0 bg-[#191D23]/60 backdrop-blur-[1px] cursor-default"
      />
      <div className="relative z-10 w-full max-w-md h-full overflow-y-auto bg-[#FAF7F2] border-l-2 border-[#191D23] shadow-[-4px_0_0_#191D23] flex flex-col">
        {/* Matte Charcoal Header */}
        <div className="bg-[#191D23] text-[#FAF7F2] p-5 border-b-2 border-[#191D23] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-block px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-[#F59E0B] text-[#191D23] mb-2">
              Player Dossier
            </span>
            {loading ? (
              <div className="h-7 w-40 bg-white/15 rounded animate-pulse" />
            ) : (
              <>
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-white truncate">
                  {player?.name ?? 'Player Not Found'}
                </h2>
                {player && (
                  <p className="text-xs text-slate-300 mt-1 flex flex-wrap items-center gap-2">
                    <span>{tier.name}</span>
                    <span>·</span>
                    <span>{expLevel.name}</span>
                    {player.yearsPlayed !== undefined && (
                      <>
                        <span>·</span>
                        <span>{player.yearsPlayed}y active</span>
                      </>
                    )}
                  </p>
                )}
              </>
            )}
          </div>
          <div className="flex items-start gap-2 shrink-0">
            {!loading && player && (
              <div className="text-right pr-1">
                <div className="font-mono text-2xl font-extrabold text-[#F59E0B] leading-none">
                  {elo}
                </div>
                <div className="text-[11px] font-mono uppercase text-slate-400 mt-1">
                  Elo
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close player dossier"
              className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 flex-1">
          {loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="h-20 bg-[#F1ECE1] rounded-[10px] border border-[#191D23]/15 animate-pulse" />
                <div className="h-20 bg-[#F1ECE1] rounded-[10px] border border-[#191D23]/15 animate-pulse" />
                <div className="h-20 bg-[#F1ECE1] rounded-[10px] border border-[#191D23]/15 animate-pulse" />
              </div>
              <div className="h-32 bg-[#F1ECE1] rounded-[10px] border border-[#191D23]/15 animate-pulse" />
            </div>
          ) : !player ? (
            <div className="varsity-card p-6 text-center text-sm text-[#525866]">
              Could not load stats for this player.
            </div>
          ) : (
            <>
              {/* Hero Stat Tiles */}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="varsity-card-sm p-3">
                  <div className="font-mono text-lg font-extrabold text-[#15803D]">
                    {player.winPercentage.toFixed(1)}%
                  </div>
                  <div className="text-xs font-medium text-[#525866] mt-0.5">
                    Career Win %
                  </div>
                </div>
                <div className="varsity-card-sm p-3">
                  <div className="font-mono text-lg font-extrabold text-[#191D23]">
                    {player.record?.wins ?? 0}-{player.record?.losses ?? 0}
                  </div>
                  <div className="text-xs font-medium text-[#525866] mt-0.5">
                    Record
                  </div>
                </div>
                <div className="varsity-card-sm p-3">
                  <div className="font-mono text-lg font-extrabold text-[#191D23]">
                    {careerGames}
                  </div>
                  <div className="text-xs font-medium text-[#525866] mt-0.5">
                    Career G
                  </div>
                </div>
              </div>

              {/* Meta Card */}
              <div className="varsity-card-sm p-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[#525866] flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-[#D97706]" />
                    Season Titles
                  </span>
                  <span className="font-mono font-bold text-[#191D23]">
                    {championshipCount}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#191D23]/10">
                  <span className="text-[#525866] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#1D4ED8]" />
                    Experience
                  </span>
                  <span className="font-semibold text-[#191D23]">
                    {expLevel.name}
                    {player.isProvisional && (
                      <span className="ml-1.5 text-xs font-mono text-[#92400E] bg-[#FEF3C7] border border-[#191D23]/40 px-1.5 py-0.5 rounded">
                        {careerGames}/25
                      </span>
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#191D23]/10">
                  <span className="text-[#525866] flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#525866]" />
                    Last Played
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#191D23]">
                    {player.lastGameDate
                      ? new Date(player.lastGameDate).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })
                      : 'No matches yet'}
                  </span>
                </div>
              </div>

              {/* Recent Matches */}
              <div className="space-y-2.5">
                <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#191D23]">
                  Recent Matches
                </h3>
                {recentMatches.length === 0 ? (
                  <div className="p-4 rounded-[10px] border-[1.5px] border-dashed border-[#191D23]/30 bg-[#F1ECE1] text-center text-xs text-[#525866]">
                    No recent matches found for {player.name}.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {recentMatches.map((m) => {
                      const onTeamOne = m.teamOnePlayers.includes(player.name);
                      const won = onTeamOne
                        ? m.teamOneGamesWon > m.teamTwoGamesWon
                        : m.teamTwoGamesWon > m.teamOneGamesWon;
                      return (
                        <div
                          key={m.id}
                          className="varsity-card-sm p-3 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-[#525866] mb-0.5">
                              {new Date(m.date).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </div>
                            <div className="font-semibold text-[#191D23] truncate">
                              {m.teamOnePlayers.join(' & ')} vs {m.teamTwoPlayers.join(' & ')}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 font-mono font-bold px-2 py-1 rounded border border-[#191D23] ${
                              won
                                ? 'bg-[#191D23] text-[#4ADE80]'
                                : 'bg-[#F1ECE1] text-[#DC2626]'
                            }`}
                          >
                            {won ? 'W' : 'L'} {m.teamOneGamesWon}-{m.teamTwoGamesWon}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer CTA */}
        {!loading && player && (
          <div className="p-4 bg-white border-t-2 border-[#191D23]">
            <button
              type="button"
              onClick={handleHighlightChart}
              className="w-full py-2.5 px-4 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm varsity-btn flex items-center justify-center gap-2"
            >
              <TrendingUp className="w-4 h-4" />
              Highlight on Dashboard Chart
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
