"use client";

import { Card } from "./ui/card";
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
import { Edit, Trash2, TrendingUp, Calendar, UserCheck, UserX } from "lucide-react";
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

const getWinPercentageGradient = (percentage: number): string => {
  if (percentage > 53) return "from-emerald-500 to-emerald-600";
  if (percentage >= 40) return "from-amber-500 to-amber-600";
  return "from-rose-500 to-rose-600";
};

export interface PlayerCardItemProps {
  player: PlayerCardStats;
  onEdit: (player: PlayerCardStats) => void;
  onToggleActive?: (playerId: number, isActive: boolean) => void;
  onDelete: (playerId: number) => void;
  isInactive?: boolean;
  championshipCount?: number;
}

export function PlayerCardItem({
  player,
  onEdit,
  onToggleActive,
  onDelete,
  isInactive = false,
  championshipCount = 0,
}: PlayerCardItemProps) {
  const expLevel = getExperienceLevel(player.careerGames ?? player.record?.totalGames ?? 0);

  return (
    <Card
      className={`group relative overflow-hidden border-0 shadow-md hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5 ${
        isInactive
          ? "bg-gradient-to-br from-gray-100 to-gray-200/90"
          : "bg-gradient-to-br from-white to-gray-50/50"
      }`}
    >
      {/* Background Pattern */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ${
          isInactive
            ? "bg-gradient-to-br from-gray-300/30 to-gray-400/30 opacity-0 group-hover:opacity-100"
            : "bg-gradient-to-br from-blue-50/30 to-purple-50/30 opacity-0 group-hover:opacity-100"
        }`}
      />

      <div className="relative p-3">
        <div className="flex items-start justify-between mb-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="text-base font-bold text-gray-900 group-hover:text-gray-800 leading-tight">
                {player.name}
              </h3>
              {player.smsOptIn && (
                <span
                  title="SMS Reminders Opted-In"
                  aria-label="SMS Reminders Opted-In"
                  className="text-xs leading-none cursor-help"
                >
                  💬
                </span>
              )}
              <span
                title={expLevel.description}
                className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${expLevel.badgeClass} cursor-help`}
              >
                {expLevel.name}
              </span>
              {isInactive && (
                <span
                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                    player.isActive === false
                      ? "bg-amber-50 text-amber-700 border-amber-200"
                      : "bg-gray-100 text-gray-600 border-gray-200"
                  }`}
                >
                  {player.isActive === false ? "Manually Inactive" : "Inactive > 6 mos"}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1 mt-1">
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <div className="flex items-center gap-0.5">
                  <Calendar className="h-3 w-3" />
                  <span>{player.yearsPlayed}y</span>
                </div>
                <div className="flex items-center gap-0.5">
                  <TrendingUp className="h-3 w-3" />
                  <span>{player.record.totalGames} games</span>
                </div>
              </div>
              {player.lastGameDate && (
                <div className="text-[10px] text-gray-400">
                  Last played: {new Date(player.lastGameDate).toLocaleDateString()}
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            {isInactive ? (
              onToggleActive && (
                <button
                  className="p-1 hover:bg-emerald-50 rounded transition-colors shadow-sm text-emerald-600 hover:text-emerald-700"
                  onClick={() => onToggleActive(player.id, true)}
                  title="Mark player active"
                  aria-label="Mark player active"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                </button>
              )
            ) : (
              onToggleActive && (
                <button
                  className="p-1 hover:bg-amber-50 rounded transition-colors shadow-sm text-amber-600 hover:text-amber-700"
                  onClick={() => onToggleActive(player.id, false)}
                  title="Mark player inactive"
                  aria-label="Mark player inactive"
                >
                  <UserX className="h-3.5 w-3.5" />
                </button>
              )
            )}
            <button
              className="p-1 hover:bg-white/80 rounded transition-colors shadow-sm"
              onClick={() => onEdit(player)}
              title="Edit player"
              aria-label="Edit player"
            >
              <Edit className="h-3.5 w-3.5 text-gray-600" />
            </button>
            {(player.record?.totalGames ?? 0) === 0 && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <button
                    className="p-1 hover:bg-red-50 rounded transition-colors shadow-sm"
                    title="Delete player"
                    aria-label="Delete player"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-gray-600 hover:text-red-600" />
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
                      className="bg-red-600 hover:bg-red-700"
                    >
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          {/* Dual Hero Metrics: Win Rate & Power Ranking */}
          <div className="grid grid-cols-2 gap-2 p-2 bg-gray-50/70 rounded-lg border border-gray-100">
            {/* Win Percentage */}
            <div className="text-center">
              <div
                className={`text-xl font-bold bg-gradient-to-r ${getWinPercentageGradient(player.winPercentage)} bg-clip-text text-transparent leading-none`}
              >
                {player.winPercentage.toFixed(1)}%
              </div>
              <p className="text-[10px] font-medium text-gray-500 mt-1">Win Rate</p>
              <div className="w-full bg-gray-200 rounded-full h-1.5 mt-1 overflow-hidden">
                <div
                  className={`h-full bg-gradient-to-r ${getWinPercentageGradient(player.winPercentage)} transition-all duration-500 ease-out`}
                  style={{
                    width: `${Math.min(100, Math.max(0, player.winPercentage))}%`,
                  }}
                />
              </div>
            </div>

            {/* Power Ranking */}
            <div className="text-center" title={player.isProvisional ? "< 25 career games" : "Power Ranking"}>
              <div className="flex items-center justify-center gap-1">
                <span className="text-xl font-bold text-indigo-700 leading-none">
                  {player.elo ?? 1500}
                </span>
                {player.isProvisional && (
                  <span className="text-[8px] bg-amber-100 text-amber-700 px-1 py-0.5 rounded font-semibold leading-none">
                    PROV
                  </span>
                )}
              </div>
              <p className="text-[10px] font-medium text-gray-500 mt-1">Power Ranking</p>
              <div className="w-full bg-indigo-100 rounded-full h-1.5 mt-1 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 to-purple-600 transition-all duration-500 ease-out"
                  style={{
                    width: `${Math.min(100, Math.max(5, (((player.elo ?? 1500) - 1000) / 1000) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-2 gap-2">
            <div className={`${isInactive ? "bg-gray-200/50 border-gray-300" : "bg-white/60 border-gray-100"} rounded-lg p-1.5 border text-center`}>
              <p className="text-[9px] font-medium text-gray-600 mb-0.5">Record</p>
              <div className="flex items-center justify-center gap-0.5">
                <span className="text-xs font-bold text-emerald-600">
                  {player.record.wins}
                </span>
                <span className="text-gray-400 text-[10px]">-</span>
                <span className="text-xs font-bold text-rose-600">
                  {player.record.losses}
                </span>
              </div>
            </div>

            <div className={`${isInactive ? "bg-gray-200/50 border-gray-300" : "bg-white/60 border-gray-100"} rounded-lg p-1.5 border text-center`}>
              <p className="text-[9px] font-medium text-gray-600 mb-0.5">
                Games
              </p>
              <div>
                <span className="text-xs font-bold text-gray-800">
                  {player.record.totalGames}
                </span>
                <span className="text-[9px] text-gray-500 ml-0.5">G</span>
              </div>
            </div>
          </div>

          {/* Championships */}
          {championshipCount > 0 && (
            <div className="flex justify-center pt-1" title={`${championshipCount} Season Championship${championshipCount !== 1 ? "s" : ""}`}>
              {championshipCount <= 3 ? (
                <div className="flex gap-1">
                  {Array.from({ length: championshipCount }).map((_, i) => (
                    <span key={i} className="text-lg leading-none filter drop-shadow-sm">🏆</span>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 bg-yellow-50 px-3 py-1 rounded-full border border-yellow-200 shadow-sm">
                  <span className="text-lg leading-none">🏆</span>
                  <span className="text-sm font-bold text-yellow-700">x{championshipCount}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
