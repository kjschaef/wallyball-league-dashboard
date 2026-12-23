"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useSeasonChampions } from "../hooks/useSeasonChampions";
import { useAdmin } from "./AdminProvider";
import { useAppActions } from "./AppActionsProvider";
import { isPlayerActive } from "../lib/playerFiltering";
import { PlayerCardItem, type PlayerCardStats } from "./PlayerCardItem";

export function PlayerCards() {
  const [editingPlayer, setEditingPlayer] = useState<PlayerCardStats | null>(null);
  const [editIsActive, setEditIsActive] = useState(true);
  const [editSmsOptIn, setEditSmsOptIn] = useState(false);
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
  } = useQuery<PlayerCardStats[]>({
    queryKey: ["/api/player-stats"],
    queryFn: () => fetch("/api/player-stats").then((res) => res.json()),
  });

  useEffect(() => {
    if (isAdmin) {
      queryClient.invalidateQueries({ queryKey: ["/api/player-stats"] });
    }
  }, [isAdmin, queryClient]);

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
    phoneNumber?: string | null;
    smsOptIn?: boolean;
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

  const handleEditPlayer = (player: PlayerCardStats) => {
    setEditingPlayer(player);
    setEditIsActive(player.isActive !== false);
    setEditSmsOptIn(player.smsOptIn === true);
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
    const phoneNumber = ((formData.get("phoneNumber") as string) || "").trim();

    const payload: {
      id: number;
      name: string;
      startYear: number | null;
      isActive: boolean;
      phoneNumber?: string | null;
      smsOptIn: boolean;
    } = {
      id: editingPlayer.id,
      name: name.trim(),
      startYear: startYear ? parseInt(startYear, 10) : null,
      isActive: editIsActive,
      smsOptIn: editSmsOptIn,
    };

    if (isAdmin || phoneNumber !== "") {
      payload.phoneNumber = phoneNumber || null;
    }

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
              <PlayerCardItem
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
                <PlayerCardItem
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
              <div className="space-y-1.5">
                <Label htmlFor="edit-player-phone" className="text-sm font-semibold text-[#191D23]">
                  Phone Number
                </Label>
                <Input
                  id="edit-player-phone"
                  name="phoneNumber"
                  type="tel"
                  placeholder="+1 555-123-4567"
                  defaultValue={editingPlayer?.phoneNumber || ""}
                />
              </div>
              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="edit-player-sms-opt-in"
                  name="smsOptIn"
                  checked={editSmsOptIn}
                  onChange={(e) => setEditSmsOptIn(e.target.checked)}
                  className="h-4 w-4 rounded border-[#191D23] text-[#1D4ED8] focus:ring-[#1D4ED8]"
                />
                <Label htmlFor="edit-player-sms-opt-in" className="text-sm font-semibold text-[#191D23] cursor-pointer">
                  Opt in to weekly SMS RSVP reminders
                </Label>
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
