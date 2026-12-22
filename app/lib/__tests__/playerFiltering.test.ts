import { getPlayerThreshold, isPlayerActive, isPlayerQualified, filterStandingsPlayers } from '../playerFiltering';
import { MINIMUM_GAMES_THRESHOLD } from '../constants';
import type { StandingsQualification } from '../types';

describe('getPlayerThreshold', () => {
    it('returns 1 if showAllPlayers is true, regardless of players array', () => {
        expect(getPlayerThreshold([{ record: { totalGames: 100 } }], true)).toBe(1);
    });

    it('returns 1 if players array is empty', () => {
        expect(getPlayerThreshold([], false)).toBe(1);
    });

    it('returns 1 if players is not an array', () => {
        // @ts-expect-error - testing invalid input
        expect(getPlayerThreshold(null, false)).toBe(1);
        // @ts-expect-error - testing invalid input
        expect(getPlayerThreshold(undefined, false)).toBe(1);
    });

    it('returns 1 if no players meet the MINIMUM_GAMES_THRESHOLD', () => {
        const players = [
            { record: { totalGames: MINIMUM_GAMES_THRESHOLD - 1 } },
            { record: { totalGames: 0 } },
            {} // testing missing record
        ];
        expect(getPlayerThreshold(players, false)).toBe(1);
    });

    it('returns MINIMUM_GAMES_THRESHOLD if at least one player meets the threshold', () => {
        const players = [
            { record: { totalGames: MINIMUM_GAMES_THRESHOLD - 1 } },
            { record: { totalGames: MINIMUM_GAMES_THRESHOLD } },
        ];
        expect(getPlayerThreshold(players, false)).toBe(MINIMUM_GAMES_THRESHOLD);
    });

    it('returns MINIMUM_GAMES_THRESHOLD if multiple players meet the threshold', () => {
        const players = [
            { record: { totalGames: MINIMUM_GAMES_THRESHOLD + 10 } },
            { record: { totalGames: MINIMUM_GAMES_THRESHOLD + 20 } },
        ];
        expect(getPlayerThreshold(players, false)).toBe(MINIMUM_GAMES_THRESHOLD);
    });
});

describe('isPlayerQualified and filterStandingsPlayers', () => {
    const makeQual = (overrides: Partial<StandingsQualification>): StandingsQualification => ({
        isQualified: true,
        meetsGamesRequirement: true,
        meetsMonthlyRequirement: true,
        monthlyRequirementApplies: true,
        monthsPlayed: ['2026-10', '2026-11', '2026-12'],
        requiredMonths: ['2026-10', '2026-11', '2026-12'],
        missingMonths: [],
        totalSeasonMonths: 3,
        ...overrides,
    });

    it('uses qualification.isQualified when present and falls back to game threshold when absent', () => {
        expect(isPlayerQualified({ record: { totalGames: 60 }, qualification: makeQual({ isQualified: false, meetsMonthlyRequirement: false, missingMonths: ['2026-11'] }) })).toBe(false);
        expect(isPlayerQualified({ record: { totalGames: 50 }, qualification: makeQual({ isQualified: true }) })).toBe(true);
        expect(isPlayerQualified({ record: { totalGames: 50 } })).toBe(true);
        expect(isPlayerQualified({ record: { totalGames: 49 } })).toBe(false);
    });

    it('handles empty or non-array inputs safely', () => {
        expect(filterStandingsPlayers([], false)).toEqual({
            players: [],
            isFilteringQualifiedOnly: false,
            isFallbackActive: false,
            qualifiedCount: 0,
            monthlyRequirementApplies: false,
            requiredMonths: [],
            totalSeasonMonths: 0,
        });
        // @ts-expect-error - testing invalid input
        expect(filterStandingsPlayers(null, false).players).toEqual([]);
    });

    it('filters to only qualified players when at least one qualifies and showAllPlayers is false', () => {
        const players = [
            { id: 1, record: { totalGames: 55 }, qualification: makeQual({ isQualified: true }) },
            { id: 2, record: { totalGames: 60 }, qualification: makeQual({ isQualified: false, meetsMonthlyRequirement: false, missingMonths: ['2026-11'] }) },
            { id: 3, record: { totalGames: 25 }, qualification: makeQual({ isQualified: false, meetsGamesRequirement: false }) },
            { id: 4, record: { totalGames: 0 }, qualification: makeQual({ isQualified: false, meetsGamesRequirement: false, meetsMonthlyRequirement: false, missingMonths: ['2026-10', '2026-11', '2026-12'] }) },
        ];

        const result = filterStandingsPlayers(players, false);
        expect(result.players.map(p => p.id)).toEqual([1]);
        expect(result.isFilteringQualifiedOnly).toBe(true);
        expect(result.isFallbackActive).toBe(false);
        expect(result.qualifiedCount).toBe(1);
        expect(result.monthlyRequirementApplies).toBe(true);
        expect(result.requiredMonths).toEqual(['2026-10', '2026-11', '2026-12']);
    });

    it('returns all played players (excluding 0-game players) when showAllPlayers is true', () => {
        const players = [
            { id: 1, record: { totalGames: 55 }, qualification: makeQual({ isQualified: true }) },
            { id: 2, record: { totalGames: 60 }, qualification: makeQual({ isQualified: false, meetsMonthlyRequirement: false, missingMonths: ['2026-11'] }) },
            { id: 3, record: { totalGames: 0 }, qualification: makeQual({ isQualified: false, meetsGamesRequirement: false }) },
        ];

        const result = filterStandingsPlayers(players, true);
        expect(result.players.map(p => p.id)).toEqual([1, 2]);
        expect(result.isFilteringQualifiedOnly).toBe(false);
        expect(result.isFallbackActive).toBe(false);
        expect(result.qualifiedCount).toBe(1);
    });

    it('falls back to all active players with isFallbackActive=true when nobody qualifies yet', () => {
        const players = [
            { id: 1, record: { totalGames: 60 }, qualification: makeQual({ isQualified: false, meetsMonthlyRequirement: false, missingMonths: ['2026-11'] }) },
            { id: 2, record: { totalGames: 30 }, qualification: makeQual({ isQualified: false, meetsGamesRequirement: false }) },
            { id: 3, record: { totalGames: 0 }, qualification: makeQual({ isQualified: false, meetsGamesRequirement: false }) },
        ];

        const result = filterStandingsPlayers(players, false);
        expect(result.players.map(p => p.id)).toEqual([1, 2]);
        expect(result.isFilteringQualifiedOnly).toBe(false);
        expect(result.isFallbackActive).toBe(true);
        expect(result.qualifiedCount).toBe(0);
    });

    it('supports legacy player objects without qualification field', () => {
        const players = [
            { id: 1, record: { totalGames: 50 } },
            { id: 2, record: { totalGames: 15 } },
        ];
        const result = filterStandingsPlayers(players, false);
        expect(result.players.map(p => p.id)).toEqual([1]);
        expect(result.isFilteringQualifiedOnly).toBe(true);
        expect(result.monthlyRequirementApplies).toBe(false);
    });
});

