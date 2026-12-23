"use client";

import { useState, useEffect } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { isPlayerActive } from "../../lib/playerFiltering";

export interface Player {
  id: number;
  name: string;
  lastGameDate?: string | null;
  isActive?: boolean;
  deletedAt?: string | null;
  matches?: Array<{ won: boolean; date: string }>;
}

interface PlayerGridProps {
  players: Player[];
  selectedPlayers: number[];
  onPlayerToggle: (playerId: number) => void;
  maxPlayers: number;
  title: string;
  disabledPlayers?: number[];
}

export function PlayerGrid({
  players,
  selectedPlayers,
  onPlayerToggle,
  maxPlayers,
  title,
  disabledPlayers = [],
}: PlayerGridProps) {
  const [isInactiveOpen, setIsInactiveOpen] = useState(false);

  const handlePlayerClick = (playerId: number) => {
    if (selectedPlayers.includes(playerId)) {
      onPlayerToggle(playerId);
    } else if (selectedPlayers.length < maxPlayers && !disabledPlayers.includes(playerId)) {
      onPlayerToggle(playerId);
    }
  };

  const isCandidateActive = (player: Player) => {
    if (player.isActive === false || player.deletedAt) {
      return false;
    }
    if (player.lastGameDate !== undefined) {
      return isPlayerActive(player.lastGameDate, undefined, player.isActive);
    }
    if (player.matches && player.matches.length > 0) {
      const latest = new Date(
        Math.max(...player.matches.map((m) => new Date(m.date).getTime()))
      ).toISOString();
      return isPlayerActive(latest, undefined, player.isActive);
    }
    if (player.matches && player.matches.length === 0) {
      return false;
    }
    return true;
  };

  const activePlayers = players.filter(isCandidateActive);
  const inactivePlayers = players.filter((p) => !isCandidateActive(p));
  const hasSelectedInactive = inactivePlayers.some((p) => selectedPlayers.includes(p.id));

  useEffect(() => {
    if (hasSelectedInactive) {
      setIsInactiveOpen(true);
    }
  }, [hasSelectedInactive]);

  const renderPlayerButton = (player: Player) => {
    const isSelected = selectedPlayers.includes(player.id);
    const isDisabled = disabledPlayers.includes(player.id);
    const canSelect = (selectedPlayers.length < maxPlayers || isSelected) && !isDisabled;

    return (
      <button
        key={player.id}
        type="button"
        aria-pressed={isSelected}
        onClick={() => handlePlayerClick(player.id)}
        disabled={!canSelect}
        className={`
          px-3 py-2 rounded-md text-sm font-bold border-[1.5px] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1
          ${
            isSelected
              ? "bg-[#1D4ED8] text-white border-[#191D23] shadow-[2px_2px_0_#191D23]"
              : isDisabled
                ? "bg-red-50 text-red-400 border-red-200 cursor-not-allowed"
                : canSelect
                  ? "bg-[#FAF7F2] text-[#191D23] border-[#191D23]/40 hover:bg-[#F1ECE1]"
                  : "bg-[#F1ECE1]/60 text-[#525866]/50 border-[#191D23]/15 cursor-not-allowed"
          }
        `}
      >
        {player.name}
      </button>
    );
  };

  return (
    <div className="space-y-3">
      <div>
        <h3 className="font-display text-lg font-extrabold text-[#191D23]">{title}</h3>
        <p className="text-xs font-medium text-[#525866]">Players (up to {maxPlayers})</p>
      </div>
      <div className="grid grid-cols-3 gap-2">{activePlayers.map(renderPlayerButton)}</div>

      {inactivePlayers.length > 0 && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setIsInactiveOpen(!isInactiveOpen)}
            aria-expanded={isInactiveOpen}
            className="flex items-center gap-1.5 text-xs font-bold text-[#525866] hover:text-[#191D23] py-1 transition-colors"
          >
            {isInactiveOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            <span>Inactive Players ({inactivePlayers.length})</span>
          </button>
          {isInactiveOpen && (
            <div className="grid grid-cols-3 gap-2 mt-2 pt-2 border-t border-[#E5DEC9]">
              {inactivePlayers.map(renderPlayerButton)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
