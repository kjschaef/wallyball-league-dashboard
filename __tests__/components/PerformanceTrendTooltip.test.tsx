import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PerformanceTrendTooltip } from '@/app/components/PerformanceTrendTooltip';
import { COLORS } from '@/app/components/PerformanceTrend';
import { getRelativeLuminance } from '@/app/lib/tooltip';

describe('PerformanceTrendTooltip', () => {
  it('returns null when inactive or empty payload', () => {
    const { container, rerender } = render(
      <PerformanceTrendTooltip
        active={false}
        payload={[{ name: 'Alice', value: 60, color: '#0EA5E9' }]}
        label="2026-10-23"
        metric="winPercentage"
        trendsData={[]}
        playerStats={[]}
        dateRange={[]}
      />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <PerformanceTrendTooltip
        active={true}
        payload={[]}
        label="2026-10-23"
        metric="winPercentage"
        trendsData={[]}
        playerStats={[]}
        dateRange={[]}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders bold, descending-sorted rows with no black/near-black font colors for winPercentage', () => {
    render(
      <PerformanceTrendTooltip
        active={true}
        label="2026-10-23"
        metric="winPercentage"
        trendsData={[]}
        playerStats={[]}
        dateRange={[]}
        payload={[
          { name: 'Charlie', value: 50, color: '#191D23' },
          { name: 'Alice', value: 75, color: '#1D4ED8' },
          { name: 'Bob', value: 62.5, color: '#0EA5E9' },
        ]}
      />
    );

    const tooltip = screen.getByTestId('performance-trend-tooltip');
    expect(tooltip).toHaveClass('font-bold');
    expect(screen.getByText('Oct 23, 2026')).toBeInTheDocument();

    const rows = screen.getAllByTestId('tooltip-row');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Alice : 75%');
    expect(rows[1]).toHaveTextContent('Bob : 62.5%');
    expect(rows[2]).toHaveTextContent('Charlie : 50%');

    for (const row of rows) {
      expect(row).toHaveClass('font-bold');
      expect(row.style.color).not.toBe('rgb(25, 29, 35)');
      expect(row.style.color).not.toBe('rgb(0, 0, 0)');
    }
    expect(rows[2].style.color).toBe('rgb(250, 247, 242)');
  });

  it('formats Elo values correctly', () => {
    render(
      <PerformanceTrendTooltip
        active={true}
        label="2026-10-23"
        metric="elo"
        trendsData={[]}
        playerStats={[]}
        dateRange={[]}
        payload={[{ name: 'Alice', value: 1612.4, color: '#000000' }]}
      />
    );

    const row = screen.getByTestId('tooltip-row');
    expect(row).toHaveTextContent('Alice : 1612 Power Ranking');
    expect(row).toHaveClass('font-bold');
    expect(row.style.color).toBe('rgb(250, 247, 242)');
  });

  it('ensures PerformanceTrend COLORS palette excludes black and near-black colors', () => {
    expect(COLORS).not.toContain('#191D23');
    expect(COLORS).not.toContain('#000000');
    for (const color of COLORS) {
      const luminance = getRelativeLuminance(color);
      expect(luminance).not.toBeNull();
      expect(luminance!).toBeGreaterThanOrEqual(0.08);
    }
  });
});
