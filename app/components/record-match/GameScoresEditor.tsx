"use client";

import { Plus, Minus, Trash2, AlertCircle, AlertTriangle } from "lucide-react";

export interface GameScoreInput {
  gameNumber: number;
  teamOneScore: number;
  teamTwoScore: number;
}

export interface GameScoreIssue {
  severity: "error" | "warning";
  message: string;
}

interface GameScoresEditorProps {
  gameScores: GameScoreInput[];
  teamOneGamesWon: number;
  teamTwoGamesWon: number;
  onScoreChange: (index: number, field: "teamOneScore" | "teamTwoScore", value: number) => void;
  onAddGame: () => void;
  onRemoveGame: (index: number) => void;
  gameIssues?: Record<number, GameScoreIssue>;
}

export function GameScoresEditor({
  gameScores,
  teamOneGamesWon,
  teamTwoGamesWon,
  onScoreChange,
  onAddGame,
  onRemoveGame,
  gameIssues,
}: GameScoresEditorProps) {
  return (
    <div className="space-y-3 bg-[#F1ECE1] p-4 rounded-[10px] border-[1.5px] border-[#191D23]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-display font-extrabold text-sm text-[#191D23]">Game Scores</h4>
        <div className="text-xs font-bold text-[#191D23] flex items-center gap-2">
          <span>Calculated Match Result:</span>
          <span className="font-mono font-extrabold bg-[#191D23] text-[#F59E0B] px-2.5 py-0.5 rounded">
            {teamOneGamesWon} - {teamTwoGamesWon}
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {gameScores.map((game, idx) => {
          const t1Wins = game.teamOneScore > game.teamTwoScore;
          const t2Wins = game.teamTwoScore > game.teamOneScore;
          const issue = gameIssues?.[idx];
          const cardClasses =
            issue?.severity === "error"
              ? "border-red-700 bg-red-50/40"
              : issue?.severity === "warning"
                ? "border-amber-600 bg-amber-50/40"
                : "border-[#191D23] bg-white";
          return (
            <div
              key={idx}
              className={`p-3 rounded-lg border-[1.5px] space-y-2 ${cardClasses}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="font-mono font-bold text-xs uppercase text-[#191D23] sm:w-20">
                  Game {game.gameNumber}
                </div>

                {/* Team 1 Score controls */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[#525866] sm:hidden">T1:</span>
                  <button
                    type="button"
                    onClick={() => onScoreChange(idx, "teamOneScore", game.teamOneScore - 1)}
                    className="w-8 h-8 rounded bg-[#FAF7F2] border border-[#191D23]/40 hover:bg-[#F1ECE1] flex items-center justify-center font-bold"
                    aria-label={`Decrease Team 1 score for Game ${game.gameNumber}`}
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <input
                    type="number"
                    min="0"
                    value={game.teamOneScore}
                    onChange={(e) =>
                      onScoreChange(idx, "teamOneScore", parseInt(e.target.value, 10) || 0)
                    }
                    className={`w-14 text-center py-1 border-[1.5px] rounded font-mono font-extrabold ${
                      t1Wins
                        ? "border-[#15803D] bg-[#DCFCE7] text-[#14532D]"
                        : "border-[#191D23]/30 bg-white text-[#191D23]"
                    }`}
                    aria-label={`Team 1 score for Game ${game.gameNumber}`}
                  />
                  <button
                    type="button"
                    onClick={() => onScoreChange(idx, "teamOneScore", game.teamOneScore + 1)}
                    className="w-8 h-8 rounded bg-[#FAF7F2] border border-[#191D23]/40 hover:bg-[#F1ECE1] flex items-center justify-center font-bold"
                    aria-label={`Increase Team 1 score for Game ${game.gameNumber}`}
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onScoreChange(idx, "teamOneScore", 11)}
                    className={`px-2 py-1 text-xs font-mono font-bold rounded border-[1.5px] ${
                      game.teamOneScore === 11
                        ? "bg-[#1D4ED8] text-white border-[#191D23]"
                        : "bg-[#FAF7F2] text-[#191D23] border-[#191D23]/40 hover:bg-[#F1ECE1]"
                    }`}
                    title="Set to 11"
                  >
                    11
                  </button>
                </div>

                <span className="text-[#525866] font-bold text-xs uppercase text-center">vs</span>

                {/* Team 2 Score controls */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[#525866] sm:hidden">T2:</span>
                  <button
                    type="button"
                    onClick={() => onScoreChange(idx, "teamTwoScore", game.teamTwoScore - 1)}
                    className="w-8 h-8 rounded bg-[#FAF7F2] border border-[#191D23]/40 hover:bg-[#F1ECE1] flex items-center justify-center font-bold"
                    aria-label={`Decrease Team 2 score for Game ${game.gameNumber}`}
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <input
                    type="number"
                    min="0"
                    value={game.teamTwoScore}
                    onChange={(e) =>
                      onScoreChange(idx, "teamTwoScore", parseInt(e.target.value, 10) || 0)
                    }
                    className={`w-14 text-center py-1 border-[1.5px] rounded font-mono font-extrabold ${
                      t2Wins
                        ? "border-[#15803D] bg-[#DCFCE7] text-[#14532D]"
                        : "border-[#191D23]/30 bg-white text-[#191D23]"
                    }`}
                    aria-label={`Team 2 score for Game ${game.gameNumber}`}
                  />
                  <button
                    type="button"
                    onClick={() => onScoreChange(idx, "teamTwoScore", game.teamTwoScore + 1)}
                    className="w-8 h-8 rounded bg-[#FAF7F2] border border-[#191D23]/40 hover:bg-[#F1ECE1] flex items-center justify-center font-bold"
                    aria-label={`Increase Team 2 score for Game ${game.gameNumber}`}
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onScoreChange(idx, "teamTwoScore", 11)}
                    className={`px-2 py-1 text-xs font-mono font-bold rounded border-[1.5px] ${
                      game.teamTwoScore === 11
                        ? "bg-[#1D4ED8] text-white border-[#191D23]"
                        : "bg-[#FAF7F2] text-[#191D23] border-[#191D23]/40 hover:bg-[#F1ECE1]"
                    }`}
                    title="Set to 11"
                  >
                    11
                  </button>
                </div>

                {/* Remove Game */}
                {gameScores.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveGame(idx)}
                    className="p-1.5 text-[#525866] hover:text-red-700 transition-colors self-end sm:self-center"
                    aria-label={`Remove Game ${game.gameNumber}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              {issue && (
                <div
                  data-testid={`game-issue-${game.gameNumber}`}
                  role={issue.severity === "error" ? "alert" : "status"}
                  className={`flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
                    issue.severity === "error"
                      ? "border-red-300 bg-red-50 text-red-900"
                      : "border-amber-300 bg-amber-50 text-amber-900"
                  }`}
                >
                  {issue.severity === "error" ? (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                  )}
                  <span>{issue.message}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onAddGame}
        className="w-full py-2 bg-white border-[1.5px] border-dashed border-[#191D23]/50 hover:border-[#191D23] text-[#191D23] rounded-md text-xs font-bold transition-colors flex items-center justify-center gap-1"
      >
        <Plus className="h-3.5 w-3.5" /> Add Game
      </button>
    </div>
  );
}
