'use client';

import { useState } from 'react';
import { PerformanceTrend } from './components/PerformanceTrend';
import { QuarterlyStandingsTable } from './components/QuarterlyStandingsTable';
import { PowerRankings } from './components/PowerRankings';
import { RecentMatches } from './components/RecentMatches';
import { AISummaryPanel } from './components/AISummaryPanel';
import { useAppActions } from './components/AppActionsProvider';

export default function DashboardPage() {
  const [currentSeason, setCurrentSeason] = useState<string | undefined>('current');
  const [showAllPlayers, setShowAllPlayers] = useState(false);
  const [mobileTab, setMobileTab] = useState<'season' | 'elo'>('season');

  const {
    refreshKey,
    matchSubmissionStatus,
    openCoachAI,
    openPlayerDossier,
    focusedPlayerId,
    setFocusedPlayerId,
  } = useAppActions();

  const handleAskAI = () => {
    openCoachAI('Write a full, detailed league report covering recent games, player highlights, and standing changes.');
  };

  const handleSelectPlayer = (playerId: number) => {
    setFocusedPlayerId(focusedPlayerId === playerId ? null : playerId);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b-2 border-[#191D23]">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#191D23]">
          League Dashboard
        </h1>
        <span className="font-mono text-xs font-semibold text-[#525866] uppercase tracking-wider">
          {currentSeason === 'lifetime' ? 'All-Time Ledger' : 'Season Race & Elo'}
        </span>
      </div>

      {matchSubmissionStatus && (
        <div
          role={matchSubmissionStatus.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-[10px] border-[1.5px] border-[#191D23] px-4 py-3 text-sm font-semibold shadow-[2px_2px_0_#191D23] ${
            matchSubmissionStatus.tone === 'success'
              ? 'bg-[#DCFCE7] text-[#14532D]'
              : matchSubmissionStatus.tone === 'error'
                ? 'bg-[#FEE2E2] text-[#7F1D1D]'
                : 'bg-[#FEF3C7] text-[#78350F]'
          }`}
        >
          {matchSubmissionStatus.message}
        </div>
      )}

      <AISummaryPanel onAskAI={handleAskAI} />

      {/* Mobile Segmented Switcher */}
      <div className="lg:hidden grid grid-cols-2 gap-1 bg-[#F1ECE1] p-1 rounded-[10px] border-[1.5px] border-[#191D23]">
        <button
          type="button"
          onClick={() => setMobileTab('season')}
          className={`py-2 px-3 text-xs font-bold rounded-md transition-all ${
            mobileTab === 'season'
              ? 'bg-[#191D23] text-white'
              : 'text-[#525866] hover:text-[#191D23]'
          }`}
        >
          Season Race
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('elo')}
          className={`py-2 px-3 text-xs font-bold rounded-md transition-all ${
            mobileTab === 'elo'
              ? 'bg-[#191D23] text-[#F59E0B]'
              : 'text-[#525866] hover:text-[#191D23]'
          }`}
        >
          Power Rankings
        </button>
      </div>

      {/* Main Two-Column Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Column: Season Race */}
        <div className={`space-y-6 lg:col-span-8 flex flex-col ${mobileTab === 'season' ? 'block' : 'hidden lg:block'}`}>
          <div className="varsity-card p-4 sm:p-5">
            <PerformanceTrend
              key={`trend-${refreshKey}`}
              season={currentSeason}
              showAllPlayers={showAllPlayers}
              onSeasonChange={setCurrentSeason}
              onShowAllPlayersChange={setShowAllPlayers}
              focusedPlayerId={focusedPlayerId}
              onClearFocus={() => setFocusedPlayerId(null)}
            />
          </div>

          <QuarterlyStandingsTable
            key={`standings-${refreshKey}`}
            season={currentSeason}
            showAllPlayers={showAllPlayers}
            focusedPlayerId={focusedPlayerId}
            onSelectPlayer={handleSelectPlayer}
            onOpenDossier={openPlayerDossier}
          />
        </div>

        {/* Right Column: League Power Rankings */}
        <div className={`lg:col-span-4 lg:h-0 lg:min-h-full min-h-0 flex flex-col ${mobileTab === 'elo' ? 'block' : 'hidden lg:block'}`}>
          <PowerRankings
            key={`power-${refreshKey}`}
            className="h-full min-h-0"
            focusedPlayerId={focusedPlayerId}
            onSelectPlayer={handleSelectPlayer}
            onOpenDossier={openPlayerDossier}
          />
        </div>
      </div>

      <RecentMatches key={`recent-${refreshKey}`} />
    </div>
  );
}
