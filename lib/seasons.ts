export interface SeasonInfo {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  is_active?: boolean;
}

function quarterForDate(d: Date) {
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const quarter = month >= 10 ? 4 : month >= 7 ? 3 : month >= 4 ? 2 : 1;
  let start_date = '';
  let end_date = '';
  if (quarter === 1) {
    start_date = `${year}-01-01`;
    end_date = `${year}-03-31`;
  } else if (quarter === 2) {
    start_date = `${year}-04-01`;
    end_date = `${year}-06-30`;
  } else if (quarter === 3) {
    start_date = `${year}-07-01`;
    end_date = `${year}-09-30`;
  } else {
    start_date = `${year}-10-01`;
    end_date = `${year}-12-31`;
  }
  return { year, quarter, start_date, end_date };
}

export function getCurrentSeasonByDate(date: Date) {
  const q = quarterForDate(date);
  return { name: `${q.year} Q${q.quarter}`, start_date: q.start_date, end_date: q.end_date };
}

// listSeasons: returns computed quarter seasons between an optional earliestDate and now.
// If earliestDate is omitted, returns the last `numberOfQuarters` quarters (default 8).
export function listSeasons(numberOfQuarters = 8, earliestDate?: string): SeasonInfo[] {
  const now = new Date();
  const current = quarterForDate(now);

  let seasons: Array<{ year: number; quarter: number; start_date: string; end_date: string }> = [];

  if (earliestDate) {
    const d = new Date(earliestDate);
    const start = quarterForDate(d);
    // Build from start (inclusive) forward to current (inclusive)
    let y = start.year;
    let q = start.quarter;
    while (y < current.year || (y === current.year && q <= current.quarter)) {
      const sd = (q === 1) ? `${y}-01-01` : (q === 2) ? `${y}-04-01` : (q === 3) ? `${y}-07-01` : `${y}-10-01`;
      const ed = (q === 1) ? `${y}-03-31` : (q === 2) ? `${y}-06-30` : (q === 3) ? `${y}-09-30` : `${y}-12-31`;
      seasons.push({ year: y, quarter: q, start_date: sd, end_date: ed });
      q++;
      if (q > 4) { q = 1; y++; }
      // safety guard
      if (seasons.length > 200) break;
    }
    // reverse so current quarter is first
    seasons = seasons.reverse();
  } else {
    // build last N quarters
    let y = current.year;
    let q = current.quarter;
    for (let i = 0; i < numberOfQuarters; i++) {
      const sd = (q === 1) ? `${y}-01-01` : (q === 2) ? `${y}-04-01` : (q === 3) ? `${y}-07-01` : `${y}-10-01`;
      const ed = (q === 1) ? `${y}-03-31` : (q === 2) ? `${y}-06-30` : (q === 3) ? `${y}-09-30` : `${y}-12-31`;
      seasons.push({ year: y, quarter: q, start_date: sd, end_date: ed });
      q--;
      if (q < 1) { q = 4; y--; }
    }
  }

  // Create map of quarters with deterministic IDs
  // ID Format: YYYYQ (e.g. 20251 for 2025 Q1)
  const quarterSeasons: SeasonInfo[] = seasons.map((s, idx) => ({
    id: s.year * 10 + s.quarter,
    name: `${s.year} Q${s.quarter}`,
    start_date: s.start_date,
    end_date: s.end_date,
    is_active: idx === 0
  }));

  // Extract unique years and create annual seasons
  // ID Format: YYYY0 (e.g. 20250 for 2025 Full Year)
  const years = Array.from(new Set(seasons.map(s => s.year))).sort((a, b) => b - a);
  const annualSeasons: SeasonInfo[] = years.map(year => ({
    id: year * 10,
    name: `${year}`,
    start_date: `${year}-01-01`,
    end_date: `${year}-12-31`,
    is_active: false
  }));

  // Combine
  return [...quarterSeasons, ...annualSeasons];
}

export function getSeasonById(id: number): SeasonInfo | null {
  if (id === 0) return { id: 0, name: 'Lifetime', start_date: '', end_date: '' };

  // Parse deterministic ID
  const quarter = id % 10;
  const year = Math.floor(id / 10);

  if (quarter === 0) {
    // Annual Season
    return {
      id,
      name: `${year}`,
      start_date: `${year}-01-01`,
      end_date: `${year}-12-31`,
      is_active: false
    };
  } else if (quarter >= 1 && quarter <= 4) {
    // Quarterly Season
    const start_date = (quarter === 1) ? `${year}-01-01` : (quarter === 2) ? `${year}-04-01` : (quarter === 3) ? `${year}-07-01` : `${year}-10-01`;
    const end_date = (quarter === 1) ? `${year}-03-31` : (quarter === 2) ? `${year}-06-30` : (quarter === 3) ? `${year}-09-30` : `${year}-12-31`;
    return {
      id,
      name: `${year} Q${quarter}`,
      start_date,
      end_date,
      is_active: false // We can't easily determine active here without 'now', defaulting false is usually fine for lookup
    };
  }

  return null;
}

