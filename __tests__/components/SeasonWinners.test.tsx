import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AnnualChampions } from '@/app/components/SeasonWinners';
import { MAX_CHAMPION_IMAGE_BYTES } from '@/app/lib/championImages';

let mockIsAdmin = false;
let mockChampionImages: Record<string, { url: string; updatedAt: string }> = {};
const mockWinners = [
  {
    seasonId: 20260,
    seasonName: '2026',
    isAnnual: true,
    status: 'complete' as const,
    player: {
      id: 1,
      name: 'Alice Ace',
      winPercentage: 72.5,
      record: { wins: 29, losses: 11, totalGames: 40, winPercentage: 72.5 },
    },
  },
  {
    seasonId: 20250,
    seasonName: '2025',
    isAnnual: true,
    status: 'complete' as const,
    player: {
      id: 2,
      name: 'Bob Block',
      winPercentage: 68.0,
      record: { wins: 34, losses: 16, totalGames: 50, winPercentage: 68.0 },
    },
  },
];

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({
    src,
    alt,
    unoptimized,
    fill: _fill,
    ...rest
  }: {
    src: string;
    alt: string;
    unoptimized?: boolean;
    fill?: boolean;
    [key: string]: unknown;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      data-unoptimized={unoptimized ? 'true' : 'false'}
      {...rest}
    />
  ),
}));

jest.mock('@/app/components/AdminProvider', () => ({
  useAdmin: () => ({ isAdmin: mockIsAdmin }),
}));

jest.mock('@/app/hooks/useSeasonChampions', () => ({
  useSeasonChampions: () => ({
    data: mockWinners,
    isLoading: false,
    isError: false,
  }),
}));

jest.mock('@/app/hooks/useChampionImages', () => ({
  useChampionImages: () => ({
    data: mockChampionImages,
  }),
}));

function renderAnnualChampions() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AnnualChampions />
    </QueryClientProvider>,
  );
}

describe('AnnualChampions', () => {
  const originalFetch = global.fetch;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAdmin = false;
    mockChampionImages = {};
    global.fetch = jest.fn();
    URL.createObjectURL = jest.fn(() => 'blob:mock-preview-url');
    URL.revokeObjectURL = jest.fn();
  });

  afterAll(() => {
    global.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('hides edit and add photo controls from non-admin users', () => {
    renderAnnualChampions();

    expect(screen.getByText('2026')).toBeInTheDocument();
    expect(screen.getByText('Alice Ace')).toBeInTheDocument();
    expect(screen.getByAltText('2025 Champion: Bob Block')).toHaveAttribute(
      'src',
      '/images/champions/2025.jpg',
    );
    expect(screen.queryByRole('button', { name: /champion picture/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add photo/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit photo/i })).not.toBeInTheDocument();
  });

  it('shows Add Photo for 2026 and Edit Photo for 2025 when admin is signed in', () => {
    mockIsAdmin = true;
    renderAnnualChampions();

    const edit2026 = screen.getByRole('button', { name: 'Edit 2026 champion picture' });
    const edit2025 = screen.getByRole('button', { name: 'Edit 2025 champion picture' });

    expect(edit2026).toHaveTextContent('Add Photo');
    expect(edit2025).toHaveTextContent('Edit Photo');
  });

  it('renders uploaded champion image for 2026 with unoptimized enabled', () => {
    mockIsAdmin = true;
    mockChampionImages = {
      '2026': {
        url: '/api/champion-images/2026?v=1700000000000',
        updatedAt: '2027-01-01T00:00:00.000Z',
      },
    };

    renderAnnualChampions();

    const img = screen.getByAltText('2026 Champion: Alice Ace');
    expect(img).toHaveAttribute('src', '/api/champion-images/2026?v=1700000000000');
    expect(img).toHaveAttribute('data-unoptimized', 'true');
    expect(screen.getByRole('button', { name: 'Edit 2026 champion picture' })).toHaveTextContent(
      'Edit Photo',
    );
  });

  it('uploads a valid image via PUT /api/champion-images/2026 and closes the modal', async () => {
    mockIsAdmin = true;
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        year: '2026',
        url: '/api/champion-images/2026?v=1700000000001',
        updatedAt: '2027-01-01T00:00:00.000Z',
      }),
    });

    renderAnnualChampions();

    fireEvent.click(screen.getByRole('button', { name: 'Edit 2026 champion picture' }));
    expect(screen.getByRole('heading', { name: '2026 Annual Champion Picture' })).toBeInTheDocument();

    const fileInput = screen.getByLabelText('Choose 2026 champion picture');
    const file = new File(['png-content'], '2026-champ.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(screen.getByAltText('2026 champion preview')).toHaveAttribute(
      'src',
      'blob:mock-preview-url',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save Picture' }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/champion-images/2026',
        expect.objectContaining({
          method: 'PUT',
          body: expect.any(FormData),
        }),
      );
    });

    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: '2026 Annual Champion Picture' }),
      ).not.toBeInTheDocument();
    });
  });

  it('shows inline validation errors for unsupported type and oversized files without fetching', () => {
    mockIsAdmin = true;
    renderAnnualChampions();

    fireEvent.click(screen.getByRole('button', { name: 'Edit 2026 champion picture' }));
    const fileInput = screen.getByLabelText('Choose 2026 champion picture');

    const badFile = new File(['svg'], 'bad.svg', { type: 'image/svg+xml' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/Unsupported image format/i);

    const largeFile = new File([new Uint8Array(MAX_CHAMPION_IMAGE_BYTES + 1)], 'huge.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [largeFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/4 MB or smaller/i);

    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('allows admin to remove an uploaded picture via DELETE /api/champion-images/2026', async () => {
    mockIsAdmin = true;
    mockChampionImages = {
      '2026': {
        url: '/api/champion-images/2026?v=1700000000000',
        updatedAt: '2027-01-01T00:00:00.000Z',
      },
    };
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ deleted: true, year: '2026' }),
    });

    renderAnnualChampions();

    fireEvent.click(screen.getByRole('button', { name: 'Edit 2026 champion picture' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Uploaded Picture' }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/champion-images/2026', {
        method: 'DELETE',
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: '2026 Annual Champion Picture' }),
      ).not.toBeInTheDocument();
    });
  });
});
