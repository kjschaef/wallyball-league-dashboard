"use client";

import { useState, useEffect } from "react";
import { X, Plus, Minus, Calendar as CalendarIcon, Loader2, Camera, PenLine } from "lucide-react";
import { PlayerGrid, type Player } from "./record-match/PlayerGrid";
import { GameScoresEditor, type GameScoreInput } from "./record-match/GameScoresEditor";
import { WhiteboardUploadPanel } from "./WhiteboardUploadPanel";

export type { GameScoreInput };

export type RecordMatchMode = "whiteboard" | "manual";

export interface MatchPayload {
  teamOnePlayers: number[];
  teamTwoPlayers: number[];
  teamOneGamesWon: number;
  teamTwoGamesWon: number;
  date: string;
  gameScores?: GameScoreInput[];
}

interface RecordMatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (match: MatchPayload) => Promise<boolean>;
  suggestedTeams?: {
    teamOne: number[];
    teamTwo: number[];
  };
  prefilledWins?: {
    teamOneWins: number;
    teamTwoWins: number;
  };
  initialGameScores?: GameScoreInput[];
  initialMode?: RecordMatchMode;
  onWhiteboardLogged?: (count: number, date: string) => void;
}

const DEFAULT_GAME_SCORES: GameScoreInput[] = [
  { gameNumber: 1, teamOneScore: 11, teamTwoScore: 0 },
  { gameNumber: 2, teamOneScore: 0, teamTwoScore: 11 },
  { gameNumber: 3, teamOneScore: 11, teamTwoScore: 0 },
];

