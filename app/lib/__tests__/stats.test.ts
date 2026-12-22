import { calculatePlayerStats } from '../stats';

describe('calculatePlayerStats', () => {
    beforeAll(() => {
        jest.useFakeTimers({ advanceTimers: true });
        jest.setSystemTime(new Date('2024-01-01T00:00:00.000Z').getTime());
    });

    afterAll(() => {
        jest.useRealTimers();
    });

    const mockPlayers = [
        { id: 1, name: 'Alice', created_at: '2020-01-01T00:00:00.000Z', start_year: 2020 },
        { id: 2, name: 'Bob', created_at: '2023-01-01T00:00:00.000Z', start_year: null }, // Falls back to created_at
        { id: 3, name: 'Charlie', created_at: '2024-01-01T00:00:00.000Z', start_year: 2024 }
    ];

    const mockMatches = [
        {
            id: 1,
            date: '2024-01-01T12:00:00.000Z',
            team_one_player_one_id: 1,
            team_one_player_two_id: 2,
            team_one_player_three_id: null,
            team_two_player_one_id: 3,
            team_two_player_two_id: null,
            team_two_player_three_id: null,
            team_one_games_won: 2,
            team_two_games_won: 1
        },
        {
            id: 2,
            date: '2023-12-01T12:00:00.000Z', // Different date to test totalPlayingTime
            team_one_player_one_id: 3,
            team_one_player_two_id: null,
            team_one_player_three_id: null,
            team_two_player_one_id: 1,
            team_two_player_two_id: null,
            team_two_player_three_id: null,
            team_one_games_won: 0,
            team_two_games_won: 3
        }
    ];

    it('returns an empty array when given no players', async () => {
        const stats = await calculatePlayerStats([], [], null, null, null);
        expect(stats).toEqual([]);
    });

    it('correctly calculates basic stats for a player with no matches', async () => {
        const stats = await calculatePlayerStats([mockPlayers[0]], [], null, null, null);

        expect(stats).toHaveLength(1);
        expect(stats[0]).toEqual(expect.objectContaining({
            id: 1,
            name: 'Alice',
            yearsPlayed: 4, // 2024 - 2020
            record: { wins: 0, losses: 0, totalGames: 0 },
            winPercentage: 0,
            totalPlayingTime: 0,
            actualWinPercentage: 0,
            lastGameDate: null
        }));
    });

    it('calculates wins, losses, and winPercentage accurately', async () => {
        const stats = await calculatePlayerStats(mockPlayers, mockMatches, null, null, null);

        // Alice:
        // Match 1: Team 1 (Won 2-1) -> 2 wins, 1 loss
        // Match 2: Team 2 (Won 3-0) -> 3 wins, 0 losses
        // Total: 5 wins, 1 loss -> Win % = 5/6 * 100 = 83.33...
        const alice = stats.find(p => p.id === 1)!;
        expect(alice.record).toEqual({ wins: 5, losses: 1, totalGames: 6 });
        expect(alice.winPercentage).toBeCloseTo((5 / 6) * 100);

        // Bob:
        // Match 1: Team 1 (Won 2-1) -> 2 wins, 1 loss
        // Total: 2 wins, 1 loss -> Win % = 2/3 * 100 = 66.66...
        const bob = stats.find(p => p.id === 2)!;
        expect(bob.record).toEqual({ wins: 2, losses: 1, totalGames: 3 });
        expect(bob.winPercentage).toBeCloseTo((2 / 3) * 100);

        // Charlie:
        // Match 1: Team 2 (Lost 1-2) -> 1 win, 2 losses
        // Match 2: Team 1 (Lost 0-3) -> 0 wins, 3 losses
        // Total: 1 win, 5 losses -> Win % = 1/6 * 100 = 16.66...
        const charlie = stats.find(p => p.id === 3)!;
        expect(charlie.record).toEqual({ wins: 1, losses: 5, totalGames: 6 });
        expect(charlie.winPercentage).toBeCloseTo((1 / 6) * 100);
    });

    it('sorts players by win percentage descending', async () => {
        const stats = await calculatePlayerStats(mockPlayers, mockMatches, null, null, null);

        expect(stats[0].name).toBe('Alice'); // ~83.3%
        expect(stats[1].name).toBe('Bob'); // ~66.7%
        expect(stats[2].name).toBe('Charlie'); // ~16.7%
    });

    it('calculates total playing time based on unique days played', async () => {
        const stats = await calculatePlayerStats(mockPlayers, mockMatches, null, null, null);

        // Alice played on 2 unique days: 2024-01-01 and 2023-12-01
        // Expected: (2 * 90) / 60 = 3 hours
        const alice = stats.find(p => p.id === 1)!;
        expect(alice.totalPlayingTime).toBe(3);

        // Bob played on 1 unique day: 2024-01-01
        // Expected: (1 * 90) / 60 = 1.5 rounded to 2 hours
        const bob = stats.find(p => p.id === 2)!;
        expect(bob.totalPlayingTime).toBe(2);
    });

    it('handles players missing dates properly (calculates 1 year played minimum)', async () => {
        const playersNoDates = [
            { id: 4, name: 'Dave', created_at: null, start_year: null }
        ];

        const stats = await calculatePlayerStats(playersNoDates, [], null, null, null);

        // Should default to current year minus current year = 0, but Math.max(1, 0) makes it 1.
        expect(stats[0].yearsPlayed).toBe(1);
    });

    it('handles errors during processing and returns fallback stats', async () => {
        // Suppress console.error for this expected error test
        const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

        // We simulate an error by providing an invalid match array that causes a failure when mapping over dates.
        const errorPlayer = [{ id: 1, name: 'ErrorPlayer', start_year: 2024 }];

        // date being null will cause new Date(match.date).toISOString() to return a valid epoch date depending on environment,
        // so we need something that causes an actual throw inside the try block
        // The easiest way is passing undefined to new Date(undefined).toISOString() which throws "Invalid time value"
        const invalidMatches = [{
            team_one_player_one_id: 1,
            date: 'invalid-date-string' // "invalid-date-string" -> Date gets Invalid Date -> toISOString() throws RangeError
        }];

        const stats = await calculatePlayerStats(errorPlayer, invalidMatches, null, null, null);

        // It should gracefully catch the RangeError and return default stats
        // with undefined/default values
        expect(stats[0].yearsPlayed).toBe(1);
        expect(stats[0].winPercentage).toBe(0);
        expect(stats[0].record).toEqual({ wins: 0, losses: 0, totalGames: 0 });

        consoleSpy.mockRestore();
    });

    it('calculates point metrics (pointDifferential, PPG, PAPG) when gameScores exist', async () => {
        const matchesWithScores = [
            {
                id: 10,
                date: '2024-01-01T12:00:00.000Z',
                team_one_player_one_id: 1,
                team_one_player_two_id: null,
                team_one_player_three_id: null,
                team_two_player_one_id: 3,
                team_two_player_two_id: null,
                team_two_player_three_id: null,
                team_one_games_won: 2,
                team_two_games_won: 1,
                gameScores: [
                    { gameNumber: 1, teamOneScore: 11, teamTwoScore: 9 },
                    { gameNumber: 2, teamOneScore: 7, teamTwoScore: 11 },
                    { gameNumber: 3, teamOneScore: 11, teamTwoScore: 4 }
                ]
            }
        ];

        const stats = await calculatePlayerStats(mockPlayers, matchesWithScores, null, null, null);
        const alice = stats.find(p => p.id === 1)!;
        const charlie = stats.find(p => p.id === 3)!;

        // Alice (Team 1): Scored 11 + 7 + 11 = 29. Allowed: 9 + 11 + 4 = 24. Diff = +5. PPG = 29/3 = 9.7. PAPG = 24/3 = 8.0.
        expect(alice.pointsScored).toBe(29);
        expect(alice.pointsAllowed).toBe(24);
        expect(alice.pointDifferential).toBe(5);
        expect(alice.avgPointsScored).toBe(9.7);
        expect(alice.avgPointsAllowed).toBe(8);
        expect(alice.scoredGamesPlayed).toBe(3);

        // Charlie (Team 2): Scored 24. Allowed: 29. Diff = -5. PPG = 24/3 = 8.0. PAPG = 29/3 = 9.7.
        expect(charlie.pointsScored).toBe(24);
        expect(charlie.pointsAllowed).toBe(29);
        expect(charlie.pointDifferential).toBe(-5);
        expect(charlie.avgPointsScored).toBe(8);
        expect(charlie.avgPointsAllowed).toBe(9.7);
        expect(charlie.scoredGamesPlayed).toBe(3);
    });
});