export function getSeasonIdFromMatch(matchDate: string, _seasons?: SeasonInfo[]): number | null {
  const date = new Date(matchDate);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const quarter = month >= 10 ? 4 : month >= 7 ? 3 : month >= 4 ? 2 : 1;

  // Returns the Quarter ID by default as it's the primary unit
  return year * 10 + quarter;
}

/** First quarterly season ID subject to the once-per-month standings qualification rule (2026 Q4). */
export const MONTHLY_QUALIFICATION_START_SEASON_ID = 20264;

const SHORT_MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-\d{2}$/;

export function isQuarterlySeasonId(id: number): boolean {
  return (
    Number.isInteger(id) &&
    id > 0 &&
    Math.floor(id / 10) >= 2000 &&
    id % 10 >= 1 &&
    id % 10 <= 4
  );
}

export function parseSeasonIdFromDates(startDate?: string, endDate?: string): number | null {
  if (!startDate || !endDate) return null;
  const startMatch = ISO_DATE_PREFIX_RE.exec(startDate.slice(0, 10));
  const endMatch = ISO_DATE_PREFIX_RE.exec(endDate.slice(0, 10));
  if (!startMatch || !endMatch) return null;

  const startYear = Number(startMatch[1]);
  const startMonth = Number(startMatch[2]);
  const endYear = Number(endMatch[1]);
  const endMonth = Number(endMatch[2]);

  if (startYear !== endYear) return null;

  if (startMonth === 1 && endMonth === 3) return startYear * 10 + 1;
  if (startMonth === 4 && endMonth === 6) return startYear * 10 + 2;
  if (startMonth === 7 && endMonth === 9) return startYear * 10 + 3;
  if (startMonth === 10 && endMonth === 12) return startYear * 10 + 4;

  return null;
}

export function doesSeasonRequireMonthlyPlay(
  season: Partial<Pick<SeasonInfo, 'id' | 'start_date' | 'end_date'>> | null | undefined
): boolean {
  if (!season) return false;
  const seasonId =
    typeof season.id === 'number'
      ? season.id
      : parseSeasonIdFromDates(season.start_date, season.end_date);
  return (
    seasonId !== null &&
    isQuarterlySeasonId(seasonId) &&
    seasonId >= MONTHLY_QUALIFICATION_START_SEASON_ID
  );
}

export function getSeasonMonths(
  season: Partial<Pick<SeasonInfo, 'start_date' | 'end_date'>> | null | undefined
): string[] {
  if (!season?.start_date || !season?.end_date) return [];
  const startMatch = ISO_DATE_PREFIX_RE.exec(season.start_date.slice(0, 10));
  const endMatch = ISO_DATE_PREFIX_RE.exec(season.end_date.slice(0, 10));
  if (!startMatch || !endMatch) return [];

  let year = Number(startMatch[1]);
  let month = Number(startMatch[2]);
  const endYear = Number(endMatch[1]);
  const endMonth = Number(endMatch[2]);

  if (month < 1 || month > 12 || endMonth < 1 || endMonth > 12) return [];
  if (year > endYear || (year === endYear && month > endMonth)) return [];

  const months: string[] = [];
  while (year < endYear || (year === endYear && month <= endMonth)) {
    months.push(`${year}-${String(month).padStart(2, '0')}`);
    month++;
    if (month > 12) {
      month = 1;
      year++;
    }
    if (months.length >= 240) break;
  }

  return months;
}

export function getRequiredSeasonMonths(
  season: Partial<Pick<SeasonInfo, 'id' | 'start_date' | 'end_date'>> | null | undefined,
  referenceDate: Date = new Date()
): string[] {
  if (!doesSeasonRequireMonthlyPlay(season)) return [];
  const currentMonthKey = `${referenceDate.getUTCFullYear()}-${String(
    referenceDate.getUTCMonth() + 1
  ).padStart(2, '0')}`;
  return getSeasonMonths(season).filter((m) => m <= currentMonthKey);
}

export function formatMonthShort(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex >= SHORT_MONTH_NAMES.length) return monthKey;
  return SHORT_MONTH_NAMES[monthIndex];
}
