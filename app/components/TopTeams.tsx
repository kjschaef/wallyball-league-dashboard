'use client';

import { useTopTeams } from '../hooks/useTopTeams';
import { MINIMUM_TEAM_GAMES_THRESHOLD } from '../lib/constants';

const formatTeamName = (players: string[]): string => {
    if (players.length <= 2) {
        return players.join(' & ');
    }
    const lastPlayer = players[players.length - 1];
    const otherPlayers = players.slice(0, -1);
    return `${otherPlayers.join(', ')} & ${lastPlayer}`;
};

const getWinPercentageColor = (percentage: number): string => {
    if (percentage > 53) return 'text-[#15803D]';
    if (percentage >= 45) return 'text-[#D97706]';
    return 'text-[#DC2626]';
};

const getRankBadgeClass = (index: number): string => {
    if (index === 0) return 'bg-[#F59E0B] text-[#191D23]';
    if (index === 1) return 'bg-[#191D23] text-white';
    return 'bg-[#F1ECE1] text-[#191D23]';
};

export function TopTeams() {
    const { data: seasonTeams = [], isLoading, isError } = useTopTeams();

    if (isLoading) {
        return <div className="text-center py-8 text-sm text-[#525866]">Loading top teams...</div>;
    }
    if (isError) {
        return <div className="text-center py-8 text-sm font-semibold text-red-700">Failed to load top teams. Please try again later.</div>;
    }
    if (seasonTeams.length === 0) return null;

    return (
        <div className="space-y-4">
            <div className="border-b-2 border-[#191D23]/15 pb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-extrabold text-[#191D23]">
                    Top Teams by Season
                </h2>
                <p className="font-mono text-xs text-[#525866]">
                    Min. {MINIMUM_TEAM_GAMES_THRESHOLD} games played
                </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
                {seasonTeams.map((season) => {
                    if (season.status === 'incomplete') {
                        return (
                            <div
                                key={season.seasonId}
                                className="bg-[#F1ECE1] p-4 rounded-[10px] border-[1.5px] border-dashed border-[#191D23]/40 flex flex-col items-center justify-center text-center space-y-1 min-h-[168px]"
                            >
                                <div className="font-mono text-xs font-bold text-[#525866] uppercase tracking-wider">
                                    {season.seasonName}
                                </div>
                                <div className="text-[#525866] font-semibold text-xs">In Progress</div>
                            </div>
                        );
                    }

                    if (season.teams.length === 0) {
                        return (
                            <div
                                key={season.seasonId}
                                className="bg-[#F1ECE1] p-4 rounded-[10px] border-[1.5px] border-dashed border-[#191D23]/40 flex flex-col items-center justify-center text-center space-y-1 min-h-[168px]"
                            >
                                <div className="font-mono text-xs font-bold text-[#525866] uppercase tracking-wider">
                                    {season.seasonName}
                                </div>
                                <div className="text-[#525866] font-semibold text-xs">No qualifying teams</div>
                            </div>
                        );
                    }

                    return (
                        <div
                            key={season.seasonId}
                            className="varsity-card-sm overflow-hidden min-h-[168px] flex flex-col"
                        >
                            <div className="bg-[#F1ECE1] border-b-[1.5px] border-[#191D23] px-3.5 py-2 font-mono text-xs font-extrabold text-[#191D23] uppercase tracking-wider">
                                {season.seasonName}
                            </div>
                            <div className="p-3.5 space-y-2.5 flex-1">
                                {season.teams.map((team, index) => (
                                    <div key={team.id} className="flex items-start gap-2.5">
                                        <span
                                            className={`w-6 h-6 rounded border border-[#191D23] font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${getRankBadgeClass(index)}`}
                                            aria-label={index === 0 ? 'First place' : index === 1 ? 'Second place' : 'Third place'}
                                        >
                                            0{index + 1}
                                        </span>
                                        <div className="flex-1 min-w-0">
                                            <div
                                                className="text-xs font-bold text-[#191D23] leading-tight truncate"
                                                title={formatTeamName(team.players)}
                                            >
                                                {formatTeamName(team.players)}
                                            </div>
                                            <div className="flex items-center gap-2 mt-0.5 font-mono text-xs">
                                                <span className={`font-extrabold ${getWinPercentageColor(team.gameWinPercentage)}`}>
                                                    {Math.round(team.gameWinPercentage)}%
                                                </span>
                                                <span className="text-[#525866]">
                                                    {team.totalIndividualGames}g
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
