'use client';

import { useEffect, useState } from 'react';
import Select from 'react-select';

interface Season { id: number; name: string; start_date: string; end_date: string; is_active?: boolean }

interface Props {
  season?: string;
  metric: 'winPercentage' | 'elo';
  compare: number[];
  showAllPlayers?: boolean;
  onChange: (opts: Partial<{ season: string; metric: 'winPercentage' | 'elo'; compare: number[]; showAllPlayers: boolean; action?: string }>) => void;
}

export function PerformanceControls({ season, metric, compare, showAllPlayers = false, onChange }: Props) {
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [activeSeasonId, setActiveSeasonId] = useState<number | null>(null);
  const [players, setPlayers] = useState<Array<{ id: number; name: string }>>([]);
  const [selectedSeason, setSelectedSeason] = useState<string | undefined>(season);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch('/api/seasons');
        if (!res.ok) return;
        const data = await res.json();
        if (mounted) {
          setSeasons(data || []);
          const active = (data || []).find((s: Season) => s.is_active);
          setActiveSeasonId(active ? active.id : null);
          if (active && String(active.id) === String(selectedSeason)) {
            setSelectedSeason('current');
            onChange({ season: 'current' });
          }
        }
      } catch {
        // ignore
      }
    })();
    (async () => {
      try {
        const res = await fetch('/api/players');
        if (!res.ok) return;
        const data = await res.json();
        if (mounted) setPlayers(data || []);
      } catch {
        // ignore
      }
    })();
    return () => { mounted = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setSelectedSeason(season);
  }, [season]);

  useEffect(() => {
    if (season && activeSeasonId && String(season) === String(activeSeasonId)) {
      setSelectedSeason('current');
      onChange({ season: 'current' });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [season, activeSeasonId]);

  return (
    <div className="controls pb-4 border-b border-[#E5DEC9]">
      <div className="primary flex flex-wrap items-end gap-y-3 gap-x-2 sm:gap-3">
        <div className="flex items-end gap-2 sm:gap-3 w-full sm:w-auto sm:contents">
          <div className="flex flex-col flex-1 min-w-0 sm:flex-none">
            <label htmlFor="season-select" id="season-label" className="text-xs font-bold uppercase tracking-wider text-[#525866] mb-1">
              Season
            </label>
            <select
              id="season-select"
              aria-label="Season"
              className="w-full sm:w-40 bg-[#FAF7F2] border-[1.5px] border-[#191D23] px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-bold text-[#191D23] h-9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              value={selectedSeason || 'current'}
              onChange={(e) => {
                setSelectedSeason(e.target.value);
                onChange({ season: e.target.value });
              }}
            >
              <option value="current">Current</option>
              {seasons.filter((s) => !s.is_active).map((s) => (
                <option key={s.id} value={String(s.id)}>{s.name}</option>
              ))}
              <option value="lifetime">Lifetime</option>
            </select>
          </div>

          <div className="flex flex-col shrink-0">
            <span id="metric-label" className="text-xs font-bold uppercase tracking-wider text-[#525866] mb-1">
              Metric
            </span>
            <div className="inline-flex rounded-md border-[1.5px] border-[#191D23] bg-[#F1ECE1] p-0.5 h-9">
              <button
                type="button"
                aria-pressed={metric === 'winPercentage'}
                onClick={() => onChange({ metric: 'winPercentage' })}
                className={`px-2.5 sm:px-3 text-xs font-bold whitespace-nowrap rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                  metric === 'winPercentage'
                    ? 'bg-[#191D23] text-white'
                    : 'bg-transparent text-[#525866] hover:text-[#191D23]'
                }`}
              >
                Win %
              </button>
              <button
                type="button"
                aria-pressed={metric === 'elo'}
                onClick={() => onChange({ metric: 'elo' })}
                className={`px-2.5 sm:px-3 text-xs font-bold whitespace-nowrap rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                  metric === 'elo'
                    ? 'bg-[#191D23] text-white'
                    : 'bg-transparent text-[#525866] hover:text-[#191D23]'
                }`}
              >
                Power Ranking
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-end gap-2 sm:gap-3 w-full sm:w-auto sm:contents">
          <div className="flex flex-col flex-1 min-w-0 sm:flex-none sm:w-[195px]">
            <span id="compare-label" className="text-xs font-bold uppercase tracking-wider text-[#525866] mb-1">
              Compare
            </span>
            <div>
              <Select
                isMulti
                aria-labelledby="compare-label"
                options={players.map((p) => ({ value: p.id, label: p.name }))}
                classNamePrefix="react-select"
                placeholder="Filter players..."
                onChange={(vals: readonly { value: number; label: string }[] | null) =>
                  onChange({ compare: (vals || []).map((v) => v.value) })
                }
                value={players.filter((p) => compare.includes(p.id)).map((p) => ({ value: p.id, label: p.name }))}
                menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
                menuPosition="fixed"
                styles={{
                  menu: (provided) => ({
                    ...provided,
                    maxHeight: 240,
                    zIndex: 9999,
                    border: '1.5px solid #191D23',
                    boxShadow: '3px 3px 0 #191D23',
                    borderRadius: 8,
                  }),
                  menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                  container: (p) => ({ ...p, width: '100%' }),
                  control: (base, state) => ({
                    ...base,
                    minHeight: 36,
                    height: 36,
                    overflow: 'hidden',
                    backgroundColor: '#FAF7F2',
                    borderColor: state.isFocused ? '#1D4ED8' : '#191D23',
                    borderWidth: 1.5,
                    borderRadius: 6,
                    boxShadow: 'none',
                    fontSize: 12,
                    fontWeight: 600,
                  }),
                  valueContainer: (base) => ({ ...base, overflow: 'hidden', padding: '0 8px' }),
                  multiValue: (base) => ({
                    ...base,
                    backgroundColor: '#191D23',
                    color: '#FAF7F2',
                    borderRadius: 4,
                    maxWidth: '100%',
                    overflow: 'hidden',
                  }),
                  multiValueLabel: (base) => ({
                    ...base,
                    color: '#FAF7F2',
                    fontSize: 11,
                    fontWeight: 700,
                    maxWidth: 110,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }),
                  multiValueRemove: (base) => ({
                    ...base,
                    color: '#F59E0B',
                    ':hover': { backgroundColor: '#1D4ED8', color: '#FFFFFF' },
                  }),
                }}
                closeMenuOnSelect={false}
              />
            </div>
          </div>

          <div className="flex items-center h-9 gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={showAllPlayers}
              onClick={() => onChange({ showAllPlayers: !showAllPlayers })}
              className={`${showAllPlayers ? 'bg-[#1D4ED8]' : 'bg-[#E5DFD3]'}
                relative inline-flex h-5 w-10 flex-shrink-0 cursor-pointer rounded-full border-[1.5px] border-[#191D23] transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] focus:ring-offset-1`}
            >
              <span className="sr-only">Show all players</span>
              <span
                aria-hidden="true"
                className={`${showAllPlayers ? 'translate-x-5' : 'translate-x-0.5'}
                  pointer-events-none inline-block h-3.5 w-3.5 mt-[1px] transform rounded-full bg-white border border-[#191D23] transition duration-200 ease-in-out`}
              />
            </button>
            <span className="text-xs font-bold text-[#191D23] whitespace-nowrap">Show All</span>
          </div>

          <div className="sm:ml-auto flex items-center h-9 shrink-0">
            <button
              type="button"
              className="text-xs font-bold text-[#525866] hover:text-[#1D4ED8] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded px-1.5 py-1"
              onClick={() => onChange({ action: 'reset' })}
            >
              Reset
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