describe('calculatePlayerStats qualification', () => {
    const players = [
        { id: 1, name: 'Qualified', created_at: '2025-01-01T00:00:00.000Z', start_year: 2025 },
        { id: 2, name: 'MissedMonth', created_at: '2025-01-01T00:00:00.000Z', start_year: 2025 },
        { id: 3, name: 'UnderGames', created_at: '2025-01-01T00:00:00.000Z', start_year: 2025 },
        { id: 4, name: 'ZeroGameMatch', created_at: '2025-01-01T00:00:00.000Z', start_year: 2025 },
    ];

    const q4Matches = [
        // Qualified: 20 + 20 + 10 = 50 games across Oct, Nov, Dec
        { id: 1, date: '2026-10-10T12:00:00.000Z', team_one_player_one_id: 1, team_two_player_one_id: null, team_one_games_won: 12, team_two_games_won: 8 },
        { id: 2, date: '2026-11-10T12:00:00.000Z', team_one_player_one_id: 1, team_two_player_one_id: null, team_one_games_won: 12, team_two_games_won: 8 },
        { id: 3, date: '2026-12-10T12:00:00.000Z', team_one_player_one_id: 1, team_two_player_one_id: null, team_one_games_won: 6, team_two_games_won: 4 },
        // MissedMonth: 60 games across Oct and Dec only (missing Nov)
        { id: 4, date: '2026-10-12T12:00:00.000Z', team_one_player_one_id: 2, team_two_player_one_id: null, team_one_games_won: 20, team_two_games_won: 10 },
        { id: 5, date: '2026-12-12T12:00:00.000Z', team_one_player_one_id: 2, team_two_player_one_id: null, team_one_games_won: 20, team_two_games_won: 10 },
        // UnderGames: 30 games across Oct, Nov, Dec
        { id: 6, date: '2026-10-14T12:00:00.000Z', team_one_player_one_id: 3, team_two_player_one_id: null, team_one_games_won: 5, team_two_games_won: 5 },
        { id: 7, date: '2026-11-14T12:00:00.000Z', team_one_player_one_id: 3, team_two_player_one_id: null, team_one_games_won: 5, team_two_games_won: 5 },
        { id: 8, date: '2026-12-14T12:00:00.000Z', team_one_player_one_id: 3, team_two_player_one_id: null, team_one_games_won: 5, team_two_games_won: 5 },
        // ZeroGameMatch: 50 games in Oct & Dec, plus 0-0 match in Nov (must NOT count for Nov)
        { id: 9, date: '2026-10-15T12:00:00.000Z', team_one_player_one_id: 4, team_two_player_one_id: null, team_one_games_won: 15, team_two_games_won: 10 },
        { id: 10, date: '2026-11-15T12:00:00.000Z', team_one_player_one_id: 4, team_two_player_one_id: null, team_one_games_won: 0, team_two_games_won: 0 },
        { id: 11, date: '2026-12-15T12:00:00.000Z', team_one_player_one_id: 4, team_two_player_one_id: null, team_one_games_won: 15, team_two_games_won: 10 },
    ];

    afterEach(() => {
        jest.useRealTimers();
    });

    it('enforces 50 games AND all elapsed months for 2026 Q4 (December)', async () => {
        jest.useFakeTimers({ advanceTimers: true });
        jest.setSystemTime(new Date('2026-12-22T12:00:00.000Z').getTime());

        const q4 = { id: 20264, name: '2026 Q4', start_date: '2026-10-01', end_date: '2026-12-31' };
        const stats = await calculatePlayerStats(players, q4Matches, null, '20264', q4);

        const qualified = stats.find(p => p.id === 1)!;
        expect(qualified.qualification).toEqual({
            isQualified: true,
            meetsGamesRequirement: true,
            meetsMonthlyRequirement: true,
            monthlyRequirementApplies: true,
            monthsPlayed: ['2026-10', '2026-11', '2026-12'],
            requiredMonths: ['2026-10', '2026-11', '2026-12'],
            missingMonths: [],
            totalSeasonMonths: 3,
        });

        const missed = stats.find(p => p.id === 2)!;
        expect(missed.qualification).toEqual({
            isQualified: false,
            meetsGamesRequirement: true,
            meetsMonthlyRequirement: false,
            monthlyRequirementApplies: true,
            monthsPlayed: ['2026-10', '2026-12'],
            requiredMonths: ['2026-10', '2026-11', '2026-12'],
            missingMonths: ['2026-11'],
            totalSeasonMonths: 3,
        });

        const underGames = stats.find(p => p.id === 3)!;
        expect(underGames.qualification).toEqual({
            isQualified: false,
            meetsGamesRequirement: false,
            meetsMonthlyRequirement: true,
            monthlyRequirementApplies: true,
            monthsPlayed: ['2026-10', '2026-11', '2026-12'],
            requiredMonths: ['2026-10', '2026-11', '2026-12'],
            missingMonths: [],
            totalSeasonMonths: 3,
        });

        const zeroGame = stats.find(p => p.id === 4)!;
        expect(zeroGame.qualification.isQualified).toBe(false);
        expect(zeroGame.qualification.monthsPlayed).toEqual(['2026-10', '2026-12']);
        expect(zeroGame.qualification.missingMonths).toEqual(['2026-11']);
    });

    it('only requires elapsed months mid-season and filters out-of-window months', async () => {
        jest.useFakeTimers({ advanceTimers: true });
        jest.setSystemTime(new Date('2026-11-15T12:00:00.000Z').getTime());

        const midMatches = [
            { id: 1, date: '2026-10-10T12:00:00.000Z', team_one_player_one_id: 1, team_two_player_one_id: null, team_one_games_won: 30, team_two_games_won: 0 },
            { id: 2, date: '2026-11-10T12:00:00.000Z', team_one_player_one_id: 1, team_two_player_one_id: null, team_one_games_won: 20, team_two_games_won: 0 },
            // Out-of-window match from Jan 2027 (e.g. tomorrow window leak) should not appear in monthsPlayed
            { id: 3, date: '2027-01-01T00:30:00.000Z', team_one_player_one_id: 1, team_two_player_one_id: null, team_one_games_won: 1, team_two_games_won: 0 },
        ];

        const stats = await calculatePlayerStats([players[0]], midMatches, null, 'current', null);
        expect(stats[0].qualification.requiredMonths).toEqual(['2026-10', '2026-11']);
        expect(stats[0].qualification.monthsPlayed).toEqual(['2026-10', '2026-11']);
        expect(stats[0].qualification.isQualified).toBe(true);
    });

    it('exempts historical quarterly seasons before 2026 Q4, annual seasons, and lifetime', async () => {
        jest.useFakeTimers({ advanceTimers: true });
        jest.setSystemTime(new Date('2027-02-01T12:00:00.000Z').getTime());

        // Historical 2026 Q3 with 60 games in July only
        const q3Stats = await calculatePlayerStats(
            [players[0]],
            [{ id: 1, date: '2026-07-10T12:00:00.000Z', team_one_player_one_id: 1, team_two_player_one_id: null, team_one_games_won: 35, team_two_games_won: 25 }],
            null,
            '20263',
            { id: 20263, name: '2026 Q3', start_date: '2026-07-01', end_date: '2026-09-30' }
        );
        expect(q3Stats[0].qualification.monthlyRequirementApplies).toBe(false);
        expect(q3Stats[0].qualification.isQualified).toBe(true);
        expect(q3Stats[0].qualification.missingMonths).toEqual([]);

        // Annual 2027 with 60 games in January only
        const annualStats = await calculatePlayerStats(
            [players[0]],
            [{ id: 2, date: '2027-01-10T12:00:00.000Z', team_one_player_one_id: 1, team_two_player_one_id: null, team_one_games_won: 30, team_two_games_won: 30 }],
            null,
            '20270',
            { id: 20270, name: '2027', start_date: '2027-01-01', end_date: '2027-12-31' }
        );
        expect(annualStats[0].qualification.monthlyRequirementApplies).toBe(false);
        expect(annualStats[0].qualification.isQualified).toBe(true);

        // Lifetime with 60 games in one month
        const lifetimeStats = await calculatePlayerStats(
            [players[0]],
            [{ id: 3, date: '2026-10-10T12:00:00.000Z', team_one_player_one_id: 1, team_two_player_one_id: null, team_one_games_won: 30, team_two_games_won: 30 }],
            null,
            'lifetime',
            null
        );
        expect(lifetimeStats[0].qualification.monthlyRequirementApplies).toBe(false);
        expect(lifetimeStats[0].qualification.isQualified).toBe(true);
    });
});
