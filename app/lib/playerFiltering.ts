import { MINIMUM_GAMES_THRESHOLD } from './constants';
import type { StandingsQualification } from './types';

interface PlayerWithGames {
    record?: {
        totalGames: number;
    };
}

export interface PlayerWithQualification extends PlayerWithGames {
    qualification?: StandingsQualification;
}

export interface StandingsFilterResult<T extends PlayerWithQualification> {
    players: T[];
    isFilteringQualifiedOnly: boolean;
    isFallbackActive: boolean;
    qualifiedCount: number;
    monthlyRequirementApplies: boolean;
    requiredMonths: string[];
    totalSeasonMonths: number;
}

/**
 * Determines whether a player satisfies the standings qualification requirement.
 * Uses precomputed qualification metadata when available, otherwise falls back to MINIMUM_GAMES_THRESHOLD.
 */
export const isPlayerQualified = (player: PlayerWithQualification): boolean => {
    if (player.qualification) {
        return player.qualification.isQualified;
    }
    return (player.record?.totalGames ?? 0) >= MINIMUM_GAMES_THRESHOLD;
};

/**
 * Filter players for standings/charts/champions respecting 50-game + monthly qualification rules.
 * Falls back to all players with at least 1 game if nobody qualifies yet (and showAllPlayers is false).
 */
export const filterStandingsPlayers = <T extends PlayerWithQualification>(
    players: T[],
    showAllPlayers: boolean
): StandingsFilterResult<T> => {
    if (!Array.isArray(players) || players.length === 0) {
        return {
            players: [],
            isFilteringQualifiedOnly: false,
            isFallbackActive: false,
            qualifiedCount: 0,
            monthlyRequirementApplies: false,
            requiredMonths: [],
            totalSeasonMonths: 0,
        };
    }

    const sampleQualification = players.find((p) => p.qualification)?.qualification;
    const monthlyRequirementApplies = sampleQualification?.monthlyRequirementApplies ?? false;
    const requiredMonths = sampleQualification?.requiredMonths ?? [];
    const totalSeasonMonths = sampleQualification?.totalSeasonMonths ?? 0;

    const playedPlayers = players.filter((p) => (p.record?.totalGames ?? 0) >= 1);
    const qualifiedPlayers = playedPlayers.filter((p) => isPlayerQualified(p));

    if (showAllPlayers) {
        return {
            players: playedPlayers,
            isFilteringQualifiedOnly: false,
            isFallbackActive: false,
            qualifiedCount: qualifiedPlayers.length,
            monthlyRequirementApplies,
            requiredMonths,
            totalSeasonMonths,
        };
    }

    if (qualifiedPlayers.length > 0) {
        return {
            players: qualifiedPlayers,
            isFilteringQualifiedOnly: true,
            isFallbackActive: false,
            qualifiedCount: qualifiedPlayers.length,
            monthlyRequirementApplies,
            requiredMonths,
            totalSeasonMonths,
        };
    }

    return {
        players: playedPlayers,
        isFilteringQualifiedOnly: false,
        isFallbackActive: playedPlayers.length > 0,
        qualifiedCount: 0,
        monthlyRequirementApplies,
        requiredMonths,
        totalSeasonMonths,
    };
};

/**
 * Calculate the player threshold for filtering.
 * Returns MINIMUM_GAMES_THRESHOLD if any players meet it, otherwise 1.
 */
export const getPlayerThreshold = (players: PlayerWithGames[], showAllPlayers: boolean): number => {
    if (showAllPlayers) return 1;
    if (!Array.isArray(players) || players.length === 0) return 1;
    const count50 = players.filter(p => (p.record?.totalGames ?? 0) >= MINIMUM_GAMES_THRESHOLD).length;
    return count50 > 0 ? MINIMUM_GAMES_THRESHOLD : 1;
};

/**
 * Determines whether a player is active based on their last game date and explicit active status.
 * If isActive is explicitly false, the player is inactive.
 * If isActive is explicitly true, the player is active (admin override).
 * Otherwise (isActive is null or undefined), the player is active if they played within the last 6 months.
 */
export const isPlayerActive = (
    lastGameDate?: string | null,
    referenceDate = new Date(),
    isActive?: boolean | null
): boolean => {
    if (isActive === false) return false;
    if (isActive === true) return true;
    if (!lastGameDate) return false;
    const cutoff = new Date(referenceDate);
    cutoff.setMonth(cutoff.getMonth() - 6);
    return new Date(lastGameDate) >= cutoff;
};
