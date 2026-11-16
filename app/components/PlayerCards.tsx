"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Card } from "./ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useSeasonChampions } from "../hooks/useSeasonChampions";
import { useAdmin } from "./AdminProvider";
import { isPlayerActive } from "../lib/playerFiltering";
import { PlayerCardItem, type PlayerCardStats } from "./PlayerCardItem";

export function PlayerCards() {
  const [editingPlayer, setEditingPlayer] = useState<PlayerCardStats | null>(null);
  const [editIsActive, setEditIsActive] = useState(true);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isInactiveOpen, setIsInactiveOpen] = useState(false);
  const { isAdmin, requireAdmin } = useAdmin();
  const queryClient = useQueryClient();
  const authRequiredError = "UNAUTHORIZED";

  useEffect(() => {
    if (isAdmin) {
      void queryClient.invalidateQueries({ queryKey: ["/api/player-stats"] });
    }
  }, [isAdmin, queryClient]);

  const {
    data: playerStats,
    isLoading,
    error,
  } = useQuery<PlayerCardStats[]>({
    queryKey: ["/api/player-stats"],
    queryFn: () => fetch("/api/player-stats").then((res) => res.json()),
  });

  const { data: winners = [] } = useSeasonChampions();

  // Calculate championship counts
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
    phoneNumber?: string | null;
    smsOptIn?: boolean;
    isActive?: boolean | null;
  }) => {
    const response = await fetch("/api/players", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(updatedPlayer),
    });

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error(authRequiredError);
      }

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
      if (response.status === 401) {
        throw new Error(authRequiredError);
      }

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
    },
  });

  const deletePlayerMutation = useMutation({
    mutationFn: sendDeletePlayerRequest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/player-stats"] });
    },
  });

  const handleEditPlayer = (player: PlayerCardStats) => {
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
      alert(`Error: ${error instanceof Error ? error.message : String(error)}`);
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
      alert(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingPlayer) return;

    const formData = new FormData(e.currentTarget);
    const name = formData.get("name") as string;
    const startYear = formData.get("startYear") as string;
    const phoneNumber = formData.get("phoneNumber") as string;
    const smsOptIn = formData.get("smsOptIn") === "on";
    const trimmedPhone = phoneNumber ? phoneNumber.trim() : "";

    const payload = {
      id: editingPlayer.id,
      name: name.trim(),
      startYear: startYear ? parseInt(startYear, 10) : null,
      ...(isAdmin || trimmedPhone !== "" ? { phoneNumber: trimmedPhone || null } : {}),
      smsOptIn,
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
      alert(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h2 className="text-3xl font-bold text-gray-900">Lifetime Player Statistics</h2>
        <div className="flex flex-wrap gap-4 justify-center sm:justify-start">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="w-full sm:w-[200px] flex-grow">
              <Card className="p-6 animate-pulse bg-gradient-to-br from-gray-50 to-gray-100">
                <div className="space-y-4">
                  <div className="h-6 bg-gray-200 rounded-lg w-3/4"></div>
                  <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                  <div className="h-12 bg-gray-200 rounded-lg w-full"></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="h-20 bg-gray-200 rounded-xl"></div>
                    <div className="h-20 bg-gray-200 rounded-xl"></div>
                  </div>
                </div>
              </Card>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <h2 className="text-3xl font-bold text-gray-900">Lifetime Player Statistics</h2>
        <div className="p-6 border border-red-200 rounded-xl bg-gradient-to-r from-red-50 to-rose-50">
          <p className="text-red-800 font-medium">
            Failed to load player statistics. Please try again later.
          </p>
        </div>
      </div>
    );
  }

  if (!playerStats || playerStats.length === 0) {
    return (
      <div className="space-y-6">
        <h2 className="text-3xl font-bold text-gray-900">Lifetime Player Statistics</h2>
        <div className="p-12 text-center border border-gray-200 rounded-xl bg-gradient-to-br from-gray-50 to-gray-100">
          <p className="text-gray-600 text-lg">
            No players found. Add some players to see their statistics.
          </p>
        </div>
      </div>
    );
  }

  // Split players into active and inactive (> 6 months since last game or manually inactive)
  const mainPlayers = playerStats.filter((player) =>
    isPlayerActive(player.lastGameDate, new Date(), player.isActive)
  );
  const inactivePlayers = playerStats.filter(
    (player) => !isPlayerActive(player.lastGameDate, new Date(), player.isActive)
  );

  return (
    <div className="space-y-8">
      {/* Main Players Section */}
      <div className="space-y-6">
        <h2 className="text-3xl font-bold text-gray-900">Lifetime Player Statistics</h2>
        {mainPlayers.length > 0 ? (
          <div className="flex flex-wrap gap-4 justify-center sm:justify-start">
            {mainPlayers.map((player) => (
              <div key={player.id} className="w-full sm:w-[200px] flex-grow">
                <PlayerCardItem
                  player={player}
                  onEdit={handleEditPlayer}
                  onToggleActive={handleToggleActive}
                  onDelete={handleDeletePlayer}
                  championshipCount={championshipCounts.get(player.id) || 0}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 text-center border border-gray-200 rounded-xl bg-gradient-to-br from-gray-50 to-gray-100">
            <p className="text-gray-600">No active players yet.</p>
          </div>
        )}
      </div>

      {/* Inactive Players Section */}
      {inactivePlayers.length > 0 && (
        <div className="space-y-4 pt-4 border-t border-gray-200">
          <button
            type="button"
            onClick={() => setIsInactiveOpen(!isInactiveOpen)}
            aria-expanded={isInactiveOpen}
            className="flex items-center gap-3 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg p-1 -ml-1 transition-colors"
          >
            {isInactiveOpen ? (
              <ChevronDown className="h-5 w-5 text-gray-500 group-hover:text-gray-700 transition-colors" />
            ) : (
              <ChevronRight className="h-5 w-5 text-gray-500 group-hover:text-gray-700 transition-colors" />
            )}
            <h2 className="text-2xl font-bold text-gray-700 group-hover:text-gray-900 transition-colors">
              Inactive Players
            </h2>
            <span className="text-sm font-semibold text-gray-600 bg-gray-100 px-2 py-0.5 rounded-full">
              {inactivePlayers.length}
            </span>
            <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
              Inactive &gt; 6 mos or manual
            </span>
          </button>
          {isInactiveOpen && (
            <div className="flex flex-wrap gap-4 justify-center sm:justify-start opacity-80 pt-2">
              {inactivePlayers.map((player) => (
                <div key={player.id} className="w-full sm:w-[200px] flex-grow">
                  <PlayerCardItem
                    player={player}
                    onEdit={handleEditPlayer}
                    onToggleActive={handleToggleActive}
                    onDelete={handleDeletePlayer}
                    isInactive={true}
                    championshipCount={championshipCounts.get(player.id) || 0}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Edit Player Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="bg-white border-0 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold text-gray-900">
              Edit Player
            </DialogTitle>
          </DialogHeader>
          <form
            key={`${editingPlayer?.id ?? "none"}-${editingPlayer?.phoneNumber ?? ""}`}
            onSubmit={handleEditSubmit}
            className="space-y-6"
          >
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-sm font-medium text-gray-700">
                  Name
                </Label>
                <Input
                  id="name"
                  name="name"
                  required
                  defaultValue={editingPlayer?.name || ""}
                  className="border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="startYear" className="text-sm font-medium text-gray-700">
                  Start Year
                </Label>
                <Input
                  id="startYear"
                  name="startYear"
                  type="number"
                  min="1900"
                  max="2100"
                  defaultValue={
                    editingPlayer
                      ? (new Date().getFullYear() - editingPlayer.yearsPlayed).toString()
                      : ""
                  }
                  className="border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phoneNumber" className="text-sm font-medium text-gray-700">
                  Phone Number
                </Label>
                <Input
                  id="phoneNumber"
                  name="phoneNumber"
                  type="tel"
                  placeholder={isAdmin ? "+1 555-123-4567" : "Enter phone to update (login to view current)"}
                  defaultValue={editingPlayer?.phoneNumber || ""}
                  className="border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="smsOptIn"
                  name="smsOptIn"
                  defaultChecked={Boolean(editingPlayer?.smsOptIn)}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <Label htmlFor="smsOptIn" className="text-sm font-medium text-gray-700 cursor-pointer">
                  Opt in to weekly SMS RSVP reminders
                </Label>
              </div>
              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="isActive"
                  name="isActive"
                  checked={editIsActive}
                  onChange={(e) => setEditIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <Label htmlFor="isActive" className="text-sm font-medium text-gray-700 cursor-pointer">
                  Active Player (uncheck to mark inactive)
                </Label>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1 border-gray-200 hover:bg-gray-50"
                onClick={() => setIsEditDialogOpen(false)}
                disabled={updatePlayerMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="flex-1 bg-blue-600 hover:bg-blue-700"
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
