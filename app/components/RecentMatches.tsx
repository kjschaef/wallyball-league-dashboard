'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { GameHistory, MatchHistoryItem } from './GameHistory';

export function RecentMatches() {
  const [loading, setLoading] = useState(true);
  const [matches, setMatches] = useState<MatchHistoryItem[]>([]);

  useEffect(() => {
    const fetchRecentMatches = async () => {
      try {
        const response = await fetch('/api/matches?limit=10');
        if (!response.ok) {
          throw new Error('Failed to fetch recent matches');
        }
        const data = await response.json();
        const lastDayMatches = filterLastDayMatches(data);
        setMatches(lastDayMatches);
      } catch (error) {
        console.error('Error fetching recent matches:', error);
        setMatches([]);
      } finally {
        setLoading(false);
      }
    };

    fetchRecentMatches();
  }, []);

  const filterLastDayMatches = (matches: MatchHistoryItem[]): MatchHistoryItem[] => {
    if (matches.length === 0) return [];
    const sortedMatches = [...matches].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    const mostRecentDate = new Date(sortedMatches[0].date).toDateString();
    return sortedMatches.filter(
      (match) => new Date(match.date).toDateString() === mostRecentDate
    );
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="h-6 w-64 bg-[#F1ECE1] rounded animate-pulse" />
        <div className="h-20 varsity-card-sm animate-pulse" />
        <div className="h-20 varsity-card-sm animate-pulse" />
      </div>
    );
  }

  const matchDate = matches.length > 0 ? new Date(matches[0].date) : null;
  const titleDate = matchDate
    ? matchDate.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';

  if (matches.length === 0) {
    return (
      <div className="space-y-3">
        <h2 className="font-display text-xl font-extrabold text-[#191D23]">
          Recent Matches
        </h2>
        <div className="varsity-card-sm text-center py-8 text-[#525866] text-sm">
          No matches found.
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-extrabold text-[#191D23]">
            Last Games Played — {titleDate}
          </h2>
          <p className="text-xs text-[#525866]">
            Tap any box score to inspect set scores and Elo shifts
          </p>
        </div>
        <Link
          href="/games"
          className="varsity-btn inline-flex items-center gap-1.5 rounded-md bg-white hover:bg-[#F1ECE1] px-3 py-1.5 text-xs font-bold text-[#1D4ED8]"
        >
          <span>View all matches</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <GameHistory games={matches} />
    </section>
  );
}
