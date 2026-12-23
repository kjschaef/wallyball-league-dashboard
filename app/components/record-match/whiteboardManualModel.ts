import type { LogPayload, WhiteboardMatch } from "../../lib/whiteboard";
import type { GameScoreInput, GameScoreIssue } from "./GameScoresEditor";
import type { Player } from "./PlayerGrid";

export type TeamKey = "teamOne" | "teamTwo";

export interface UnresolvedPlayerIssue {
  id: string;
  raw: string;
  team: TeamKey;
  confidence: "unknown" | "ambiguous";
  candidates: string[];
}

export interface FuzzyPlayerNote {
  id: string;
  raw: string;
  matchedName: string;
  matchedPlayerId: number;
  team: TeamKey;
}

export interface EditableManualMatch {
  matchNumber: number;
  played: boolean;
  teamOneIds: number[];
  teamTwoIds: number[];
  gameScores: GameScoreInput[];
  unresolvedPlayers: UnresolvedPlayerIssue[];
  fuzzyNotes: FuzzyPlayerNote[];
  visionNotes: string[];
}

export interface MatchValidationSummary {
  blockingErrors: Array<{
    id: string;
    message: string;
    unresolved?: UnresolvedPlayerIssue;
  }>;
  warnings: Array<{
    id: string;
    message: string;
  }>;
  gameIssues: Record<number, GameScoreIssue>;
}

function isPlayerRecordActive(player: Player): boolean {
  return player.isActive !== false && !player.deletedAt;
}

function findPlayerByName(players: Player[], name: string): Player | undefined {
  const target = name.trim().toLowerCase();
  if (!target) return undefined;
  return (
    players.find((p) => isPlayerRecordActive(p) && p.name.trim().toLowerCase() === target) ??
    players.find((p) => p.name.trim().toLowerCase() === target)
  );
}

export function buildInitialManualReviewState(
  matches: WhiteboardMatch[],
  knownPlayers: Player[],
  roster: string[]
): {
  rosterPlayers: Player[];
  editableMatches: EditableManualMatch[];
  initialActiveIndex: number;
} {
  const rosterPlayers: Player[] = [...knownPlayers];
  const seenNames = new Set(rosterPlayers.map((p) => p.name.trim().toLowerCase()));
  let nextSyntheticId = -1;

  const ensurePlayer = (name: string) => {
    const trimmed = name.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seenNames.has(key)) return;
    seenNames.add(key);
    rosterPlayers.push({ id: nextSyntheticId--, name: trimmed, isActive: true });
  };

  for (const name of roster) {
    ensurePlayer(name);
  }
  for (const m of matches) {
    for (const p of [...m.teamOne.players, ...m.teamTwo.players]) {
      if (p.matched) ensurePlayer(p.matched);
    }
  }

  const editableMatches: EditableManualMatch[] = matches.map((m, mi) => {
    const teamOneIds: number[] = [];
    const teamTwoIds: number[] = [];
    const unresolvedPlayers: UnresolvedPlayerIssue[] = [];
    const fuzzyNotes: FuzzyPlayerNote[] = [];

    const processTeam = (team: TeamKey, players: WhiteboardMatch["teamOne"]["players"]) => {
      const targetIds = team === "teamOne" ? teamOneIds : teamTwoIds;
      const otherIds = team === "teamOne" ? teamTwoIds : teamOneIds;

      players.forEach((p, pi) => {
        if (p.matched) {
          const found = findPlayerByName(rosterPlayers, p.matched);
          if (found) {
            if (
              targetIds.length < 3 &&
              !targetIds.includes(found.id) &&
              !otherIds.includes(found.id)
            ) {
              targetIds.push(found.id);
            }
            if (p.confidence === "fuzzy") {
              fuzzyNotes.push({
                id: `fuzzy-${mi}-${team}-${pi}-${p.raw}`,
                raw: p.raw,
                matchedName: found.name,
                matchedPlayerId: found.id,
                team,
              });
            }
            return;
          }
        }
        unresolvedPlayers.push({
          id: `unresolved-${mi}-${team}-${pi}-${p.raw}`,
          raw: p.raw,
          team,
          confidence: p.confidence === "ambiguous" ? "ambiguous" : "unknown",
          candidates: Array.isArray(p.candidates) ? p.candidates : [],
        });
      });
    };

    processTeam("teamOne", m.teamOne.players);
    processTeam("teamTwo", m.teamTwo.players);

    return {
      matchNumber: m.matchNumber,
      played: m.played,
      teamOneIds,
      teamTwoIds,
      gameScores: m.games.map((g, gi) => ({
        gameNumber: gi + 1,
        teamOneScore: g.teamOneScore,
        teamTwoScore: g.teamTwoScore,
      })),
      unresolvedPlayers,
      fuzzyNotes,
      visionNotes: Array.isArray(m.visionNotes) ? [...m.visionNotes] : [],
    };
  });

  const firstFlaggedIndex = editableMatches.findIndex(
    (m) => m.played && validateManualMatch(m).blockingErrors.length > 0
  );

  return {
    rosterPlayers,
    editableMatches,
    initialActiveIndex: firstFlaggedIndex >= 0 ? firstFlaggedIndex : 0,
  };
}

