'use client';

import { useState, useEffect } from 'react';
import { Info, TrendingUp } from 'lucide-react';
import {
  getSkillTier,
  computeWeeklyMovers,
  computePlayerRecentDeltas,
  PROVISIONAL_THRESHOLD,
} from '../lib/elo';
import { isPlayerActive } from '../lib/playerFiltering';
import { PowerRankingsExplainerModal } from './PowerRankingsExplainerModal';

export interface PowerRankingsPlayer {
  id: number;
  name: string;
  elo?: number;
  isProvisional?: boolean;
  careerGames?: number;
  winPercentage: number;
  lastGameDate?: string | null;
  isActive?: boolean;
}

interface WeeklyMoverInfo {
  id: number;
  name: string;
  delta: number;
  currentElo: number;
}

interface PowerRankingsProps {
  className?: string;
  focusedPlayerId?: number | null;
  onSelectPlayer?: (playerId: number) => void;
  onOpenDossier?: (playerId: number) => void;
}

export function PowerRankings({
  className = '',
  focusedPlayerId = null,
  onSelectPlayer,
  onOpenDossier,
}: PowerRankingsProps) {
  const [players, setPlayers] = useState<PowerRankingsPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [weeklyMover, setWeeklyMover] = useState<WeeklyMoverInfo | null>(null);
  const [periodLabel, setPeriodLabel] = useState('This Week');
  const [recentDeltas, setRecentDeltas] = useState<Map<number, number>>(new Map());
  const [isExplainerOpen, setIsExplainerOpen] = useState(false);

  useEffect(() => {
    async function loadData() {
      try {
        const statsRes = await fetch('/api/player-stats?season=lifetime');
        if (!statsRes.ok) throw new Error('Failed to load stats');
        const statsData: PowerRankingsPlayer[] = await statsRes.json();

        const activePlayers = (statsData || []).filter((p) =>
          isPlayerActive(p.lastGameDate, new Date(), p.isActive)
        );

        const sorted = activePlayers
          .map((p) => ({
            ...p,
            elo: p.elo ?? 1500,
          }))
          .sort((a, b) => (b.elo ?? 1500) - (a.elo ?? 1500));

        setPlayers(sorted);

        try {
          const matchesRes = await fetch('/api/matches?limit=100');
          if (matchesRes.ok) {
            const matches = await matchesRes.json();
            if (matches && matches.length > 0) {
              const movers = computeWeeklyMovers(sorted, matches);
              if (movers.biggestGainer) {
                setWeeklyMover(movers.biggestGainer);
                setPeriodLabel(movers.periodLabel);
              } else {
                setWeeklyMover(null);
              }

              const deltas = computePlayerRecentDeltas(sorted, matches);
              setRecentDeltas(deltas);
            }
          }
        } catch {
          // Ignore mover errors gracefully
        }
      } catch (err) {
        console.error('Error loading power rankings:', err);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  if (loading) {
    return (
      <div className={`varsity-card p-5 space-y-4 ${className}`}>
        <div className="h-6 w-44 bg-[#F1ECE1] rounded animate-pulse" />
        <div className="h-48 bg-[#191D23]/90 rounded-lg animate-pulse" />
        <div className="space-y-2">
          <div className="h-10 bg-[#FAF7F2] rounded animate-pulse" />
          <div className="h-10 bg-[#FAF7F2] rounded animate-pulse" />
        </div>
      </div>
    );
  }

  const top3 = players.slice(0, 3);
  const remaining = players.slice(3);

  return (
    <>
      <div className={`varsity-card p-4 sm:p-5 flex flex-col justify-between gap-4 min-h-0 ${className}`}>
        {/* Top Section */}
        <div className="space-y-3.5 shrink-0">
          {/* Header */}
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-extrabold tracking-tight text-[#191D23]">
                League Power Rankings
              </h2>
              <p className="text-xs text-[#525866]">
                All-Time Opponent-Adjusted Power Rankings &amp; Tiers
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsExplainerOpen(true)}
              className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-[#1D4ED8] bg-[#FAF7F2] hover:bg-[#F1ECE1] px-2.5 py-1.5 rounded-md border-[1.5px] border-[#191D23] transition-colors cursor-pointer"
              title="Learn how Power Rankings, scored vs unscored games, and skill tiers work"
            >
              <Info className="w-3.5 h-3.5" />
              <span>How it works</span>
            </button>
          </div>

          {/* Matte Charcoal Wall Scoreboard Top 3 Podium */}
          <div className="scoreboard-panel p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 pb-1.5 border-b border-white/15">
              <span>Top 3 Leaders</span>
              <span className="font-mono">Elo Rating</span>
            </div>

            {top3.map((player, idx) => {
              const rank = idx + 1;
              const elo = player.elo ?? 1500;
              const tier = getSkillTier(elo, !!player.isProvisional);
              const delta = recentDeltas.get(player.id);
              const isFocused = focusedPlayerId === player.id;

              const identityContent = (
                <>
                  <span
                    className={`w-7 h-7 rounded flex items-center justify-center font-mono text-xs font-extrabold shrink-0 ${
                      rank === 1
                        ? 'bg-[#F59E0B] text-[#191D23]'
                        : rank === 2
                          ? 'bg-slate-300 text-[#191D23]'
                          : 'bg-[#B45309] text-white'
                    }`}
                  >
                    #{rank}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-white text-sm truncate">
                        {player.name}
                      </span>
                      {player.isProvisional && (
                        <span
                          title={`Provisional Rating: ${player.careerGames ?? 0} of ${PROVISIONAL_THRESHOLD} calibration games played.`}
                          className="text-[10px] font-mono bg-[#F59E0B]/20 text-[#F59E0B] font-bold px-1.5 py-0.5 rounded border border-[#F59E0B]/40 cursor-help"
                        >
                          PROV ({player.careerGames ?? 0}/{PROVISIONAL_THRESHOLD})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                      <span>{tier.name.replace(' Tier', '')}</span>
                      {delta !== undefined && (
                        <span
                          title={`Changed by ${delta > 0 ? `+${delta}` : delta} on last match session`}
                          className={`font-mono font-bold ${
                            delta > 0 ? 'text-[#4ADE80]' : 'text-[#F87171]'
                          }`}
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </span>
                      )}
                    </div>
                  </div>
                </>
              );

              return (
                <div
                  key={player.id}
                  className={`flex items-center justify-between gap-2 p-2 rounded-md transition-colors ${
                    isFocused ? 'bg-white/20 ring-1 ring-[#F59E0B]' : 'hover:bg-white/10'
                  }`}
                >
                  {onSelectPlayer ? (
                    <button
                      type="button"
                      onClick={() => onSelectPlayer(player.id)}
                      className="flex flex-1 items-center gap-2.5 min-w-0 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] rounded"
                    >
                      {identityContent}
                    </button>
                  ) : (
                    <div className="flex flex-1 items-center gap-2.5 min-w-0">
                      {identityContent}
                    </div>
                  )}

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xl font-extrabold text-[#F59E0B] leading-none">
                      {elo}
                    </span>
                    {onOpenDossier && (
                      <button
                        type="button"
                        onClick={() => onOpenDossier(player.id)}
                        className="text-xs font-semibold text-slate-300 hover:text-white underline cursor-pointer"
                      >
                        Bio
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Biggest Gainer Strip */}
          {weeklyMover && (
            <div className="bg-[#F1ECE1] rounded-lg px-3 py-2 border-[1.5px] border-[#191D23] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <TrendingUp className="w-4 h-4 text-[#15803D] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] uppercase font-bold text-[#525866] tracking-wider leading-none">
                    Biggest Gainer ({periodLabel})
                  </p>
                  <p className="text-xs font-extrabold text-[#191D23] mt-0.5 truncate">
                    {weeklyMover.name}
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-extrabold text-[#15803D] bg-white px-2 py-0.5 rounded border border-[#191D23] shrink-0">
                +{weeklyMover.delta}
              </span>
            </div>
          )}
        </div>

        {/* Ranked Ladder List (#4+) */}
        {remaining.length > 0 && (
          <div className="flex-1 flex flex-col min-h-0 pt-2 border-t border-[#E5DEC9]">
            <h3 className="text-xs font-bold text-[#525866] uppercase tracking-wider mb-1.5 shrink-0">
              Skill Ladder
            </h3>
            <div className="flex-1 min-h-0 divide-y divide-[#E5DEC9] overflow-y-auto pr-1 max-h-[300px] lg:max-h-none">
              {remaining.map((player, idx) => {
                const rank = idx + 4;
                const elo = player.elo ?? 1500;
                const tier = getSkillTier(elo, !!player.isProvisional);
                const delta = recentDeltas.get(player.id);
                const isFocused = focusedPlayerId === player.id;

                const ladderIdentity = (
                  <>
                    <span className="font-mono text-xs font-bold text-[#525866] w-6 shrink-0">
                      #{rank}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-[#191D23] truncate">
                          {player.name}
                        </span>
                        {player.isProvisional && (
                          <span
                            title={`Provisional Rating: ${player.careerGames ?? 0} of ${PROVISIONAL_THRESHOLD} calibration games played.`}
                            className="text-[10px] font-mono bg-[#FEF3C7] text-[#92400E] font-bold px-1.5 py-0.5 rounded border border-[#191D23]/30 cursor-help"
                          >
                            PROV ({player.careerGames ?? 0}/{PROVISIONAL_THRESHOLD})
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#525866]">
                        {tier.name.replace(' Tier', '')}
                      </span>
                    </div>
                  </>
                );

                return (
                  <div
                    key={player.id}
                    className={`py-2 px-2 flex items-center justify-between gap-2 rounded transition-colors ${
                      isFocused ? 'bg-[#F1ECE1]' : 'hover:bg-[#FAF7F2]'
                    }`}
                  >
                    {onSelectPlayer ? (
                      <button
                        type="button"
                        onClick={() => onSelectPlayer(player.id)}
                        className="flex flex-1 items-center gap-2.5 min-w-0 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
                      >
                        {ladderIdentity}
                      </button>
                    ) : (
                      <div className="flex flex-1 items-center gap-2.5 min-w-0">
                        {ladderIdentity}
                      </div>
                    )}

                    <div className="flex items-center gap-2 shrink-0">
                      {delta !== undefined && (
                        <span
                          title={`Changed by ${delta > 0 ? `+${delta}` : delta} on last match session`}
                          className={`font-mono text-xs font-bold ${
                            delta > 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                          }`}
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </span>
                      )}
                      <span className="font-mono text-sm font-extrabold text-[#191D23]">
                        {elo}
                      </span>
                      {onOpenDossier && (
                        <button
                          type="button"
                          onClick={() => onOpenDossier(player.id)}
                          className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          Bio
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Skill Tier Legend */}
        <div className="pt-3 border-t border-[#E5DEC9] mt-auto shrink-0">
          <div className="grid grid-cols-2 gap-1.5 text-xs text-[#525866] bg-[#FAF7F2] p-2.5 rounded-lg border border-[#E5DEC9] font-mono">
            <div><strong className="text-[#1D4ED8] font-sans">Diamond</strong> 1650+</div>
            <div><strong className="text-[#D97706] font-sans">Gold</strong> 1525–1649</div>
            <div><strong className="text-[#191D23] font-sans">Silver</strong> 1400–1524</div>
            <div><strong className="text-[#9A3412] font-sans">Bronze</strong> &lt;1400</div>
          </div>
        </div>
      </div>

      <PowerRankingsExplainerModal
        isOpen={isExplainerOpen}
        onClose={() => setIsExplainerOpen(false)}
      />
    </>
  );
}
