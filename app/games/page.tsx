"use client";

import { useState, useEffect, useCallback } from "react";
import { Calendar, Search, X } from "lucide-react";
import { useAdmin } from "../components/AdminProvider";
import { useAppActions } from "../components/AppActionsProvider";
import { GameHistory, type MatchHistoryItem } from "../components/GameHistory";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../components/ui/alert-dialog";

export default function GamesPage() {
  const [matches, setMatches] = useState<MatchHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [playerFilter, setPlayerFilter] = useState("");
  const [upsetsOnly, setUpsetsOnly] = useState(false);
  const [matchPendingDelete, setMatchPendingDelete] = useState<number | null>(null);
  const { isAdmin, requireAdmin } = useAdmin();
  const { refreshKey, showToast } = useAppActions();

  const fetchAllMatches = useCallback(async () => {
    try {
      const response = await fetch("/api/matches");
      if (!response.ok) {
        throw new Error("Failed to fetch matches");
      }
      const data = await response.json();
      setMatches(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Error fetching matches:", error);
      showToast("Error fetching match data. Please try again later.", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void fetchAllMatches();
  }, [fetchAllMatches, refreshKey]);

  const filteredMatches = matches.filter((match) => {
    if (upsetsOnly && !match.eloDetails?.isUpset) return false;

    const matchDate = new Date(match.date);
    if (fromDate) {
      const fromDateTime = new Date(fromDate);
      if (matchDate < fromDateTime) return false;
    }
    if (toDate) {
      const toDateTime = new Date(toDate);
      toDateTime.setHours(23, 59, 59, 999);
      if (matchDate > toDateTime) return false;
    }

    if (playerFilter) {
      const searchTerm = playerFilter.toLowerCase();
      const allPlayers = [...match.teamOnePlayers, ...match.teamTwoPlayers];
      const hasPlayer = allPlayers.some((player) =>
        player.toLowerCase().includes(searchTerm)
      );
      if (!hasPlayer) return false;
    }

    return true;
  });

  const sortedMatches = [...filteredMatches].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  const confirmDeleteMatch = async () => {
    if (matchPendingDelete === null) return;
    const matchId = matchPendingDelete;
    setMatchPendingDelete(null);

    const submit = async () => {
      const response = await fetch(`/api/matches/${matchId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error("UNAUTHORIZED");
        }
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to delete match");
      }

      await fetchAllMatches();
      showToast("Match deleted.", "success");
    };

    try {
      await requireAdmin(submit);
    } catch (error: unknown) {
      console.error("Error deleting match:", error);
      showToast(
        `Failed to delete match: ${error instanceof Error ? error.message : "Unknown error"}`,
        "error"
      );
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-56 bg-[#F1ECE1] rounded animate-pulse" />
        <div className="h-20 varsity-card-sm animate-pulse" />
        <div className="h-20 varsity-card-sm animate-pulse" />
        <div className="h-20 varsity-card-sm animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <div className="flex flex-col gap-4 pb-4 border-b-2 border-[#191D23]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#191D23]">
              Match History
            </h1>
            <p className="text-xs text-[#525866] mt-0.5">
              Unified box scores and rating impact{isAdmin ? " · Admin delete unlocked" : ""}
            </p>
          </div>
          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[#191D23] text-[#F59E0B]">
            {sortedMatches.length} / {matches.length} Matches
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Player Search Filter */}
          <div className="relative flex-1 min-w-[180px] sm:flex-initial">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#525866]" />
            <input
              type="text"
              value={playerFilter}
              onChange={(e) => setPlayerFilter(e.target.value)}
              className="pl-9 pr-8 py-2 border-[1.5px] border-[#191D23] rounded-md text-xs font-semibold bg-white text-[#191D23] placeholder:text-[#525866]/70 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] w-full sm:w-52"
              placeholder="Filter by player..."
            />
            {playerFilter && (
              <button
                type="button"
                onClick={() => setPlayerFilter("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 hover:bg-[#F1ECE1] rounded-full"
                title="Clear search"
                aria-label="Clear player filter"
              >
                <X className="h-3 w-3 text-[#525866]" />
              </button>
            )}
          </div>

          {/* Date Range Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="h-4 w-4 text-[#525866] hidden sm:block" />
            <input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-2 border-[1.5px] border-[#191D23] rounded-md text-xs font-mono font-semibold bg-white text-[#191D23] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
            <span className="text-xs font-bold text-[#525866]">to</span>
            <input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-2 border-[1.5px] border-[#191D23] rounded-md text-xs font-mono font-semibold bg-white text-[#191D23] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          {/* Upsets Only Toggle */}
          <button
            type="button"
            aria-pressed={upsetsOnly}
            onClick={() => setUpsetsOnly((prev) => !prev)}
            className={`px-3 py-2 rounded-md text-xs font-bold border-[1.5px] border-[#191D23] transition-colors cursor-pointer ${
              upsetsOnly
                ? "bg-[#F59E0B] text-[#191D23] shadow-[2px_2px_0_#191D23]"
                : "bg-white text-[#191D23] hover:bg-[#F1ECE1]"
            }`}
          >
            Upsets Only
          </button>

          {(playerFilter || fromDate || toDate || upsetsOnly) && (
            <button
              type="button"
              onClick={() => {
                setPlayerFilter("");
                setFromDate("");
                setToDate("");
                setUpsetsOnly(false);
              }}
              className="text-xs font-bold text-[#1D4ED8] hover:underline px-1.5"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Unified Box Score History */}
      <GameHistory
        games={sortedMatches}
        showAdminActions={isAdmin}
        onDeleteMatch={(id) => setMatchPendingDelete(id)}
      />

      {/* Styled Delete Confirmation Dialog */}
      <AlertDialog
        open={matchPendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setMatchPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Match</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this match? This action cannot be undone and will recalculate rankings.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmDeleteMatch()}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