export function validateManualMatch(match: EditableManualMatch): MatchValidationSummary {
  const blockingErrors: MatchValidationSummary["blockingErrors"] = [];
  const warnings: MatchValidationSummary["warnings"] = [];
  const gameIssues: Record<number, GameScoreIssue> = {};

  if (!match.played) {
    return { blockingErrors, warnings, gameIssues };
  }

  for (const u of match.unresolvedPlayers) {
    const teamNum = u.team === "teamOne" ? "1" : "2";
    const teamWord = u.team === "teamOne" ? "One" : "Two";
    const message =
      u.confidence === "ambiguous"
        ? `Team ${teamNum}: "${u.raw}" could be ${u.candidates.join(" or ")} — pick one below or tap them in Team ${teamWord}.`
        : `Team ${teamNum}: "${u.raw}" could not be matched to a roster player — select them below, add as a new player, or dismiss.`;
    blockingErrors.push({ id: u.id, message, unresolved: u });
  }

  if (match.teamOneIds.length === 0) {
    blockingErrors.push({
      id: `team1-empty-${match.matchNumber}`,
      message: "Team 1 needs at least one player selected.",
    });
  } else if (match.teamOneIds.length > 3) {
    blockingErrors.push({
      id: `team1-max-${match.matchNumber}`,
      message: "Team 1 cannot have more than 3 players.",
    });
  }

  if (match.teamTwoIds.length === 0) {
    blockingErrors.push({
      id: `team2-empty-${match.matchNumber}`,
      message: "Team 2 needs at least one player selected.",
    });
  } else if (match.teamTwoIds.length > 3) {
    blockingErrors.push({
      id: `team2-max-${match.matchNumber}`,
      message: "Team 2 cannot have more than 3 players.",
    });
  }

  if (match.teamOneIds.some((id) => match.teamTwoIds.includes(id))) {
    blockingErrors.push({
      id: `teams-overlap-${match.matchNumber}`,
      message: "A player cannot be on both teams.",
    });
  }

  if (match.gameScores.length === 0) {
    blockingErrors.push({
      id: `games-empty-${match.matchNumber}`,
      message: 'At least one game score is required (or uncheck "Played" to skip this match).',
    });
  } else {
    match.gameScores.forEach((g, idx) => {
      if (
        !Number.isInteger(g.teamOneScore) ||
        !Number.isInteger(g.teamTwoScore) ||
        g.teamOneScore < 0 ||
        g.teamTwoScore < 0
      ) {
        const message = `Game ${g.gameNumber} has an invalid or unreadable score — enter non-negative whole numbers.`;
        blockingErrors.push({ id: `game-err-${match.matchNumber}-${idx}`, message });
        gameIssues[idx] = { severity: "error", message };
      } else if (g.teamOneScore === g.teamTwoScore) {
        const message = `Game ${g.gameNumber} is tied (${g.teamOneScore}-${g.teamTwoScore}) — in wallyball, a game cannot end in a tie.`;
        blockingErrors.push({ id: `game-tie-${match.matchNumber}-${idx}`, message });
        gameIssues[idx] = { severity: "error", message };
      } else if (Math.max(g.teamOneScore, g.teamTwoScore) < 7) {
        const message = `Game ${g.gameNumber} has an unusually low score (${g.teamOneScore}-${g.teamTwoScore}) — tap the photo to double-check.`;
        warnings.push({ id: `game-low-${match.matchNumber}-${idx}`, message });
        gameIssues[idx] = { severity: "warning", message };
      }
    });
  }

  for (const note of match.fuzzyNotes) {
    const teamIds = note.team === "teamOne" ? match.teamOneIds : match.teamTwoIds;
    if (teamIds.includes(note.matchedPlayerId)) {
      const teamNum = note.team === "teamOne" ? "1" : "2";
      warnings.push({
        id: note.id,
        message: `Team ${teamNum}: "${note.raw}" was read as "${note.matchedName}" — confirm below or tap another player to change it.`,
      });
    }
  }

  match.visionNotes.forEach((note, idx) => {
    warnings.push({ id: `vision-${match.matchNumber}-${idx}`, message: note });
  });

  return { blockingErrors, warnings, gameIssues };
}

export function buildWhiteboardLogPayload(
  date: string,
  matches: EditableManualMatch[],
  rosterPlayers: Player[],
  newPlayers: string[]
): LogPayload {
  const nameById = new Map<number, string>(rosterPlayers.map((p) => [p.id, p.name]));
  const playedMatches = matches.filter((m) => m.played);

  const payload: LogPayload = {
    date,
    matches: playedMatches.map((m) => ({
      teamOnePlayers: m.teamOneIds
        .map((id) => nameById.get(id))
        .filter((name): name is string => Boolean(name)),
      teamTwoPlayers: m.teamTwoIds
        .map((id) => nameById.get(id))
        .filter((name): name is string => Boolean(name)),
      games: m.gameScores.map((g) => ({
        teamOneScore: g.teamOneScore,
        teamTwoScore: g.teamTwoScore,
      })),
    })),
  };

  if (newPlayers.length > 0) {
    payload.newPlayers = newPlayers;
  }

  return payload;
}