export function RecordMatchModal({
  isOpen,
  onClose,
  onSubmit,
  suggestedTeams,
  prefilledWins,
  initialGameScores,
  initialMode,
  onWhiteboardLogged,
}: RecordMatchModalProps) {
  const resolveMode = (): RecordMatchMode => {
    if (initialMode) return initialMode;
    if (suggestedTeams || prefilledWins || (initialGameScores && initialGameScores.length > 0)) {
      return "manual";
    }
    return "whiteboard";
  };

  const [mode, setMode] = useState<RecordMatchMode>(resolveMode);
  const [players, setPlayers] = useState<Player[]>([]);
  const [teamOnePlayers, setTeamOnePlayers] = useState<number[]>([]);
  const [teamTwoPlayers, setTeamTwoPlayers] = useState<number[]>([]);
  const [teamOneGamesWon, setTeamOneGamesWon] = useState(0);
  const [teamTwoGamesWon, setTeamTwoGamesWon] = useState(0);
  const [enableGameScores, setEnableGameScores] = useState(true);
  const [gameScores, setGameScores] = useState<GameScoreInput[]>(DEFAULT_GAME_SCORES);
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(
        initialMode ??
          (suggestedTeams || prefilledWins || (initialGameScores && initialGameScores.length > 0)
            ? "manual"
            : "whiteboard")
      );
      void fetchPlayers();
      if (suggestedTeams) {
        setTeamOnePlayers(suggestedTeams.teamOne);
        setTeamTwoPlayers(suggestedTeams.teamTwo);
      }
      if (prefilledWins) {
        setTeamOneGamesWon(prefilledWins.teamOneWins);
        setTeamTwoGamesWon(prefilledWins.teamTwoWins);
      }
      if (initialGameScores && initialGameScores.length > 0) {
        setEnableGameScores(true);
        setGameScores(initialGameScores);
      }
    }
  }, [isOpen, initialMode, suggestedTeams, prefilledWins, initialGameScores]);

  // Synchronize derived games won when gameScores are enabled
  useEffect(() => {
    if (enableGameScores) {
      const team1Wins = gameScores.filter((g) => g.teamOneScore > g.teamTwoScore).length;
      const team2Wins = gameScores.filter((g) => g.teamTwoScore > g.teamOneScore).length;
      setTeamOneGamesWon(team1Wins);
      setTeamTwoGamesWon(team2Wins);
    }
  }, [enableGameScores, gameScores]);

  const fetchPlayers = async () => {
    try {
      const response = await fetch("/api/players");
      if (response.ok) {
        const data = await response.json();
        const sortedPlayers = data.sort((a: { matches?: unknown[] }, b: { matches?: unknown[] }) => {
          const aGamesPlayed = a.matches ? a.matches.length : 0;
          const bGamesPlayed = b.matches ? b.matches.length : 0;
          return bGamesPlayed - aGamesPlayed;
        });
        setPlayers(sortedPlayers);
      }
    } catch (error) {
      console.error("Error fetching players:", error);
    }
  };

  const handleTeamOnePlayerToggle = (playerId: number) => {
    if (teamOnePlayers.includes(playerId)) {
      setTeamOnePlayers(teamOnePlayers.filter((id) => id !== playerId));
    } else if (teamOnePlayers.length < 3) {
      setTeamOnePlayers([...teamOnePlayers, playerId]);
    }
  };

  const handleTeamTwoPlayerToggle = (playerId: number) => {
    if (teamTwoPlayers.includes(playerId)) {
      setTeamTwoPlayers(teamTwoPlayers.filter((id) => id !== playerId));
    } else if (teamTwoPlayers.length < 3) {
      setTeamTwoPlayers([...teamTwoPlayers, playerId]);
    }
  };

  const handleScoreChange = (
    index: number,
    field: "teamOneScore" | "teamTwoScore",
    value: number
  ) => {
    setErrorMessage(null);
    const updated = [...gameScores];
    updated[index] = {
      ...updated[index],
      [field]: Math.max(0, value),
    };
    setGameScores(updated);
  };

  const handleAddGame = () => {
    setGameScores([
      ...gameScores,
      { gameNumber: gameScores.length + 1, teamOneScore: 11, teamTwoScore: 0 },
    ]);
  };

  const handleRemoveGame = (index: number) => {
    if (gameScores.length <= 1) return;
    setGameScores(
      gameScores.filter((_, i) => i !== index).map((g, i) => ({ ...g, gameNumber: i + 1 }))
    );
  };

  const resetForm = () => {
    setTeamOnePlayers([]);
    setTeamTwoPlayers([]);
    setTeamOneGamesWon(0);
    setTeamTwoGamesWon(0);
    setEnableGameScores(true);
    setGameScores(DEFAULT_GAME_SCORES);
    setDate(new Date().toISOString().split("T")[0]);
    setErrorMessage(null);
    setMode("whiteboard");
  };

  const handleClose = () => {
    if (isSubmitting) return;
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (isSubmitting) return;

    if (teamOnePlayers.length === 0 || teamTwoPlayers.length === 0) {
      setErrorMessage("Please select at least one player for each team");
      return;
    }

    const overlap = teamOnePlayers.some((playerId) => teamTwoPlayers.includes(playerId));
    if (overlap) {
      setErrorMessage("A player cannot be on both teams");
      return;
    }

    if (enableGameScores) {
      if (gameScores.length === 0) {
        setErrorMessage("Please add at least one game score");
        return;
      }
      for (const gs of gameScores) {
        if (gs.teamOneScore === gs.teamTwoScore) {
          setErrorMessage(
            `Game ${gs.gameNumber} is tied (${gs.teamOneScore}-${gs.teamTwoScore}). In wallyball, a game cannot end in a tie.`
          );
          return;
        }
      }
    } else if (teamOneGamesWon === 0 && teamTwoGamesWon === 0) {
      setErrorMessage("Please enter games won for at least one team");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: MatchPayload = {
        teamOnePlayers,
        teamTwoPlayers,
        teamOneGamesWon: enableGameScores
          ? gameScores.filter((g) => g.teamOneScore > g.teamTwoScore).length
          : teamOneGamesWon,
        teamTwoGamesWon: enableGameScores
          ? gameScores.filter((g) => g.teamTwoScore > g.teamOneScore).length
          : teamTwoGamesWon,
        date,
        gameScores: enableGameScores ? gameScores : undefined,
      };

      const shouldClose = await onSubmit(payload);
      if (shouldClose) {
        resetForm();
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-[#191D23]/65 backdrop-blur-[1px] flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-[12px] border-2 border-[#191D23] shadow-[4px_4px_0_#191D23] max-w-2xl w-full max-h-[90vh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="bg-[#191D23] text-white p-5 border-b-2 border-[#191D23]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-extrabold text-white">Record Match</h2>
              <p className="text-slate-300 text-xs mt-0.5">
                Upload a whiteboard photo to log all matches at once, or enter a match manually.
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="text-slate-300 hover:text-white hover:bg-white/10 p-1 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Match entry mode"
          className="grid grid-cols-2 gap-1.5 border-b-2 border-[#191D23] bg-[#F1ECE1] p-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "whiteboard"}
            onClick={() => setMode("whiteboard")}
            className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-extrabold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
              mode === "whiteboard"
                ? "bg-[#1D4ED8] text-white border-[1.5px] border-[#191D23] shadow-[2px_2px_0_#191D23]"
                : "text-[#525866] hover:bg-white/70 hover:text-[#191D23] border-[1.5px] border-transparent"
            }`}
          >
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Whiteboard Photo</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "manual"}
            onClick={() => setMode("manual")}
            className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-extrabold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
              mode === "manual"
                ? "bg-[#1D4ED8] text-white border-[1.5px] border-[#191D23] shadow-[2px_2px_0_#191D23]"
                : "text-[#525866] hover:bg-white/70 hover:text-[#191D23] border-[1.5px] border-transparent"
            }`}
          >
            <PenLine className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Manual Entry</span>
          </button>
        </div>

        {mode === "whiteboard" ? (
          <div className="p-5 sm:p-6">
            <WhiteboardUploadPanel
              knownPlayers={players}
              onLogged={onWhiteboardLogged}
              onSwitchToManual={() => setMode("manual")}
            />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
            {errorMessage && (
              <div className="p-3 bg-red-50 border-[1.5px] border-red-700 text-red-900 rounded-md text-xs font-semibold">
                {errorMessage}
              </div>
            )}

            {/* Date */}
            <div className="space-y-1.5">
              <label
                htmlFor="match-date"
                className="block text-xs font-bold uppercase tracking-wider text-[#525866]"
              >
                Date
              </label>
              <div className="flex items-center gap-2 w-full min-w-0 max-w-full px-3 py-2 border-[1.5px] border-[#191D23] bg-[#FAF7F2] rounded-md focus-within:ring-2 focus-within:ring-[#1D4ED8] overflow-hidden">
                <CalendarIcon className="text-[#525866] h-4 w-4 shrink-0 pointer-events-none" />
                <input
                  id="match-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="block flex-1 min-w-0 w-full max-w-full appearance-none bg-transparent border-0 p-0 font-mono font-semibold text-sm text-[#191D23] text-left focus:outline-none"
                  required
                />
              </div>
            </div>

            {/* Team One */}
            <div className="space-y-4">
              <PlayerGrid
                players={players}
                selectedPlayers={teamOnePlayers}
                onPlayerToggle={handleTeamOnePlayerToggle}
                maxPlayers={3}
                title="Team One"
                disabledPlayers={teamTwoPlayers}
              />
            </div>

            {/* Team Two */}
            <div className="space-y-4">
              <PlayerGrid
                players={players}
                selectedPlayers={teamTwoPlayers}
                onPlayerToggle={handleTeamTwoPlayerToggle}
                maxPlayers={3}
                title="Team Two"
                disabledPlayers={teamOnePlayers}
              />
            </div>

            {/* Detailed Scores Toggle */}
            <div className="pt-3 border-t border-[#E5DEC9]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-sm text-[#191D23]">
                    Log Individual Game Scores
                  </span>
                  <p className="text-xs text-[#525866]">
                    Record point-by-point scores for each game played (e.g. 11-9)
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enableGameScores}
                  onClick={() => setEnableGameScores(!enableGameScores)}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-[1.5px] border-[#191D23] transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${
                    enableGameScores ? "bg-[#1D4ED8]" : "bg-[#E5DFD3]"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 mt-[2px] transform rounded-full bg-white border border-[#191D23] transition duration-200 ease-in-out ${
                      enableGameScores ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Score Input Mode */}
            {enableGameScores ? (
              <GameScoresEditor
                gameScores={gameScores}
                teamOneGamesWon={teamOneGamesWon}
                teamTwoGamesWon={teamTwoGamesWon}
                onScoreChange={handleScoreChange}
                onAddGame={handleAddGame}
                onRemoveGame={handleRemoveGame}
              />
            ) : (
              <div className="grid grid-cols-2 gap-6 bg-[#F1ECE1] p-4 rounded-[10px] border-[1.5px] border-[#191D23]">
                <div className="space-y-2.5 text-center">
                  <label
                    htmlFor="team-one-score"
                    className="block text-xs font-bold uppercase tracking-wider text-[#525866]"
                  >
                    Team One Games Won
                  </label>
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setTeamOneGamesWon(Math.max(0, teamOneGamesWon - 1))}
                      disabled={teamOneGamesWon === 0}
                      className="w-9 h-9 rounded-md bg-white border-[1.5px] border-[#191D23] hover:bg-[#FAF7F2] flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      aria-label="Decrease team one games won"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <div className="flex items-center justify-center w-14 h-12 bg-[#191D23] text-[#F59E0B] rounded-md font-mono">
                      <span id="team-one-score" className="text-2xl font-extrabold">
                        {teamOneGamesWon}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTeamOneGamesWon(teamOneGamesWon + 1)}
                      className="w-9 h-9 rounded-md bg-white border-[1.5px] border-[#191D23] hover:bg-[#FAF7F2] flex items-center justify-center transition-colors"
                      aria-label="Increase team one games won"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 text-center">
                  <label
                    htmlFor="team-two-score"
                    className="block text-xs font-bold uppercase tracking-wider text-[#525866]"
                  >
                    Team Two Games Won
                  </label>
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setTeamTwoGamesWon(Math.max(0, teamTwoGamesWon - 1))}
                      disabled={teamTwoGamesWon === 0}
                      className="w-9 h-9 rounded-md bg-white border-[1.5px] border-[#191D23] hover:bg-[#FAF7F2] flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      aria-label="Decrease team two games won"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <div className="flex items-center justify-center w-14 h-12 bg-[#191D23] text-[#F59E0B] rounded-md font-mono">
                      <span id="team-two-score" className="text-2xl font-extrabold">
                        {teamTwoGamesWon}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTeamTwoGamesWon(teamTwoGamesWon + 1)}
                      className="w-9 h-9 rounded-md bg-white border-[1.5px] border-[#191D23] hover:bg-[#FAF7F2] flex items-center justify-center transition-colors"
                      aria-label="Increase team two games won"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="varsity-btn w-full bg-[#1D4ED8] text-white py-3.5 rounded-md font-display font-extrabold text-base hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-60 flex items-center justify-center cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" aria-hidden="true" />
                  Recording...
                </>
              ) : (
                "Record Match"
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