describe('isPlayerActive', () => {
    const referenceDate = new Date('2026-08-24T12:00:00.000Z');

    it('returns false when lastGameDate is null, undefined, or empty', () => {
        expect(isPlayerActive(null, referenceDate)).toBe(false);
        expect(isPlayerActive(undefined, referenceDate)).toBe(false);
        expect(isPlayerActive('', referenceDate)).toBe(false);
    });

    it('returns true when lastGameDate is within the last 6 months', () => {
        // 1 month ago
        const recentDate = new Date('2026-07-24T12:00:00.000Z').toISOString();
        expect(isPlayerActive(recentDate, referenceDate)).toBe(true);

        // Same day
        expect(isPlayerActive(referenceDate.toISOString(), referenceDate)).toBe(true);
    });

    it('returns false when lastGameDate is more than 6 months ago', () => {
        // 7 months ago
        const oldDate = new Date('2026-01-10T12:00:00.000Z').toISOString();
        expect(isPlayerActive(oldDate, referenceDate)).toBe(false);
    });

    it('returns false when isActive is explicitly false, even if lastGameDate is recent', () => {
        const recentDate = new Date('2026-07-24T12:00:00.000Z').toISOString();
        expect(isPlayerActive(recentDate, referenceDate, false)).toBe(false);
    });

    it('returns true when isActive is true, even if lastGameDate is more than 6 months ago (admin override)', () => {
        const oldDate = new Date('2025-01-01T12:00:00.000Z').toISOString();
        expect(isPlayerActive(oldDate, referenceDate, true)).toBe(true);
    });

    it('returns true when isActive is true, even if lastGameDate is null (admin override for 0-game player)', () => {
        expect(isPlayerActive(null, referenceDate, true)).toBe(true);
        expect(isPlayerActive(undefined, referenceDate, true)).toBe(true);
    });

    it('returns true when isActive is true and lastGameDate is recent', () => {
        const recentDate = new Date('2026-07-24T12:00:00.000Z').toISOString();
        expect(isPlayerActive(recentDate, referenceDate, true)).toBe(true);
    });

    it('falls back to 6-month check when isActive is null or undefined', () => {
        const recentDate = new Date('2026-07-24T12:00:00.000Z').toISOString();
        const oldDate = new Date('2025-01-01T12:00:00.000Z').toISOString();
        expect(isPlayerActive(recentDate, referenceDate, null)).toBe(true);
        expect(isPlayerActive(oldDate, referenceDate, null)).toBe(false);
        expect(isPlayerActive(null, referenceDate, null)).toBe(false);
    });
});
