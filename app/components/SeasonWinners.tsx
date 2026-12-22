'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Trophy } from 'lucide-react';
import { useSeasonChampions, Winner } from '../hooks/useSeasonChampions';

const SEASONS_WITH_CUSTOM_IMAGES = ['2025'] as const;

export function QuarterlyChampions() {
    const { data: winners = [], isLoading, isError } = useSeasonChampions();

    if (isLoading) {
        return <div className="text-center py-8 text-sm text-[#525866]">Loading champions...</div>;
    }
    if (isError) {
        return <div className="text-center py-8 text-sm font-semibold text-red-700">Failed to load champions. Please try again later.</div>;
    }

    const quarterlySeasons = winners.filter((w) => !w.isAnnual);
    if (quarterlySeasons.length === 0) return null;

    return (
        <div className="space-y-4">
            <h2 className="font-display text-2xl font-extrabold text-[#191D23] border-b-2 border-[#191D23]/15 pb-2">
                Season Champions
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                {quarterlySeasons.map((winner) => {
                    if (winner.status === 'incomplete' || !winner.player) {
                        return (
                            <div
                                key={winner.seasonId}
                                className="bg-[#F1ECE1] p-3.5 rounded-[10px] border-[1.5px] border-dashed border-[#191D23]/40 flex flex-col items-center justify-center text-center space-y-1 min-h-[136px]"
                            >
                                <div className="font-mono text-xs font-bold text-[#525866] uppercase tracking-wider">
                                    {winner.seasonName}
                                </div>
                                <div className="text-[#525866] font-semibold text-xs">In Progress</div>
                            </div>
                        );
                    }

                    return (
                        <div
                            key={winner.seasonId}
                            className="varsity-card-sm overflow-hidden flex flex-col min-h-[136px]"
                        >
                            <div className="bg-[#191D23] px-3 py-1.5 flex items-center justify-between text-[11px] font-mono font-bold uppercase tracking-wider text-slate-200">
                                <span>{winner.seasonName}</span>
                                <Trophy className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                            </div>
                            <div className="p-3 flex-1 flex flex-col items-center justify-center text-center space-y-1">
                                <h3 className="font-display text-sm font-extrabold text-[#191D23] leading-tight">
                                    {winner.player.name}
                                </h3>
                                <div className="font-mono text-lg font-extrabold text-[#1D4ED8]">
                                    {winner.player.winPercentage.toFixed(1)}%
                                </div>
                                <p className="font-mono text-xs text-[#525866]">
                                    {winner.player.record.wins} Wins
                                </p>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export function AnnualChampions() {
    const { data: winners = [], isLoading, isError } = useSeasonChampions();

    if (isLoading || isError) return null;

    const annualSeasons = winners.filter((w) => w.isAnnual);
    if (annualSeasons.length === 0) return null;

    return (
        <div className="space-y-4">
            <h2 className="font-display text-2xl font-extrabold text-[#191D23] border-b-2 border-[#191D23]/15 pb-2">
                Annual Champions
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                {annualSeasons.map((winner) => (
                    <AnnualChampionCard key={winner.seasonId} winner={winner} />
                ))}
            </div>
        </div>
    );
}

function AnnualChampionCard({ winner }: { winner: Winner }) {
    const [imageError, setImageError] = useState(false);
    const hasCustomImage = SEASONS_WITH_CUSTOM_IMAGES.includes(
        winner.seasonName as typeof SEASONS_WITH_CUSTOM_IMAGES[number]
    );

    if (winner.status === 'incomplete' || !winner.player) {
        return (
            <div className="relative aspect-[2/3] w-full max-w-sm mx-auto bg-[#F1ECE1] rounded-[12px] flex flex-col items-center justify-center p-6 text-center border-2 border-dashed border-[#191D23]/40">
                <span className="font-display text-2xl font-extrabold text-[#525866] mb-1">
                    {winner.seasonName}
                </span>
                <span className="text-sm text-[#525866] font-semibold">In Progress</span>
                <Trophy className="w-12 h-12 mt-4 text-[#191D23]/20" aria-hidden="true" />
            </div>
        );
    }

    if (hasCustomImage && !imageError) {
        return (
            <div className="relative aspect-[2/3] w-full max-w-sm mx-auto overflow-hidden rounded-[12px] border-2 border-[#191D23] shadow-[4px_4px_0_#191D23] bg-[#191D23]">
                <Image
                    src={`/images/champions/${winner.seasonName}.jpg`}
                    alt={`${winner.seasonName} Champion: ${winner.player.name}`}
                    fill
                    className="object-cover"
                    onError={() => setImageError(true)}
                />
            </div>
        );
    }

    return (
        <div className="relative aspect-[2/3] w-full max-w-sm mx-auto bg-[#191D23] text-[#FAF7F2] rounded-[12px] border-2 border-[#191D23] shadow-[4px_4px_0_#1D4ED8] flex flex-col items-center justify-center p-6 text-center">
            <div className="absolute top-4 left-0 right-0 text-center">
                <span className="bg-[#F59E0B] text-[#191D23] px-3 py-1 rounded text-xs font-extrabold tracking-wider uppercase">
                    Annual Champion
                </span>
            </div>
            <div className="font-display text-4xl font-extrabold text-white mb-4">
                {winner.seasonName}
            </div>
            <Trophy className="w-14 h-14 text-[#F59E0B] my-3" aria-hidden="true" />
            <h3 className="font-display text-2xl font-extrabold text-white mt-2">
                {winner.player.name}
            </h3>
            <div className="font-mono text-xl font-extrabold text-[#F59E0B] mt-2">
                {winner.player.winPercentage.toFixed(1)}%
            </div>
        </div>
    );
}
