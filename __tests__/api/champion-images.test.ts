/** @jest-environment node */

import sharp from 'sharp';
import { MAX_CHAMPION_IMAGE_BYTES } from '@/app/lib/championImages';

const mockSql = jest.fn();
const mockCookieStore = {
  get: jest.fn(),
};
let recordedQueries: Array<{ type: string; query: string; values: unknown[] }> = [];

const createMockSql = () =>
  jest.fn().mockImplementation((strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim().toLowerCase();

    if (query.includes('select season_year, updated_at')) {
      recordedQueries.push({ type: 'list', query, values });
      return mockSql('list', values);
    }

    if (query.includes('select mime_type, image_data')) {
      recordedQueries.push({ type: 'get', query, values });
      return mockSql('get', values);
    }

    if (query.includes('insert into champion_images')) {
      recordedQueries.push({ type: 'upsert', query, values });
      return mockSql('upsert', values);
    }

    if (query.includes('delete from champion_images')) {
      recordedQueries.push({ type: 'delete', query, values });
      return mockSql('delete', values);
    }

    recordedQueries.push({ type: 'unknown', query, values });
    return mockSql('unknown', values);
  });

jest.mock('@neondatabase/serverless', () => ({
  neon: jest.fn(() => createMockSql()),
}));

jest.mock('next/headers', () => ({
  cookies: jest.fn(() => mockCookieStore),
}));

import { GET as listGET } from '@/app/api/champion-images/route';
import { GET, PUT, DELETE } from '@/app/api/champion-images/[year]/route';

let consoleSpy: jest.SpyInstance;

async function createSamplePngBuffer(width = 40, height = 60): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 29, g: 78, b: 216, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

function makeUploadRequest(year: string, file?: File): Request {
  const formData = new FormData();
  if (file) {
    formData.append('image', file);
  }
  return new Request(`http://localhost/api/champion-images/${year}`, {
    method: 'PUT',
    body: formData,
  });
}

