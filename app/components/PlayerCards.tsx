"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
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
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Edit,
  Trash2,
  Calendar,
  ChevronDown,
  ChevronRight,
  UserCheck,
  UserX,
  Trophy,
} from "lucide-react";
import { useSeasonChampions } from "../hooks/useSeasonChampions";
import { useAdmin } from "./AdminProvider";
import { useAppActions } from "./AppActionsProvider";
import { isPlayerActive } from "../lib/playerFiltering";
import { getExperienceLevel } from "../lib/elo";

interface PlayerStats {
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
  elo?: number;
  isProvisional?: boolean;
  careerGames?: number;
}

const getWinRateTextColor = (percentage: number): string => {
  if (percentage > 53) return "text-[#15803D]";
  if (percentage >= 45) return "text-[#191D23]";
  return "text-[#DC2626]";
};

interface PlayerCardProps {
  player: PlayerStats;
  isAdmin: boolean;
  onEdit: (player: PlayerStats) => void;
  onToggleActive?: (playerId: number, isActive: boolean) => void;
  onDelete: (playerId: number) => void;
  onOpenDossier: (playerId: number) => void;
  isInactive?: boolean;
  championshipCount?: number;
}

function PlayerCard({
  player,
  isAdmin,
  onEdit,
  onToggleActive,
  onDelete,
  onOpenDossier,
  isInactive = false,
  championshipCount = 0,
}: PlayerCardProps) {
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
        <h3 className="font-display text-sm font-extrabold truncate leading-tight">
          {player.name}
        </h3>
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

export function PlayerCards() {
  const [editingPlayer, setEditingPlayer] = useState<PlayerStats | null>(null);
  const [editIsActive, setEditIsActive] = useState(true);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isInactiveOpen, setIsInactiveOpen] = useState(false);
  const { isAdmin, requireAdmin } = useAdmin();
  const { openPlayerDossier, showToast } = useAppActions();
  const queryClient = useQueryClient();
  const authRequiredError = "UNAUTHORIZED";

  const {
    data: playerStats,
    isLoading,
    error,
  } = useQuery<PlayerStats[]>({
    queryKey: ["/api/player-stats"],
    queryFn: () => fetch("/api/player-stats").then((res) => res.json()),
  });

  const { data: winners = [] } = useSeasonChampions();

  const championshipCounts = new Map<number, number>();
  if (winners) {
    winners.forEach((w) => {
      if (w.player && w.status === "complete" && !w.isAnnual) {
        const count = championshipCounts.get(w.player.id) || 0;
        championshipCounts.set(w.player.id, count + 1);
      }
    });
  }

  const sendUpdatePlayerRequest = async (updatedPlayer: {
    id: number;
    name?: string;
    startYear?: number | null;
    isActive?: boolean | null;
  }) => {
    const response = await fetch("/api/players", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedPlayer),
    });

    if (!response.ok) {
      if (response.status === 401) throw new Error(authRequiredError);
      const errorData = await response.json();
      throw new Error(errorData.error || "Failed to update player");
    }

    return response.json();
  };

  const sendDeletePlayerRequest = async (playerId: number) => {
    const response = await fetch(`/api/players?id=${playerId}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      if (response.status === 401) throw new Error(authRequiredError);
      const errorData = await response.json();
      throw new Error(errorData.error || "Failed to delete player");
    }

    return response.json();
  };

  const updatePlayerMutation = useMutation({
    mutationFn: sendUpdatePlayerRequest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/player-stats"] });
      setIsEditDialogOpen(false);
      setEditingPlayer(null);
      showToast("Player updated.", "success");
    },
  });

  const deletePlayerMutation = useMutation({
    mutationFn: sendDeletePlayerRequest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/player-stats"] });
      showToast("Player deleted.", "success");
    },
  });

  const handleEditPlayer = (player: PlayerStats) => {
    setEditingPlayer(player);
    setEditIsActive(player.isActive !== false);
    setIsEditDialogOpen(true);
  };

  const handleToggleActive = async (playerId: number, isActive: boolean) => {
    const submit = async () => await updatePlayerMutation.mutateAsync({ id: playerId, isActive });
    try {
      await submit();
    } catch (error: unknown) {
      if (error instanceof Error && error.message === authRequiredError) {
        try {
          await requireAdmin(submit);
        } catch {
          // Admin modal canceled or rejected
        }
        return;
      }
      showToast(`Error: ${error instanceof Error ? error.message : "Failed to update player"}`, "error");
    }
  };

  const handleDeletePlayer = async (playerId: number) => {
    const submit = async () => await deletePlayerMutation.mutateAsync(playerId);
    try {
      await submit();
    } catch (error: unknown) {
      if (error instanceof Error && error.message === authRequiredError) {
        try {
          await requireAdmin(submit);
        } catch {
          // Admin modal canceled or rejected
        }
        return;
      }
      showToast(`Error: ${error instanceof Error ? error.message : "Failed to delete player"}`, "error");
    }
  };

  const handleEditSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingPlayer) return;

    const formData = new FormData(e.currentTarget);
    const name = formData.get("name") as string;
    const startYear = formData.get("startYear") as string;

    const payload = {
      id: editingPlayer.id,
      name: name.trim(),
      startYear: startYear ? parseInt(startYear, 10) : null,
      isActive: editIsActive,
    };

    const submit = async () => await updatePlayerMutation.mutateAsync(payload);

    try {
      await submit();
    } catch (error: unknown) {
      if (error instanceof Error && error.message === authRequiredError) {
        try {
          await requireAdmin(submit);
        } catch {
          // Admin modal canceled or rejected
        }
        return;
      }
      showToast(`Error: ${error instanceof Error ? error.message : "Failed to update player"}`, "error");
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <h2 className="font-display text-2xl font-extrabold text-[#191D23]">
          Lifetime Player Statistics
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="varsity-card h-44 animate-pulse bg-[#F1ECE1]" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <h2 className="font-display text-2xl font-extrabold text-[#191D23]">
          Lifetime Player Statistics
        </h2>
        <div className="p-5 border-[1.5px] border-red-700 rounded-[10px] bg-red-50">
          <p className="text-red-900 font-semibold text-sm">
            Failed to load player statistics. Please try again later.
          </p>
        </div>
      </div>
    );
  }

  if (!playerStats || playerStats.length === 0) {
    return (
      <div className="space-y-4">
        <h2 className="font-display text-2xl font-extrabold text-[#191D23]">
          Lifetime Player Statistics
        </h2>
        <div className="p-10 text-center varsity-card bg-[#F1ECE1]">
          <p className="text-[#525866] text-sm font-medium">
            No players found. Add some players to see their statistics.
          </p>
        </div>
      </div>
    );
  }

  const mainPlayers = playerStats.filter((player) =>
    isPlayerActive(player.lastGameDate, new Date(), player.isActive)
  );
  const inactivePlayers = playerStats.filter(
    (player) => !isPlayerActive(player.lastGameDate, new Date(), player.isActive)
  );

  return (
    <div className="space-y-8">
      {/* Main Players Section */}
      <div className="space-y-4">
        <div className="border-b-2 border-[#191D23]/15 pb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-extrabold text-[#191D23]">
            Lifetime Player Statistics
          </h2>
          {!isAdmin && (
            <span className="text-xs text-[#525866]">
              Unlock Admin in navbar to edit or archive players
            </span>
          )}
        </div>

        {mainPlayers.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {mainPlayers.map((player) => (
              <PlayerCard
                key={player.id}
                player={player}
                isAdmin={isAdmin}
                onEdit={handleEditPlayer}
                onToggleActive={handleToggleActive}
                onDelete={handleDeletePlayer}
                onOpenDossier={openPlayerDossier}
                championshipCount={championshipCounts.get(player.id) || 0}
              />
            ))}
          </div>
        ) : (
          <div className="p-6 text-center varsity-card bg-[#F1ECE1]">
            <p className="text-[#525866] text-sm">No active players yet.</p>
          </div>
        )}
      </div>

      {/* Inactive Players Section */}
      {inactivePlayers.length > 0 && (
        <div className="space-y-4 pt-4 border-t-2 border-[#191D23]/15">
          <button
            type="button"
            onClick={() => setIsInactiveOpen(!isInactiveOpen)}
            aria-expanded={isInactiveOpen}
            className="flex items-center gap-2.5 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-md p-1 -ml-1 transition-colors cursor-pointer"
          >
            {isInactiveOpen ? (
              <ChevronDown className="h-5 w-5 text-[#191D23]" />
            ) : (
              <ChevronRight className="h-5 w-5 text-[#525866] group-hover:text-[#191D23]" />
            )}
            <h2 className="font-display text-xl font-extrabold text-[#191D23]">
              Inactive Players
            </h2>
            <span className="font-mono text-xs font-bold text-[#191D23] bg-[#F1ECE1] border border-[#191D23] px-2 py-0.5 rounded">
              {inactivePlayers.length}
            </span>
            <span className="text-xs text-[#525866] hidden sm:inline">
              Inactive &gt; 6 mos or manual
            </span>
          </button>
          {isInactiveOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
              {inactivePlayers.map((player) => (
                <PlayerCard
                  key={player.id}
                  player={player}
                  isAdmin={isAdmin}
                  onEdit={handleEditPlayer}
                  onToggleActive={handleToggleActive}
                  onDelete={handleDeletePlayer}
                  onOpenDossier={openPlayerDossier}
                  isInactive={true}
                  championshipCount={championshipCounts.get(player.id) || 0}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Edit Player Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold text-[#191D23]">
              Edit Player
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-5">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-player-name" className="text-sm font-semibold text-[#191D23]">
                  Name
                </Label>
                <Input
                  id="edit-player-name"
                  name="name"
                  required
                  defaultValue={editingPlayer?.name || ""}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-player-start-year" className="text-sm font-semibold text-[#191D23]">
                  Start Year
                </Label>
                <Input
                  id="edit-player-start-year"
                  name="startYear"
                  type="number"
                  min="1900"
                  max="2100"
                  defaultValue={
                    editingPlayer
                      ? (new Date().getFullYear() - editingPlayer.yearsPlayed).toString()
                      : ""
                  }
                />
              </div>
              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="edit-player-is-active"
                  name="isActive"
                  checked={editIsActive}
                  onChange={(e) => setEditIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-[#191D23] text-[#1D4ED8] focus:ring-[#1D4ED8]"
                />
                <Label htmlFor="edit-player-is-active" className="text-sm font-semibold text-[#191D23] cursor-pointer">
                  Active Player (uncheck to mark inactive)
                </Label>
              </div>
            </div>
            <div className="flex gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setIsEditDialogOpen(false)}
                disabled={updatePlayerMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="flex-1"
                disabled={updatePlayerMutation.isPending}
              >
                {updatePlayerMutation.isPending ? "Updating..." : "Update"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
