import fs from 'fs';
import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { RecordMatchModal } from '@/app/components/RecordMatchModal';
import { normalizeWhiteboardMatches } from '@/app/lib/whiteboard';
import {
  WHITEBOARD_ROSTER,
  getWhiteboardFixture,
} from '../../tests/fixtures/whiteboard/fixtures';

describe('RecordMatchModal', () => {
  const mockSubmit = jest.fn().mockResolvedValue(true);
  const mockClose = jest.fn();

  const switchToManual = async () => {
    const manualTab = screen.getByRole('tab', { name: /Manual Entry/i });
    await act(async () => {
      fireEvent.click(manualTab);
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn().mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 1, name: 'Active Alice', lastGameDate: new Date().toISOString() },
            { id: 2, name: 'Active Bob', lastGameDate: new Date().toISOString() },
            { id: 3, name: 'Inactive Charlie', lastGameDate: '2024-01-01T00:00:00.000Z' },
          ],
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });
  });

  it('defaults to the Whiteboard Photo tab and shows no-admin helper copy', async () => {
    await act(async () => {
      render(
        <RecordMatchModal
          isOpen={true}
          onClose={mockClose}
          onSubmit={mockSubmit}
        />
      );
    });

    expect(screen.getByRole('tab', { name: /Whiteboard Photo/i })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByRole('tab', { name: /Manual Entry/i })).toHaveAttribute(
      'aria-selected',
      'false'
    );
    expect(screen.getByRole('heading', { name: 'Upload a whiteboard photo' })).toBeInTheDocument();
    expect(screen.getByText(/no admin login required/i)).toBeInTheDocument();
  });

  it('opens directly on Manual Entry when suggestedTeams are provided without initialMode', async () => {
    await act(async () => {
      render(
        <RecordMatchModal
          isOpen={true}
          onClose={mockClose}
          onSubmit={mockSubmit}
          suggestedTeams={{ teamOne: [1], teamTwo: [2] }}
        />
      );
    });

    expect(screen.getByRole('tab', { name: /Manual Entry/i })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Date')).toBeInTheDocument();
  });

  it('uploads real IMG_3881.jpg from the Whiteboard Photo tab and invokes onWhiteboardLogged', async () => {
    const fixture = getWhiteboardFixture('img-3881');
    const normalized = normalizeWhiteboardMatches(fixture.rawMatches, WHITEBOARD_ROSTER);
    const jpegBytes = fs.readFileSync(fixture.filePath);
    const photoFile = new File([Uint8Array.from(jpegBytes)], fixture.filename, {
      type: 'image/jpeg',
    });
    const mockOnWhiteboardLogged = jest.fn();

    global.fetch = jest.fn().mockImplementation((url: RequestInfo | URL) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () =>
            WHITEBOARD_ROSTER.map((name, i) => ({
              id: i + 1,
              name,
              lastGameDate: new Date().toISOString(),
            })),
        } as Response);
      }
      if (requestUrl === '/api/chatbot/whiteboard') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            response: 'Parsed matches',
            type: 'whiteboard_results',
            date: '2026-10-23',
            additionalData: {
              matches: normalized.matches,
              roster: WHITEBOARD_ROSTER,
              date: '2026-10-23',
            },
          }),
        } as Response);
      }
      if (requestUrl === '/api/chatbot/whiteboard/log') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ logged: [{ id: 1 }, { id: 2 }, { id: 3 }] }),
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(
        <RecordMatchModal
          isOpen={true}
          onClose={mockClose}
          onSubmit={mockSubmit}
          onWhiteboardLogged={mockOnWhiteboardLogged}
        />
      );
    });

    const fileInput = screen.getByTestId('modal-whiteboard-file-input');
    fireEvent.change(fileInput, { target: { files: [photoFile] } });

    await waitFor(() => {
      expect(screen.getByRole('tablist', { name: 'Whiteboard matches' })).toBeInTheDocument();
    });

    expect(screen.getByRole('tab', { name: /Match 1/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /Match 2/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Match 3/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Nate King' })[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Team 1 score for Game 1')).toHaveValue(5);
    expect(screen.getByTestId('match-warning-box')).toHaveTextContent('"Hod" was read as "Chris Hodnett"');

    // Tapping uploaded whiteboard preview opens enlarged lightbox
    fireEvent.click(screen.getByRole('button', { name: 'Enlarge uploaded whiteboard' }));
    expect(screen.getByRole('dialog', { name: 'Enlarged whiteboard preview' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close enlarged preview' }));
    expect(screen.queryByRole('dialog', { name: 'Enlarged whiteboard preview' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirm & log 3 matches for 2026-10-23/i }));

    await waitFor(() => {
      expect(mockOnWhiteboardLogged).toHaveBeenCalledWith(3, '2026-10-23');
    });
  });

  it('renders active players and moves inactive players into a collapsed subsection', async () => {
    await act(async () => {
      render(
        <RecordMatchModal
          isOpen={true}
          onClose={mockClose}
          onSubmit={mockSubmit}
        />
      );
    });
    await switchToManual();

    // Active players should be visible
    expect(await screen.findAllByRole('button', { name: 'Active Alice' })).toHaveLength(2); // Team One & Team Two
    expect(screen.getAllByRole('button', { name: 'Active Bob' })).toHaveLength(2);

    // Inactive player should NOT be in document before expanding
    expect(screen.queryByRole('button', { name: 'Inactive Charlie' })).not.toBeInTheDocument();

    // Toggle button for inactive players should be present
    const inactiveToggles = screen.getAllByRole('button', { name: /Inactive Players \(1\)/i });
    expect(inactiveToggles).toHaveLength(2);

    // Click to expand Inactive Players in Team One
    await act(async () => {
      fireEvent.click(inactiveToggles[0]);
    });

    // Now Inactive Charlie should appear in Team One
    const inactiveCharlieBtns = screen.getAllByRole('button', { name: 'Inactive Charlie' });
    expect(inactiveCharlieBtns).toHaveLength(1);

    // Inactive player can be selected
    await act(async () => {
      fireEvent.click(inactiveCharlieBtns[0]);
    });

    expect(inactiveCharlieBtns[0]).toHaveAttribute('aria-pressed', 'true');
  });

  it('defaults the log game scores toggle to ON', async () => {
    await act(async () => {
      render(
        <RecordMatchModal
          isOpen={true}
          onClose={mockClose}
          onSubmit={mockSubmit}
        />
      );
    });
    await switchToManual();

    const toggle = screen.getByRole('switch');
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Game Scores')).toBeInTheDocument();
  });

  it('places manually marked inactive players (isActive: false) in the inactive subsection even if played recently', async () => {
    global.fetch = jest.fn().mockImplementation((url: RequestInfo) => {
      const requestUrl = String(url);
      if (requestUrl === '/api/players') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: 1, name: 'Active Alice', lastGameDate: new Date().toISOString(), isActive: true },
            { id: 2, name: 'Active Bob', lastGameDate: new Date().toISOString(), isActive: true },
            { id: 4, name: 'Manual Inactive Dave', lastGameDate: new Date().toISOString(), isActive: false },
          ],
        } as Response);
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) } as Response);
    });

    await act(async () => {
      render(
        <RecordMatchModal
          isOpen={true}
          onClose={mockClose}
          onSubmit={mockSubmit}
        />
      );
    });
    await switchToManual();

    // Dave should be under inactive players toggle, not in main active buttons
    expect(screen.queryByRole('button', { name: 'Manual Inactive Dave' })).not.toBeInTheDocument();

    const inactiveToggles = screen.getAllByRole('button', { name: /Inactive Players \(1\)/i });
    expect(inactiveToggles).toHaveLength(2);

    // Expand Inactive Players in Team One
    await act(async () => {
      fireEvent.click(inactiveToggles[0]);
    });

    const daveBtn = screen.getByRole('button', { name: 'Manual Inactive Dave' });
    expect(daveBtn).toBeInTheDocument();

    // Select Dave
    await act(async () => {
      fireEvent.click(daveBtn);
    });

    expect(daveBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('constrains the date input inside a flex overflow-hidden wrapper to prevent mobile overflow', async () => {
    await act(async () => {
      render(
        <RecordMatchModal
          isOpen={true}
          onClose={mockClose}
          onSubmit={mockSubmit}
        />
      );
    });
    await switchToManual();

    const dateInput = screen.getByLabelText('Date');
    expect(dateInput).toHaveAttribute('type', 'date');
    expect(dateInput).toHaveClass('min-w-0', 'max-w-full', 'appearance-none', 'p-0', 'border-0');

    const wrapper = dateInput.parentElement;
    expect(wrapper).not.toBeNull();
    expect(wrapper).toHaveClass('flex', 'w-full', 'min-w-0', 'max-w-full', 'overflow-hidden');
  });
});
