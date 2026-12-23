"use client";

import { useState, useMemo } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Loader2, RotateCcw } from "lucide-react";
import type { WhiteboardMatch } from "../../lib/whiteboard";
import { PlayerGrid, type Player } from "./PlayerGrid";
import { GameScoresEditor } from "./GameScoresEditor";
import { WhiteboardMatchAlerts } from "./WhiteboardMatchAlerts";
import { WhiteboardMatchTabs } from "./WhiteboardMatchTabs";
import {
  buildInitialManualReviewState,
  buildWhiteboardLogPayload,
  validateManualMatch,
  type EditableManualMatch,
  type TeamKey,
} from "./whiteboardManualModel";

interface WhiteboardManualReviewProps {
  matches: WhiteboardMatch[];
  initialDate: string;
  roster: string[];
  knownPlayers: Player[];
  previewUrl?: string | null;
  onEnlargePhoto?: () => void;
  onLogged?: (count: number, date: string) => void;
  onUploadAnother?: () => void;
}

export function WhiteboardManualReview({
  matches,
  initialDate,
  roster,
  knownPlayers,
  previewUrl,
  onEnlargePhoto,
  onLogged,
  onUploadAnother,
}: WhiteboardManualReviewProps) {
  const initialState = useMemo(
    () => buildInitialManualReviewState(matches, knownPlayers, roster),
    // Initialize once per parsed upload instance (parent keys on upload result)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [date, setDate] = useState(initialDate);
  const [rosterPlayers, setRosterPlayers] = useState<Player[]>(initialState.rosterPlayers);
  const [editableMatches, setEditableMatches] = useState<EditableManualMatch[]>(
    initialState.editableMatches
  );
  const [activeIndex, setActiveIndex] = useState(initialState.initialActiveIndex);
  const [newPlayers, setNewPlayers] = useState<string[]>([]);
  const [nextNewId, setNextNewId] = useState(-1000);
  const [isLogging, setIsLogging] = useState(false);
  const [loggedCount, setLoggedCount] = useState<number | null>(null);
  const [logError, setLogError] = useState<string | null>(null);

  const validations = useMemo(
    () => editableMatches.map((m) => validateManualMatch(m)),
    [editableMatches]
  );

  const allUnknownNames = useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    for (const m of editableMatches) {
      if (!m.played) continue;
      for (const u of m.unresolvedPlayers) {
        if (u.confidence !== "unknown") continue;
        const key = u.raw.trim().toLowerCase();
        if (key && !seen.has(key)) {
          seen.add(key);
          names.push(u.raw.trim());
        }
      }
    }
    return names;
  }, [editableMatches]);

  const playedCount = editableMatches.filter((m) => m.played).length;
  const totalBlockingErrors = validations.reduce(
    (sum, v, idx) => sum + (editableMatches[idx].played ? v.blockingErrors.length : 0),
    0
  );

  const activeMatch = editableMatches[activeIndex];
  const activeValidation = validations[activeIndex];

  const pushToTeam = (team: TeamKey, t1: number[], t2: number[], id: number) => {
    const target = team === "teamOne" ? t1 : t2;
    const other = team === "teamOne" ? t2 : t1;
    if (target.length < 3 && !target.includes(id) && !other.includes(id)) target.push(id);
  };

  const getOrCreatePlayerId = (name: string): number => {
    const trimmed = name.trim();
    const key = trimmed.toLowerCase();
    const existing = rosterPlayers.find((p) => p.name.trim().toLowerCase() === key);
    if (existing) return existing.id;
    const id = nextNewId;
    setNextNewId((prev) => prev - 1);
    setRosterPlayers((prev) => [...prev, { id, name: trimmed, isActive: true }]);
    return id;
  };

  const addUnknownPlayers = (namesToAdd: string[]) => {
    const cleaned = namesToAdd.map((n) => n.trim()).filter(Boolean);
    if (cleaned.length === 0) return;

    const idByLower = new Map(rosterPlayers.map((p) => [p.name.trim().toLowerCase(), p.id]));
    const newRecords: Player[] = [];
    const newNames: string[] = [];
    let currentNextId = nextNewId;

    for (const name of cleaned) {
      const key = name.toLowerCase();
      if (!idByLower.has(key)) {
        const id = currentNextId--;
        idByLower.set(key, id);
        newRecords.push({ id, name, isActive: true });
      }
      if (!newPlayers.some((n) => n.trim().toLowerCase() === key)) {
        newNames.push(name);
      }
    }

    if (newRecords.length > 0) {
      setNextNewId(currentNextId);
      setRosterPlayers((prev) => [...prev, ...newRecords]);
    }
    if (newNames.length > 0) {
      setNewPlayers((prev) => [...prev, ...newNames]);
    }

    const keys = new Set(cleaned.map((n) => n.toLowerCase()));
    setEditableMatches((prev) =>
      prev.map((m) => {
        const t1 = [...m.teamOneIds];
        const t2 = [...m.teamTwoIds];
        for (const u of m.unresolvedPlayers) {
          if (u.confidence !== "unknown") continue;
          const id = idByLower.get(u.raw.trim().toLowerCase());
          if (id !== undefined) pushToTeam(u.team, t1, t2, id);
        }
        return {
          ...m,
          teamOneIds: t1,
          teamTwoIds: t2,
          unresolvedPlayers: m.unresolvedPlayers.filter(
            (u) => !(u.confidence === "unknown" && keys.has(u.raw.trim().toLowerCase()))
          ),
        };
      })
    );
  };

  const resolveAmbiguous = (unresolvedId: string, team: TeamKey, candidate: string) => {
    const playerId = getOrCreatePlayerId(candidate);
    setEditableMatches((prev) =>
      prev.map((m, idx) => {
        if (idx !== activeIndex) return m;
        const t1 = [...m.teamOneIds];
        const t2 = [...m.teamTwoIds];
        pushToTeam(team, t1, t2, playerId);
        return {
          ...m,
          teamOneIds: t1,
          teamTwoIds: t2,
          unresolvedPlayers: m.unresolvedPlayers.filter((u) => u.id !== unresolvedId),
        };
      })
    );
  };

  const dismissUnresolved = (unresolvedId: string) => {
    setEditableMatches((prev) =>
      prev.map((m, idx) =>
        idx === activeIndex
          ? { ...m, unresolvedPlayers: m.unresolvedPlayers.filter((u) => u.id !== unresolvedId) }
          : m
      )
    );
  };

  const handleTogglePlayer = (team: TeamKey, playerId: number) => {
    const toggledName = rosterPlayers.find((p) => p.id === playerId)?.name.trim().toLowerCase();
    setEditableMatches((prev) =>
      prev.map((m, idx) => {
        if (idx !== activeIndex) return m;
        const field = team === "teamOne" ? "teamOneIds" : "teamTwoIds";
        const current = m[field];
        if (current.includes(playerId)) {
          return { ...m, [field]: current.filter((id) => id !== playerId) };
        }
        if (current.length >= 3) return m;
        const unresolvedPlayers = toggledName
          ? m.unresolvedPlayers.filter(
              (u) =>
                !(
                  u.team === team &&
                  u.confidence === "ambiguous" &&
                  u.candidates.some((c) => c.trim().toLowerCase() === toggledName)
                )
            )
          : m.unresolvedPlayers;
        return { ...m, [field]: [...current, playerId], unresolvedPlayers };
      })
    );
  };

  const handleTogglePlayed = (checked: boolean) => {
    setEditableMatches((prev) =>
      prev.map((m, idx) => {
        if (idx !== activeIndex) return m;
        const gameScores =
          checked && m.gameScores.length === 0
            ? [{ gameNumber: 1, teamOneScore: 11, teamTwoScore: 0 }]
            : m.gameScores;
        return { ...m, played: checked, gameScores };
      })
    );
  };

  const handleScoreChange = (gi: number, field: "teamOneScore" | "teamTwoScore", value: number) => {
    setLogError(null);
    setEditableMatches((prev) =>
      prev.map((m, idx) =>
        idx === activeIndex
          ? {
              ...m,
              gameScores: m.gameScores.map((g, i) =>
                i === gi ? { ...g, [field]: Math.max(0, value) } : g
              ),
            }
          : m
      )
    );
  };

  const handleAddGame = () => {
    setEditableMatches((prev) =>
      prev.map((m, idx) =>
        idx === activeIndex
          ? {
              ...m,
              gameScores: [
                ...m.gameScores,
                { gameNumber: m.gameScores.length + 1, teamOneScore: 11, teamTwoScore: 0 },
              ],
            }
          : m
      )
    );
  };

  const handleRemoveGame = (gi: number) => {
    setEditableMatches((prev) =>
      prev.map((m, idx) =>
        idx === activeIndex && m.gameScores.length > 1
          ? {
              ...m,
              gameScores: m.gameScores
                .filter((_, i) => i !== gi)
                .map((g, i) => ({ ...g, gameNumber: i + 1 })),
            }
          : m
      )
    );
  };

  const handleConfirm = async () => {
    if (playedCount === 0 || totalBlockingErrors > 0 || isLogging) return;
    setIsLogging(true);
    setLogError(null);
    try {
      const payload = buildWhiteboardLogPayload(date, editableMatches, rosterPlayers, newPlayers);
      const response = await fetch("/api/chatbot/whiteboard/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to log matches");
      const count = data.logged?.length ?? playedCount;
      setLoggedCount(count);
      onLogged?.(count, date);
    } catch (error) {
      console.error("Failed to log whiteboard matches:", error);
      setLogError(error instanceof Error ? error.message : "Failed to log matches");
    } finally {
      setIsLogging(false);
    }
  };

  if (loggedCount !== null) {
    return (
      <div className="rounded-[12px] border-2 border-[#15803D] bg-[#DCFCE7] p-5 text-center space-y-3">
        <p className="text-sm font-extrabold text-[#14532D]">
          Logged {loggedCount} match{loggedCount !== 1 ? "es" : ""} for {date}.
        </p>
        <p className="text-xs font-medium text-[#166534]">
          Unplayed matchups (if any) were skipped.
        </p>
        {onUploadAnother && (
          <button
            type="button"
            onClick={onUploadAnother}
            className="inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-[#191D23] bg-white px-4 py-2 text-xs font-bold text-[#191D23] hover:bg-[#FAF7F2] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Another Photo
          </button>
        )}
      </div>
    );
  }

  const teamOneGamesWon = activeMatch
    ? activeMatch.gameScores.filter((g) => g.teamOneScore > g.teamTwoScore).length
    : 0;
  const teamTwoGamesWon = activeMatch
    ? activeMatch.gameScores.filter((g) => g.teamTwoScore > g.teamOneScore).length
    : 0;
  return (
    <div className="space-y-5">
      {/* Date */}
      <div className="space-y-1.5">
        <label
          htmlFor="whiteboard-date"
          className="block text-xs font-bold uppercase tracking-wider text-[#525866]"
        >
          Date
        </label>
        <div className="flex items-center gap-2 w-full min-w-0 max-w-full px-3 py-2 border-[1.5px] border-[#191D23] bg-[#FAF7F2] rounded-md focus-within:ring-2 focus-within:ring-[#1D4ED8] overflow-hidden">
          <CalendarIcon className="text-[#525866] h-4 w-4 shrink-0 pointer-events-none" />
          <input
            id="whiteboard-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="block flex-1 min-w-0 w-full max-w-full appearance-none bg-transparent border-0 p-0 font-mono font-semibold text-sm text-[#191D23] text-left focus:outline-none"
          />
        </div>
      </div>

      {allUnknownNames.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-[1.5px] border-amber-500 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950">
          <span>
            {allUnknownNames.length} players ({allUnknownNames.join(", ")}) are not on the roster yet.
          </span>
          <button
            type="button"
            onClick={() => addUnknownPlayers(allUnknownNames)}
            className="rounded-md border border-amber-600 bg-white px-2.5 py-1 text-xs font-bold text-amber-950 hover:bg-amber-100 cursor-pointer"
          >
            + Add all {allUnknownNames.length} to roster
          </button>
        </div>
      )}

      <WhiteboardMatchTabs
        matches={editableMatches}
        validations={validations}
        activeIndex={activeIndex}
        onSelectIndex={setActiveIndex}
      />

      {activeMatch && activeValidation && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DEC9] pb-3">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="font-display text-lg font-extrabold text-[#191D23]">
                Match {activeMatch.matchNumber}
                {!activeMatch.played && (
                  <span className="ml-2 text-xs font-semibold text-[#525866]">
                    (Unplayed — skipped)
                  </span>
                )}
              </h3>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#191D23] cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeMatch.played}
                  onChange={(e) => handleTogglePlayed(e.target.checked)}
                />
                <span>Played (has scores)</span>
              </label>
            </div>
            {editableMatches.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                  disabled={activeIndex === 0}
                  aria-label="Previous match"
                  className="inline-flex items-center gap-0.5 rounded border-[1.5px] border-[#191D23]/40 bg-white px-2 py-1 text-xs font-bold text-[#191D23] hover:bg-[#FAF7F2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) => Math.min(editableMatches.length - 1, prev + 1))
                  }
                  disabled={activeIndex === editableMatches.length - 1}
                  aria-label="Next match"
                  className="inline-flex items-center gap-0.5 rounded border-[1.5px] border-[#191D23]/40 bg-white px-2 py-1 text-xs font-bold text-[#191D23] hover:bg-[#FAF7F2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          <WhiteboardMatchAlerts
            match={activeMatch}
            validation={activeValidation}
            previewUrl={previewUrl}
            onEnlargePhoto={onEnlargePhoto}
            onAddUnknownPlayer={(raw) => addUnknownPlayers([raw])}
            onResolveAmbiguous={resolveAmbiguous}
            onDismissUnresolved={dismissUnresolved}
          />

          <PlayerGrid
            players={rosterPlayers}
            selectedPlayers={activeMatch.teamOneIds}
            onPlayerToggle={(id) => handleTogglePlayer("teamOne", id)}
            maxPlayers={3}
            title="Team One"
            disabledPlayers={activeMatch.teamTwoIds}
          />
          <PlayerGrid
            players={rosterPlayers}
            selectedPlayers={activeMatch.teamTwoIds}
            onPlayerToggle={(id) => handleTogglePlayer("teamTwo", id)}
            maxPlayers={3}
            title="Team Two"
            disabledPlayers={activeMatch.teamOneIds}
          />

          {activeMatch.played ? (
            <GameScoresEditor
              gameScores={activeMatch.gameScores}
              teamOneGamesWon={teamOneGamesWon}
              teamTwoGamesWon={teamTwoGamesWon}
              onScoreChange={handleScoreChange}
              onAddGame={handleAddGame}
              onRemoveGame={handleRemoveGame}
              gameIssues={activeValidation.gameIssues}
            />
          ) : (
            <div className="rounded-[10px] border-[1.5px] border-dashed border-[#191D23]/30 bg-[#FAF7F2] p-4 text-xs text-[#525866]">
              No scores were read on the board for this matchup, so it will be skipped. Check
              &quot;Played (has scores)&quot; above to enter scores manually.
            </div>
          )}
        </div>
      )}

      {logError && (
        <div
          role="alert"
          className="rounded-md border-[1.5px] border-red-700 bg-red-50 p-3 text-xs font-semibold text-red-900"
        >
          {logError}
        </div>
      )}

      <button
        type="button"
        onClick={handleConfirm}
        disabled={isLogging || playedCount === 0 || totalBlockingErrors > 0}
        className="varsity-btn w-full bg-[#1D4ED8] text-white py-3.5 rounded-md font-display font-extrabold text-base hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
      >
        {isLogging ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            Logging…
          </>
        ) : playedCount === 0 ? (
          "No played matches selected"
        ) : totalBlockingErrors > 0 ? (
          "Fix flagged issues before logging"
        ) : (
          `Confirm & log ${playedCount} match${playedCount !== 1 ? "es" : ""} for ${date}`
        )}
      </button>
    </div>
  );
}
