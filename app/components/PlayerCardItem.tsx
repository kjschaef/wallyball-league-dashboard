"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./ui/alert-dialog";
import { Edit, Trash2, Calendar, UserCheck, UserX, Trophy } from "lucide-react";
import { getExperienceLevel } from "../lib/elo";

export interface PlayerCardStats {
  id: number;
  name: string;
  yearsPlayed: number;
  record: {
    wins: number;
    losses: number;
    totalGames: number;
  };
  winPercentage: number;
  totalPlayingTime: number;
  actualWinPercentage?: number;
  lastGameDate?: string | null;
  isActive?: boolean | null;
  deletedAt?: string | null;
  phoneNumber?: string | null;
  smsOptIn?: boolean;
  elo?: number;
  isProvisional?: boolean;
  careerGames?: number;
}

const getWinRateTextColor = (percentage: number): string => {
  if (percentage > 53) return "text-[#15803D]";
  if (percentage >= 45) return "text-[#191D23]";
  return "text-[#DC2626]";
};

export interface PlayerCardItemProps {
  player: PlayerCardStats;
  isAdmin: boolean;
  onEdit: (player: PlayerCardStats) => void;
  onToggleActive?: (playerId: number, isActive: boolean) => void;
  onDelete: (playerId: number) => void;
  onOpenDossier: (playerId: number) => void;
  isInactive?: boolean;
  championshipCount?: number;
}

export function PlayerCardItem({
  player,
  isAdmin,
  onEdit,
  onToggleActive,
  onDelete,
  onOpenDossier,
  isInactive = false,
  championshipCount = 0,
}: PlayerCardItemProps) {
  const expLevel = getExperienceLevel(player.careerGames ?? player.record?.totalGames ?? 0);

  return (
    <div
      className={`varsity-card overflow-hidden flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5 ${
        isInactive ? "opacity-85 bg-[#FAF7F2]" : "bg-white"
      }`}
    >
      {/* Matte Charcoal Varsity Nameplate */}
      <div
        className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
          isInactive ? "bg-[#3F4652] text-slate-100" : "bg-[#191D23] text-white"
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="font-display text-sm font-extrabold truncate leading-tight">
            {player.name}
          </h3>
          {player.smsOptIn && (
            <span
              title="SMS Reminders Opted-In"
              aria-label="SMS Reminders Opted-In"
              className="text-xs leading-none shrink-0 cursor-help"
            >
              💬
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {championshipCount > 0 && (
            <span
              title={`${championshipCount} Season Championship${championshipCount !== 1 ? "s" : ""}`}
              className="inline-flex items-center gap-0.5 text-[11px] font-mono font-bold text-[#F59E0B] bg-white/10 px-1.5 py-0.5 rounded"
            >
              <Trophy className="w-3 h-3" aria-hidden="true" />
              {championshipCount}
            </span>
          )}
          <span
            className="font-mono text-sm font-extrabold text-[#F59E0B]"
            title={player.isProvisional ? "< 25 career games" : "Power Ranking Elo"}
          >
            {player.elo ?? 1500}
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-3.5 space-y-3 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            title={expLevel.description}
            className={`text-[11px] font-bold px-2 py-0.5 rounded border cursor-help ${expLevel.badgeClass}`}
          >
            {expLevel.name}
          </span>
          {player.isProvisional && (
            <span className="text-[11px] font-mono font-bold bg-[#FEF3C7] text-[#92400E] border border-[#191D23]/30 px-1.5 py-0.5 rounded">
              PROV
            </span>
          )}
          {isInactive && (
            <span
              className={`text-[11px] font-bold px-1.5 py-0.5 rounded border ${
                player.isActive === false
                  ? "bg-[#FEF3C7] text-[#92400E] border-[#191D23]/30"
                  : "bg-[#F1ECE1] text-[#525866] border-[#191D23]/20"
              }`}
            >
              {player.isActive === false ? "Manually Inactive" : "Inactive > 6 mos"}
            </span>
          )}
        </div>

        {/* Win Rate & Record Tiles */}
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-[#FAF7F2] border border-[#191D23]/20 rounded-lg p-2 text-center">
            <div className={`font-mono text-lg font-extrabold leading-none ${getWinRateTextColor(player.winPercentage)}`}>
              {player.winPercentage.toFixed(1)}%
            </div>
            <p className="text-[11px] font-semibold text-[#525866] mt-1">Win Rate</p>
          </div>
          <div className="bg-[#FAF7F2] border border-[#191D23]/20 rounded-lg p-2 text-center">
            <div className="font-mono text-sm font-extrabold leading-tight">
              <span className="text-[#15803D]">{player.record.wins}</span>
              <span className="text-[#525866] mx-0.5">-</span>
              <span className="text-[#DC2626]">{player.record.losses}</span>
            </div>
            <p className="text-[11px] font-semibold text-[#525866] mt-1">
              {player.record.totalGames} Games
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[#525866] pt-0.5">
          <span className="inline-flex items-center gap-1 font-mono">
            <Calendar className="h-3 w-3" />
            {player.yearsPlayed}y
          </span>
          <button
            type="button"
            onClick={() => onOpenDossier(player.id)}
            className="font-bold text-[#1D4ED8] hover:underline cursor-pointer"
          >
            Dossier &rarr;
          </button>
        </div>
      </div>

      {/* Admin-Only Footer Controls (always visible when Admin is unlocked, never hover-only) */}
      {isAdmin && (
        <div className="px-3 py-2 bg-[#F1ECE1] border-t-[1.5px] border-[#191D23] flex items-center justify-end gap-1.5">
          {isInactive
            ? onToggleActive && (
                <button
                  type="button"
                  className="p-1.5 rounded border border-[#191D23]/40 bg-white hover:bg-[#DCFCE7] text-[#15803D] transition-colors cursor-pointer"
                  onClick={() => onToggleActive(player.id, true)}
                  title="Mark player active"
                  aria-label="Mark player active"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                </button>
              )
            : onToggleActive && (
                <button
                  type="button"
                  className="p-1.5 rounded border border-[#191D23]/40 bg-white hover:bg-[#FEF3C7] text-[#92400E] transition-colors cursor-pointer"
                  onClick={() => onToggleActive(player.id, false)}
                  title="Mark player inactive"
                  aria-label="Mark player inactive"
                >
                  <UserX className="h-3.5 w-3.5" />
                </button>
              )}
          <button
            type="button"
            className="p-1.5 rounded border border-[#191D23]/40 bg-white hover:bg-[#FAF7F2] text-[#191D23] transition-colors cursor-pointer"
            onClick={() => onEdit(player)}
            title="Edit player"
            aria-label="Edit player"
          >
            <Edit className="h-3.5 w-3.5" />
          </button>
          {(player.record?.totalGames ?? 0) === 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button
                  type="button"
                  className="p-1.5 rounded border border-[#191D23]/40 bg-white hover:bg-red-50 text-red-700 transition-colors cursor-pointer"
                  title="Delete player"
                  aria-label="Delete player"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete Player</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to delete {player.name}? This player has no match history and will be permanently removed.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => onDelete(player.id)}
                    className="bg-red-600 hover:bg-red-700 text-white"
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      )}
    </div>
  );
}
