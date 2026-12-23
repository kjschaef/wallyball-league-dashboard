"use client";

import type { EditableManualMatch, MatchValidationSummary } from "./whiteboardManualModel";

interface WhiteboardMatchTabsProps {
  matches: EditableManualMatch[];
  validations: MatchValidationSummary[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
}

export function WhiteboardMatchTabs({
  matches,
  validations,
  activeIndex,
  onSelectIndex,
}: WhiteboardMatchTabsProps) {
  const otherFlagged = matches
    .map((m, idx) => ({
      matchNumber: m.matchNumber,
      idx,
      count: m.played ? validations[idx].blockingErrors.length : 0,
    }))
    .filter((entry) => entry.idx !== activeIndex && entry.count > 0);

  return (
    <div className="space-y-2">
      <div role="tablist" aria-label="Whiteboard matches" className="flex flex-wrap gap-1.5">
        {matches.map((m, idx) => {
          const v = validations[idx];
          const isSelected = idx === activeIndex;
          const wins1 = m.gameScores.filter((g) => g.teamOneScore > g.teamTwoScore).length;
          const wins2 = m.gameScores.filter((g) => g.teamTwoScore > g.teamOneScore).length;
          let pillText = `${wins1}-${wins2} · Ready`;
          let pillClass = "bg-[#DCFCE7] text-[#14532D] border-[#15803D]";
          if (!m.played) {
            pillText = "Unplayed";
            pillClass = "bg-slate-100 text-slate-600 border-slate-300";
          } else if (v.blockingErrors.length > 0) {
            pillText = `${v.blockingErrors.length} issue${v.blockingErrors.length !== 1 ? "s" : ""}`;
            pillClass = "bg-red-100 text-red-900 border-red-400";
          } else if (v.warnings.length > 0) {
            pillText = `${wins1}-${wins2} · Check`;
            pillClass = "bg-amber-100 text-amber-900 border-amber-400";
          }
          return (
            <button
              key={m.matchNumber}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectIndex(idx)}
              className={`inline-flex items-center gap-2 rounded-md border-[1.5px] px-3 py-1.5 text-xs font-extrabold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                isSelected
                  ? "border-[#191D23] bg-[#191D23] text-white shadow-[2px_2px_0_#1D4ED8]"
                  : "border-[#191D23]/30 bg-[#FAF7F2] text-[#191D23] hover:bg-[#F1ECE1]"
              }`}
            >
              <span>Match {m.matchNumber}</span>
              <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${pillClass}`}>
                {pillText}
              </span>
            </button>
          );
        })}
      </div>

      {otherFlagged.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-900">
          <span>Other matches need attention:</span>
          {otherFlagged.map((entry) => (
            <button
              key={entry.matchNumber}
              type="button"
              onClick={() => onSelectIndex(entry.idx)}
              className="underline font-bold hover:text-red-700 cursor-pointer"
            >
              Jump to Match {entry.matchNumber}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
