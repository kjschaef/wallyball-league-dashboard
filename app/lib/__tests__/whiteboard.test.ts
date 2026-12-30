import {
  levenshtein,
  matchRosterName,
  normalizeWhiteboardMatches,
  computeGamesWon,
  validateLogPayload,
  type WhiteboardMatchRaw,
} from '../whiteboard';
import {
  WHITEBOARD_FIXTURES,
  WHITEBOARD_ROSTER,
  getWhiteboardFixture,
} from '../../../tests/fixtures/whiteboard/fixtures';

describe('app/lib/whiteboard', () => {
  const roster = ['Nate', 'Ben', 'Keith', 'Hal', 'Mark', 'Vamsi', 'Seth', 'Zach', 'Paul', 'Parker'];

  describe('levenshtein', () => {
    it('computes edit distance accurately', () => {
      expect(levenshtein('Keith', 'Keith')).toBe(0);
      expect(levenshtein('Kieth', 'Keith')).toBe(2);
      expect(levenshtein('', 'Nate')).toBe(4);
      expect(levenshtein('Nate', '')).toBe(4);
    });
  });

  describe('matchRosterName', () => {
    it('matches exact roster names case-insensitively', () => {
      expect(matchRosterName('nate', roster)).toEqual({
        raw: 'nate',
        matched: 'Nate',
        confidence: 'exact',
        candidates: [],
      });
    });

    it('matches fuzzy single candidate within edit distance 2', () => {
      expect(matchRosterName('Vamsy', roster)).toEqual({
        raw: 'Vamsy',
        matched: 'Vamsi',
        confidence: 'fuzzy',
        candidates: [],
      });
    });

    it('flags ambiguous matches when multiple roster names are close', () => {
      const res = matchRosterName('Par', roster);
      expect(res.confidence).toBe('ambiguous');
      expect(res.matched).toBeNull();
      expect(res.candidates).toEqual(expect.arrayContaining(['Paul', 'Parker']));
    });

    it('flags unknown names that do not match roster', () => {
      expect(matchRosterName('Xander', roster)).toEqual({
        raw: 'Xander',
        matched: null,
        confidence: 'unknown',
        candidates: [],
      });
    });

    it('handles real whiteboard roster variations (Hod, Raily, Ambree, missing Austin)', () => {
      expect(matchRosterName('Hod', WHITEBOARD_ROSTER)).toEqual({
        raw: 'Hod',
        matched: 'Chris Hodnett',
        confidence: 'fuzzy',
        candidates: [],
      });
      expect(matchRosterName('Raily', WHITEBOARD_ROSTER)).toEqual({
        raw: 'Raily',
        matched: 'Reily',
        confidence: 'fuzzy',
        candidates: [],
      });
      expect(matchRosterName('Ambree', WHITEBOARD_ROSTER)).toEqual({
        raw: 'Ambree',
        matched: 'Ambree',
        confidence: 'exact',
        candidates: [],
      });

      const rosterWithoutAustin = WHITEBOARD_ROSTER.filter((n) => n !== 'Austin');
      expect(matchRosterName('Austin', rosterWithoutAustin)).toEqual({
        raw: 'Austin',
        matched: null,
        confidence: 'unknown',
        candidates: [],
      });
    });

    it('matches surname tokens, prefixes, initials, and avoids short-name false ambiguity', () => {
      const crowdedRoster = [
        'Chris Hodnett',
        'Hal',
        'Joe',
        'Bob',
        'Tom',
        'Todd',
        'Cody',
        'Joe Holt',
        'Bob Hood',
        'Chris Miller',
      ];

      expect(matchRosterName('Hod', crowdedRoster)).toEqual({
        raw: 'Hod',
        matched: 'Chris Hodnett',
        confidence: 'fuzzy',
        candidates: [],
      });
      expect(matchRosterName('• Hod', crowdedRoster)).toEqual({
        raw: '• Hod',
        matched: 'Chris Hodnett',
        confidence: 'fuzzy',
        candidates: [],
      });
      expect(matchRosterName('Hod.', crowdedRoster)).toEqual({
        raw: 'Hod.',
        matched: 'Chris Hodnett',
        confidence: 'fuzzy',
        candidates: [],
      });
      expect(matchRosterName('Hodnett', crowdedRoster)).toEqual({
        raw: 'Hodnett',
        matched: 'Chris Hodnett',
        confidence: 'exact',
        candidates: [],
      });
      expect(matchRosterName('Hodnet', crowdedRoster)).toEqual({
        raw: 'Hodnet',
        matched: 'Chris Hodnett',
        confidence: 'fuzzy',
        candidates: [],
      });
      expect(matchRosterName('Chris H.', ['Chris Hodnett', 'Chris Miller'])).toEqual({
        raw: 'Chris H.',
        matched: 'Chris Hodnett',
        confidence: 'fuzzy',
        candidates: [],
      });
      expect(matchRosterName('Chris H', ['Chris Hodnett', 'Chris Miller'])).toEqual({
        raw: 'Chris H',
        matched: 'Chris Hodnett',
        confidence: 'fuzzy',
        candidates: [],
      });
      expect(matchRosterName('Chris', ['Chris Hodnett', 'Chris Miller'])).toEqual({
        raw: 'Chris',
        matched: null,
        confidence: 'ambiguous',
        candidates: ['Chris Hodnett', 'Chris Miller'],
      });
      expect(matchRosterName('Hod', ['Chris Hodnett', 'Rod Smith'])).toEqual({
        raw: 'Hod',
        matched: null,
        confidence: 'ambiguous',
        candidates: ['Chris Hodnett', 'Rod Smith'],
      });
      expect(matchRosterName('Hod', ['Hodnett'])).toEqual({
        raw: 'Hod',
        matched: 'Hodnett',
        confidence: 'fuzzy',
        candidates: [],
      });
    });

    it('strips leading board markers and trailing separators while preserving trailing periods', () => {
      expect(matchRosterName('• Hod', WHITEBOARD_ROSTER)).toEqual({
        raw: '• Hod',
        matched: 'Chris Hodnett',
        confidence: 'fuzzy',
        candidates: [],
      });
      expect(matchRosterName('• Nate', WHITEBOARD_ROSTER)).toEqual({
        raw: '• Nate',
        matched: 'Nate King',
        confidence: 'exact',
        candidates: [],
      });
      expect(matchRosterName('· Keith,', WHITEBOARD_ROSTER)).toEqual({
        raw: '· Keith,',
        matched: 'Keith Schaefer',
        confidence: 'exact',
        candidates: [],
      });
      expect(matchRosterName('Jarod D.', ['Jarod D.', 'Ben H.'])).toEqual({
        raw: 'Jarod D.',
        matched: 'Jarod D.',
        confidence: 'exact',
        candidates: [],
      });
      expect(matchRosterName('Ben H.', ['Jarod D.', 'Ben H.'])).toEqual({
        raw: 'Ben H.',
        matched: 'Ben H.',
        confidence: 'exact',
        candidates: [],
      });
      expect(matchRosterName('• •', WHITEBOARD_ROSTER)).toEqual({
        raw: '• •',
        matched: null,
        confidence: 'unknown',
        candidates: [],
      });
    });
  });

  describe('normalizeWhiteboardMatches', () => {
    it('resolves IMG_3881.jpg players cleanly when leading bullet markers are preserved', () => {
      const fixture = getWhiteboardFixture('img-3881');
      const rawWithBullets = fixture.rawMatches.map((m, idx) => {
        if (idx === 0 || idx === 1) {
          return {
            ...m,
            teamTwo: { players: ['• Hod', ...m.teamTwo.players.slice(1)] },
          };
        }
        return {
          ...m,
          teamOne: { players: ['• Nate', ...m.teamOne.players.slice(1)] },
        };
      });

      const result = normalizeWhiteboardMatches(rawWithBullets, WHITEBOARD_ROSTER);
      result.matches.forEach((match, idx) => {
        const expected = fixture.expectedLoggedMatches[idx];
        expect(match.teamOne.players.map((p) => p.matched)).toEqual(expected.teamOnePlayers);
        expect(match.teamTwo.players.map((p) => p.matched)).toEqual(expected.teamTwoPlayers);
      });
    });

    it('normalizes played and unplayed matches and flags issues for review', () => {
      const raw: WhiteboardMatchRaw[] = [
        {
          matchNumber: 1,
          teamOne: { players: ['Nate', 'Ben', 'Keith'] },
          teamTwo: { players: ['Hal', 'Mark', 'Vamsi'] },
          games: [
            { teamOneScore: 5, teamTwoScore: 11 },
            { teamOneScore: 11, teamTwoScore: 6 },
          ],
          played: true,
        },
        {
          matchNumber: 2,
          teamOne: { players: ['Nate', 'Keith', 'Seth'] },
          teamTwo: { players: ['Hal', 'Vamsi', 'Zach'] },
          games: [],
          played: false,
        },
      ];

      const result = normalizeWhiteboardMatches(raw, roster);
      expect(result.matches).toHaveLength(2);
      expect(result.matches[0].needsReview).toBe(false);
      expect(result.matches[0].reviewReasons).toEqual([]);
      expect(result.matches[1].played).toBe(false);
      expect(result.matches[1].needsReview).toBe(true);
      expect(result.matches[1].reviewReasons).toContain(
        'No scores on the board yet — this matchup has not been played'
      );
    });
  });

  describe('real whiteboard fixture normalization & validation', () => {
    test.each(WHITEBOARD_FIXTURES)(
      '$filename normalizes players, scores, fuzzy flags, and validates log payload',
      (fixture) => {
        const result = normalizeWhiteboardMatches(fixture.rawMatches, WHITEBOARD_ROSTER);
        expect(result.roster).toEqual(WHITEBOARD_ROSTER);
        expect(result.matches).toHaveLength(fixture.rawMatches.length);

        const played = result.matches.filter((m) => m.played);
        const unplayed = result.matches.filter((m) => !m.played);
        expect(played).toHaveLength(fixture.expectedPlayedCount);
        expect(unplayed).toHaveLength(fixture.expectedUnplayedCount);

        const totalGames = played.reduce((sum, m) => sum + m.games.length, 0);
        expect(totalGames).toBe(fixture.expectedTotalGames);

        const fuzzySeen = new Map<string, string>();
        played.forEach((match, idx) => {
          const expected = fixture.expectedLoggedMatches[idx];
          expect(match.teamOne.players.map((p) => p.matched)).toEqual(expected.teamOnePlayers);
          expect(match.teamTwo.players.map((p) => p.matched)).toEqual(expected.teamTwoPlayers);
          expect(match.games).toEqual(expected.games);
          expect(computeGamesWon(match.games)).toEqual({
            teamOne: expected.teamOneGamesWon,
            teamTwo: expected.teamTwoGamesWon,
          });

          for (const player of [...match.teamOne.players, ...match.teamTwo.players]) {
            if (player.confidence === 'fuzzy' && player.matched) {
              fuzzySeen.set(player.raw, player.matched);
            }
          }
        });

        expect(Array.from(fuzzySeen.entries()).map(([raw, matched]) => ({ raw, matched }))).toEqual(
          expect.arrayContaining(fixture.expectedFuzzyPlayers)
        );
        expect(fuzzySeen.size).toBe(fixture.expectedFuzzyPlayers.length);

        for (const expectedFuzzy of fixture.expectedFuzzyPlayers) {
          const flagged = result.matches.some(
            (m) =>
              m.needsReview &&
              m.reviewReasons.some((r) =>
                r.includes(`"${expectedFuzzy.raw}" read as "${expectedFuzzy.matched}"`)
              )
          );
          expect(flagged).toBe(true);
        }

        for (const match of unplayed) {
          expect(match.games).toEqual([]);
          expect(match.needsReview).toBe(true);
          expect(match.reviewReasons).toContain(
            'No scores on the board yet — this matchup has not been played'
          );
        }

        const logPayload = {
          date: '2026-10-23',
          matches: fixture.expectedLoggedMatches.map((m) => ({
            teamOnePlayers: m.teamOnePlayers,
            teamTwoPlayers: m.teamTwoPlayers,
            games: m.games,
          })),
        };
        expect(validateLogPayload(logPayload)).toEqual([]);
      }
    );

    it('rejects unplayed Match 3 from IMG_3921-2.jpg if submitted with empty games', () => {
      const fixture = getWhiteboardFixture('img-3921-2');
      const unplayed = fixture.rawMatches[2];
      const errors = validateLogPayload({
        date: '2026-10-23',
        matches: [
          {
            teamOnePlayers: unplayed.teamOne.players,
            teamTwoPlayers: unplayed.teamTwo.players,
            games: unplayed.games,
          },
        ],
      });
      expect(errors).toContain(
        'Match 1: at least one game score is required (unplayed matchups cannot be logged)'
      );
    });
  });

  describe('computeGamesWon', () => {
    it('counts games won per team', () => {
      expect(
        computeGamesWon([
          { teamOneScore: 5, teamTwoScore: 11 },
          { teamOneScore: 11, teamTwoScore: 6 },
          { teamOneScore: 11, teamTwoScore: 7 },
        ])
      ).toEqual({ teamOne: 2, teamTwo: 1 });
    });
  });

  describe('validateLogPayload', () => {
    it('accepts valid payload and rejects ties or missing scores', () => {
      expect(
        validateLogPayload({
          date: '2026-10-23',
          matches: [
            {
              teamOnePlayers: ['Nate', 'Ben', 'Keith'],
              teamTwoPlayers: ['Hal', 'Mark', 'Vamsi'],
              games: [{ teamOneScore: 11, teamTwoScore: 7 }],
            },
          ],
        })
      ).toEqual([]);

      const tieErrors = validateLogPayload({
        date: '2026-10-23',
        matches: [
          {
            teamOnePlayers: ['Nate'],
            teamTwoPlayers: ['Hal'],
            games: [{ teamOneScore: 11, teamTwoScore: 11 }],
          },
        ],
      });
      expect(tieErrors).toContain('Match 1 game 1: a game cannot end in a tie');
    });
  });
});
