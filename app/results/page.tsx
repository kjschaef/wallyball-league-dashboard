"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { PlayerCards } from "../components/PlayerCards";
import { QuarterlyChampions, AnnualChampions } from "../components/SeasonWinners";
import { TopTeams } from "../components/TopTeams";

interface SeasonStats {
  totalMatches: number;
  totalGames: number;
  totalDaysPlayed: number;
}

function SeasonStatistics({ stats }: { stats: SeasonStats | null }) {
  if (!stats) {
    return (
      <div className="scoreboard-panel shadow-[3px_3px_0_#1D4ED8] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-extrabold text-white">Lifetime Games</h2>
        </div>
        <div data-testid="loading-stats" className="grid grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-slate-800/80 rounded-lg p-3.5 space-y-2 border border-white/10">
              <div className="h-3 w-20 bg-white/15 rounded animate-pulse" />
              <div className="h-8 w-16 bg-white/20 rounded animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="scoreboard-panel shadow-[3px_3px_0_#1D4ED8] p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/15">
        <h2 className="font-display text-lg font-extrabold uppercase tracking-wide text-white">
          Lifetime Games
        </h2>
        <Link
          href="/games"
          className="inline-flex items-center gap-1 text-xs font-bold text-[#F59E0B] hover:text-amber-300 hover:underline transition-colors"
        >
          <span>View all games</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-3 sm:gap-5">
        <div className="bg-slate-800/70 rounded-lg border border-white/10 p-3 sm:p-4">
          <p className="text-xs font-semibold text-slate-300">Total Matches</p>
          <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#F59E0B] mt-1 tabular-nums">
            {stats.totalMatches}
          </p>
        </div>
        <div className="bg-slate-800/70 rounded-lg border border-white/10 p-3 sm:p-4">
          <p className="text-xs font-semibold text-slate-300">Total Games</p>
          <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#F59E0B] mt-1 tabular-nums">
            {stats.totalGames}
          </p>
        </div>
        <div className="bg-slate-800/70 rounded-lg border border-white/10 p-3 sm:p-4">
          <p className="text-xs font-semibold text-slate-300">Total Days Played</p>
          <p className="font-mono text-2xl sm:text-3xl font-extrabold text-white mt-1 tabular-nums">
            {stats.totalDaysPlayed}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function ResultsPage() {
  const { data: seasonStats } = useQuery<SeasonStats>({
    queryKey: ["/api/matches", { stats: true }],
    queryFn: () => fetch("/api/matches?stats=true").then((res) => res.json()),
  });

  return (
    <div className="space-y-8">
      <div className="pb-3 border-b-2 border-[#191D23] flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#191D23]">
          Results &amp; Standings
        </h1>
        <span className="font-mono text-xs font-semibold text-[#525866] uppercase tracking-wider">
          Hall of Fame &amp; Career Cards
        </span>
      </div>

      <SeasonStatistics stats={seasonStats || null} />

      <QuarterlyChampions />

      <TopTeams />

      <AnnualChampions />

      <PlayerCards />
    </div>
  );
}
