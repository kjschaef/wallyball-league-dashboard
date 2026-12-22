import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AISummaryPanel } from '@/app/components/AISummaryPanel';

jest.mock('react-markdown', () => {
  return function MockReactMarkdown({ children }: { children: React.ReactNode }) {
    return <div data-testid="markdown">{children}</div>;
  };
});

describe('AISummaryPanel (Gym Notes)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('shows loading placeholder while generating daily summary', async () => {
    global.fetch = jest.fn().mockImplementation(() => new Promise(() => {}));

    render(<AISummaryPanel />);

    expect(screen.getByText('Gym Notes')).toBeInTheDocument();
    expect(screen.getByText('Generating daily summary...')).toBeInTheDocument();
  });

  it('renders matte charcoal Gym Notes collapsed by default and can expand/collapse', async () => {
    const mockSummary = 'Here is the summary of recent matches and player stats.';
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ summary: mockSummary }),
    });

    const onAskAIMock = jest.fn();

    const { container } = render(<AISummaryPanel onAskAI={onAskAIMock} />);

    const toggleButton = await screen.findByRole('button', { name: /Gym Notes/i });
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(/Expand summary/i)).toBeInTheDocument();

    // Verify rainbow gradient styling is gone
    expect(container.innerHTML).not.toContain('via-purple-500');
    expect(container.innerHTML).not.toContain('to-pink-500');

    expect(screen.queryByText(mockSummary)).not.toBeInTheDocument();
    expect(screen.queryByText(/Read full report/i)).not.toBeInTheDocument();

    fireEvent.click(toggleButton);

    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Collapse/i)).toBeInTheDocument();
    expect(screen.getByText(mockSummary)).toBeInTheDocument();

    const readFullReportBtn = screen.getByRole('button', { name: /Read full report/i });
    fireEvent.click(readFullReportBtn);
    expect(onAskAIMock).toHaveBeenCalledTimes(1);

    fireEvent.click(toggleButton);

    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(mockSummary)).not.toBeInTheDocument();
  });

  it('renders nothing when summary is empty', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ summary: '' }),
    });

    const { container } = render(<AISummaryPanel />);

    await waitFor(() => {
      expect(screen.queryByText('Generating daily summary...')).not.toBeInTheDocument();
    });

    expect(container.firstChild).toBeNull();
  });

  it('handles fetch errors gracefully without crashing', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('Network error'));
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const { container } = render(<AISummaryPanel />);

    await waitFor(() => {
      expect(screen.queryByText('Generating daily summary...')).not.toBeInTheDocument();
    });

    expect(container.firstChild).toBeNull();
    consoleErrorSpy.mockRestore();
  });
});
