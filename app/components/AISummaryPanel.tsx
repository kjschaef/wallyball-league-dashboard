'use client';

import { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

interface AISummaryPanelProps {
    onAskAI?: () => void;
}

export function AISummaryPanel({ onAskAI }: AISummaryPanelProps) {
    const [summary, setSummary] = useState<string>('');
    const [loading, setLoading] = useState(true);
    const [isExpanded, setIsExpanded] = useState(false);

    useEffect(() => {
        let ignore = false;

        const fetchSummary = async () => {
            try {
                const response = await fetch('/api/daily-summary');
                if (response.ok) {
                    const data = await response.json();
                    if (!ignore) {
                        setSummary(data.summary);
                    }
                }
            } catch (error) {
                console.error('Failed to fetch daily summary:', error);
            } finally {
                if (!ignore) {
                    setLoading(false);
                }
            }
        };

        fetchSummary();

        return () => {
            ignore = true;
        };
    }, []);

    if (loading) {
        return (
            <div className="scoreboard-panel shadow-[3px_3px_0_#1D4ED8] px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <span className="inline-block px-2 py-0.5 rounded text-xs font-extrabold uppercase tracking-wider bg-[#F59E0B] text-[#191D23]">
                        Gym Notes
                    </span>
                    <span className="text-slate-300 text-xs sm:text-sm animate-pulse">
                        Generating daily summary...
                    </span>
                </div>
            </div>
        );
    }

    if (!summary) return null;

    return (
        <div className="scoreboard-panel shadow-[3px_3px_0_#1D4ED8] p-3.5 sm:p-4">
            <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                aria-expanded={isExpanded}
                aria-controls="ai-summary-content"
                className="w-full flex items-center justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] rounded-sm"
            >
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span className="inline-block px-2 py-0.5 rounded text-xs font-extrabold uppercase tracking-wider bg-[#F59E0B] text-[#191D23] shrink-0">
                        Gym Notes
                    </span>
                    <span className="text-sm font-bold text-[#FAF7F2] truncate">
                        Daily League Recap &amp; Standings Briefing
                    </span>
                </div>
                <div className="flex items-center gap-1 text-xs font-bold text-[#F59E0B] hover:text-amber-300 shrink-0">
                    <span>{isExpanded ? 'Collapse' : 'Expand summary'}</span>
                    {isExpanded ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    )}
                </div>
            </button>

            {isExpanded && (
                <div id="ai-summary-content" className="pt-3.5 border-t border-white/15 mt-3.5 space-y-3">
                    <div className="prose prose-sm prose-invert max-w-none text-slate-200 leading-relaxed">
                        <ReactMarkdown>{summary}</ReactMarkdown>
                    </div>
                    {onAskAI && (
                        <button
                            type="button"
                            onClick={onAskAI}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F59E0B] hover:text-amber-300 hover:underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] rounded"
                        >
                            <span>Read full report</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
