import fs from 'fs';
import {
  normalizeWhiteboardMatches,
  type WhiteboardGameScore,
  type WhiteboardMatchRaw,
} from '../app/lib/whiteboard';
import {
  WHITEBOARD_FIXTURES,
  WHITEBOARD_ROSTER,
  type ExpectedLoggedMatch,
} from '../tests/fixtures/whiteboard/fixtures';

interface CanonicalMatch {
  teamOne: string[];
  teamTwo: string[];
  games: WhiteboardGameScore[];
}

function sortedNames(names: string[]): string[] {
  return [...names].map((n) => n.trim().toLowerCase()).sort();
}

function arraysEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function gamesEqual(a: WhiteboardGameScore[], b: WhiteboardGameScore[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (g, i) => g.teamOneScore === b[i].teamOneScore && g.teamTwoScore === b[i].teamTwoScore
    )
  );
}

function swapGames(games: WhiteboardGameScore[]): WhiteboardGameScore[] {
  return games.map((g) => ({
    teamOneScore: g.teamTwoScore,
    teamTwoScore: g.teamOneScore,
  }));
}

function matchMatchesExpected(actual: CanonicalMatch, expected: ExpectedLoggedMatch): boolean {
  const expOne = sortedNames(expected.teamOnePlayers);
  const expTwo = sortedNames(expected.teamTwoPlayers);
  const actOne = sortedNames(actual.teamOne);
  const actTwo = sortedNames(actual.teamTwo);

  if (arraysEqual(actOne, expOne) && arraysEqual(actTwo, expTwo)) {
    return gamesEqual(actual.games, expected.games);
  }
  if (arraysEqual(actOne, expTwo) && arraysEqual(actTwo, expOne)) {
    return gamesEqual(actual.games, swapGames(expected.games));
  }
  return false;
}

async function main() {
  if (!process.env.OPENAI_API_KEY) {
    console.error(
      'Missing OPENAI_API_KEY. Set OPENAI_API_KEY in your environment to run live whiteboard vision evaluation.'
    );
    process.exit(1);
  }

  // Dynamically import after checking OPENAI_API_KEY because modelClient initializes OpenAI at module load.
  const { analyzeWhiteboardScores } = await import('../app/lib/whiteboardVision');

  let failures = 0;

  for (const fixture of WHITEBOARD_FIXTURES) {
    console.log(`\nEvaluating ${fixture.filename} (${fixture.description})...`);
    const buffer = fs.readFileSync(fixture.filePath);
    const parsed = await analyzeWhiteboardScores(buffer, WHITEBOARD_ROSTER);

    if (parsed?.error) {
      console.error(`  FAIL: vision error: ${String(parsed.error)}`);
      failures += 1;
      continue;
    }

    const rawMatches = (Array.isArray(parsed?.matches) ? parsed.matches : []) as WhiteboardMatchRaw[];
    const normalized = normalizeWhiteboardMatches(rawMatches, WHITEBOARD_ROSTER);
    const played = normalized.matches.filter((m) => m.played);
    const unplayed = normalized.matches.filter((m) => !m.played);

    const diffs: string[] = [];
    if (played.length !== fixture.expectedPlayedCount) {
      diffs.push(`played count: expected ${fixture.expectedPlayedCount}, got ${played.length}`);
    }
    if (unplayed.length !== fixture.expectedUnplayedCount) {
      diffs.push(`unplayed count: expected ${fixture.expectedUnplayedCount}, got ${unplayed.length}`);
    }

    const actualPlayed: CanonicalMatch[] = played.map((m) => ({
      teamOne: m.teamOne.players.map((p) => p.matched ?? p.raw),
      teamTwo: m.teamTwo.players.map((p) => p.matched ?? p.raw),
      games: m.games,
    }));

    const used = new Set<number>();
    fixture.expectedLoggedMatches.forEach((expected, idx) => {
      const matchIdx = actualPlayed.findIndex(
        (act, ai) => !used.has(ai) && matchMatchesExpected(act, expected)
      );
      if (matchIdx === -1) {
        diffs.push(
          `missing expected match ${idx + 1}: ${expected.teamOnePlayers.join('/')} vs ${expected.teamTwoPlayers.join('/')} (${expected.games
            .map((g) => `${g.teamOneScore}-${g.teamTwoScore}`)
            .join(', ')})`
        );
      } else {
        used.add(matchIdx);
      }
    });

    if (diffs.length > 0) {
      console.error(`  FAIL: ${fixture.filename}`);
      diffs.forEach((d) => console.error(`    - ${d}`));
      console.error(`    Raw model output: ${JSON.stringify(rawMatches)}`);
      failures += 1;
    } else {
      console.log(`  PASS: ${fixture.filename} (${played.length} played, ${unplayed.length} unplayed)`);
    }
  }

  if (failures > 0) {
    console.error(`\nWhiteboard live evaluation failed on ${failures}/${WHITEBOARD_FIXTURES.length} fixture(s).`);
    process.exit(1);
  }
  console.log(`\nAll ${WHITEBOARD_FIXTURES.length} whiteboard fixtures matched ground truth.`);
}

main().catch((err) => {
  console.error('Fatal error in whiteboard vision eval:', err);
  process.exit(1);
});