describe('/api/champion-images', () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    recordedQueries = [];
    consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    process.env.DATABASE_URL = 'mock-database-url';
    mockCookieStore.get.mockReturnValue(undefined);
    mockSql.mockImplementation(() => Promise.resolve([]));
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  afterAll(() => {
    process.env.DATABASE_URL = originalDatabaseUrl;
  });

  describe('GET /api/champion-images', () => {
    it('returns a map of uploaded champion images with cache-busting URLs', async () => {
      const updatedAt = new Date('2027-01-01T12:00:00.000Z');
      mockSql.mockResolvedValueOnce([
        { season_year: '2026', updated_at: updatedAt },
        { season_year: '2025', updated_at: '2026-06-01T00:00:00.000Z' },
      ]);

      const response = await listGET();
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.images['2026']).toEqual({
        url: `/api/champion-images/2026?v=${updatedAt.getTime()}`,
        updatedAt: '2027-01-01T12:00:00.000Z',
      });
      expect(data.images['2025']).toEqual({
        url: `/api/champion-images/2025?v=${new Date('2026-06-01T00:00:00.000Z').getTime()}`,
        updatedAt: '2026-06-01T00:00:00.000Z',
      });
    });

    it('returns an empty map when no champion images exist', async () => {
      mockSql.mockResolvedValueOnce([]);

      const response = await listGET();
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ images: {} });
    });

    it('returns an empty map gracefully when table is missing (42P01)', async () => {
      mockSql.mockRejectedValueOnce(Object.assign(new Error('relation does not exist'), { code: '42P01' }));

      const response = await listGET();
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ images: {} });
    });
  });

  describe('GET /api/champion-images/[year]', () => {
    it('returns 400 for an invalid season year', async () => {
      const response = await GET(new Request('http://localhost/api/champion-images/abc'), {
        params: Promise.resolve({ year: 'abc' }),
      });

      expect(response.status).toBe(400);
    });

    it('returns 404 when image is not found', async () => {
      mockSql.mockResolvedValueOnce([]);

      const response = await GET(new Request('http://localhost/api/champion-images/2026'), {
        params: Promise.resolve({ year: '2026' }),
      });

      expect(response.status).toBe(404);
    });

    it('returns image bytes with immutable cache header when ?v= is present', async () => {
      const rawBytes = Buffer.from('fake-webp-bytes');
      mockSql.mockResolvedValueOnce([
        {
          mime_type: 'image/webp',
          image_data: rawBytes.toString('base64'),
          updated_at: '2027-01-01T00:00:00.000Z',
        },
      ]);

      const response = await GET(new Request('http://localhost/api/champion-images/2026?v=12345'), {
        params: Promise.resolve({ year: '2026' }),
      });

      expect(response.status).toBe(200);
      expect(response.headers.get('Content-Type')).toBe('image/webp');
      expect(response.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
      const returnedBytes = Buffer.from(await response.arrayBuffer());
      expect(returnedBytes.equals(rawBytes)).toBe(true);
    });

    it('uses revalidating cache header when ?v= is absent', async () => {
      mockSql.mockResolvedValueOnce([
        {
          mime_type: 'image/webp',
          image_data: Buffer.from('bytes').toString('base64'),
          updated_at: '2027-01-01T00:00:00.000Z',
        },
      ]);

      const response = await GET(new Request('http://localhost/api/champion-images/2026'), {
        params: Promise.resolve({ year: '2026' }),
      });

      expect(response.status).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('public, max-age=60, must-revalidate');
    });
  });

  describe('PUT /api/champion-images/[year]', () => {
    it('returns 401 when caller is not an admin', async () => {
      const pngBuffer = await createSamplePngBuffer();
      const file = new File([new Uint8Array(pngBuffer)], '2026.png', { type: 'image/png' });

      const response = await PUT(makeUploadRequest('2026', file), {
        params: Promise.resolve({ year: '2026' }),
      });

      expect(response.status).toBe(401);
      expect(recordedQueries).toHaveLength(0);
    });

    it('returns 400 for an invalid season year', async () => {
      mockCookieStore.get.mockReturnValue({ value: 'true' });
      const pngBuffer = await createSamplePngBuffer();
      const file = new File([new Uint8Array(pngBuffer)], 'bad.png', { type: 'image/png' });

      const response = await PUT(makeUploadRequest('1999', file), {
        params: Promise.resolve({ year: '1999' }),
      });

      expect(response.status).toBe(400);
    });

    it('returns 400 when image file is missing', async () => {
      mockCookieStore.get.mockReturnValue({ value: 'true' });

      const response = await PUT(makeUploadRequest('2026'), {
        params: Promise.resolve({ year: '2026' }),
      });
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toMatch(/required/i);
    });

    it('returns 400 when image exceeds 4 MB', async () => {
      mockCookieStore.get.mockReturnValue({ value: 'true' });
      const oversized = new Uint8Array(MAX_CHAMPION_IMAGE_BYTES + 1);
      const file = new File([oversized], 'huge.png', { type: 'image/png' });

      const response = await PUT(makeUploadRequest('2026', file), {
        params: Promise.resolve({ year: '2026' }),
      });
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toMatch(/4 MB/i);
    });

    it('returns 400 for unsupported MIME type', async () => {
      mockCookieStore.get.mockReturnValue({ value: 'true' });
      const file = new File([new TextEncoder().encode('<svg></svg>')], 'champ.svg', {
        type: 'image/svg+xml',
      });

      const response = await PUT(makeUploadRequest('2026', file), {
        params: Promise.resolve({ year: '2026' }),
      });

      expect(response.status).toBe(400);
    });

    it('returns 400 for corrupt image bytes claiming to be PNG', async () => {
      mockCookieStore.get.mockReturnValue({ value: 'true' });
      const file = new File([new TextEncoder().encode('not-actually-a-png')], 'fake.png', {
        type: 'image/png',
      });

      const response = await PUT(makeUploadRequest('2026', file), {
        params: Promise.resolve({ year: '2026' }),
      });
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toMatch(/Invalid image file/i);
    });

    it('converts a valid PNG to WebP and upserts it into champion_images', async () => {
      mockCookieStore.get.mockReturnValue({ value: 'true' });
      const updatedAt = new Date('2027-01-01T15:00:00.000Z');
      mockSql.mockResolvedValueOnce([{ updated_at: updatedAt }]);

      const pngBuffer = await createSamplePngBuffer();
      const file = new File([new Uint8Array(pngBuffer)], '2026.png', { type: 'image/png' });

      const response = await PUT(makeUploadRequest('2026', file), {
        params: Promise.resolve({ year: '2026' }),
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({
        year: '2026',
        url: `/api/champion-images/2026?v=${updatedAt.getTime()}`,
        updatedAt: '2027-01-01T15:00:00.000Z',
      });

      expect(recordedQueries).toHaveLength(1);
      expect(recordedQueries[0].type).toBe('upsert');
      expect(recordedQueries[0].values[0]).toBe('2026');
      expect(recordedQueries[0].values[1]).toBe('image/webp');
      const storedBuffer = Buffer.from(String(recordedQueries[0].values[2]), 'base64');
      const storedMeta = await sharp(storedBuffer).metadata();
      expect(storedMeta.format).toBe('webp');
    });

    it('returns 503 when champion_images table is missing', async () => {
      mockCookieStore.get.mockReturnValue({ value: 'true' });
      mockSql.mockRejectedValueOnce(Object.assign(new Error('relation does not exist'), { code: '42P01' }));

      const pngBuffer = await createSamplePngBuffer();
      const file = new File([new Uint8Array(pngBuffer)], '2026.png', { type: 'image/png' });

      const response = await PUT(makeUploadRequest('2026', file), {
        params: Promise.resolve({ year: '2026' }),
      });

      expect(response.status).toBe(503);
    });
  });

  describe('DELETE /api/champion-images/[year]', () => {
    it('returns 401 when caller is not an admin', async () => {
      const response = await DELETE(new Request('http://localhost/api/champion-images/2026', { method: 'DELETE' }), {
        params: Promise.resolve({ year: '2026' }),
      });

      expect(response.status).toBe(401);
      expect(recordedQueries).toHaveLength(0);
    });

    it('returns 400 for an invalid season year', async () => {
      mockCookieStore.get.mockReturnValue({ value: 'true' });

      const response = await DELETE(new Request('http://localhost/api/champion-images/bad', { method: 'DELETE' }), {
        params: Promise.resolve({ year: 'bad' }),
      });

      expect(response.status).toBe(400);
    });

    it('deletes the champion image record for an authenticated admin', async () => {
      mockCookieStore.get.mockReturnValue({ value: 'true' });
      mockSql.mockResolvedValueOnce([]);

      const response = await DELETE(new Request('http://localhost/api/champion-images/2026', { method: 'DELETE' }), {
        params: Promise.resolve({ year: '2026' }),
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ deleted: true, year: '2026' });
      expect(recordedQueries[0].type).toBe('delete');
      expect(recordedQueries[0].values[0]).toBe('2026');
    });
  });
});
