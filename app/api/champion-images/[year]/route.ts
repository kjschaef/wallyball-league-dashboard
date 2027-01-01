import { NextResponse } from 'next/server';
import { neon } from '@neondatabase/serverless';
import { cookies } from 'next/headers';
import sharp, { type Metadata } from 'sharp';
import {
  ALLOWED_CHAMPION_IMAGE_FORMATS,
  MAX_CHAMPION_IMAGE_BYTES,
  isAllowedChampionImageMimeType,
  isMissingChampionImagesTable,
  isValidSeasonYear,
} from '../../../lib/championImages';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface RouteContext {
  params: Promise<{ year: string }> | { year: string };
}

type UploadableFile = {
  size: number;
  type?: string;
  arrayBuffer: () => Promise<ArrayBuffer>;
};

function isUploadableFile(value: unknown): value is UploadableFile {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as UploadableFile).arrayBuffer === 'function' &&
    typeof (value as UploadableFile).size === 'number'
  );
}

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const { year } = await params;
    if (!isValidSeasonYear(year)) {
      return NextResponse.json({ error: 'Invalid season year' }, { status: 400 });
    }

    if (!process.env.DATABASE_URL) {
      return NextResponse.json({ error: 'Champion image not found' }, { status: 404 });
    }

    const sql = neon(process.env.DATABASE_URL);
    const rows = await sql`
      SELECT mime_type, image_data, updated_at
      FROM champion_images
      WHERE season_year = ${year}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Champion image not found' }, { status: 404 });
    }

    const row = rows[0];
    const buffer = Buffer.from(String(row.image_data), 'base64');
    const url = new URL(request.url);
    const cacheControl = url.searchParams.has('v')
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=60, must-revalidate';

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': String(row.mime_type || 'image/webp'),
        'Cache-Control': cacheControl,
      },
    });
  } catch (error) {
    if (isMissingChampionImagesTable(error)) {
      return NextResponse.json({ error: 'Champion image not found' }, { status: 404 });
    }
    console.error('Error serving champion image:', error);
    return NextResponse.json(
      { error: 'Failed to load champion image' },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request, { params }: RouteContext) {
  try {
    const cookieStore = await cookies();
    const isAdmin = cookieStore.get('admin_token')?.value === 'true';
    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { year } = await params;
    if (!isValidSeasonYear(year)) {
      return NextResponse.json({ error: 'Invalid season year' }, { status: 400 });
    }

    const formData = await request.formData();
    const file = formData.get('image');

    if (!isUploadableFile(file) || file.size <= 0) {
      return NextResponse.json({ error: 'Image file is required' }, { status: 400 });
    }

    if (file.size > MAX_CHAMPION_IMAGE_BYTES) {
      return NextResponse.json(
        { error: 'Image must be 4 MB or smaller' },
        { status: 400 },
      );
    }

    if (file.type && !isAllowedChampionImageMimeType(file.type)) {
      return NextResponse.json(
        { error: 'Unsupported image format. Please upload a JPG, PNG, WebP, or GIF.' },
        { status: 400 },
      );
    }

    const inputBuffer = Buffer.from(await file.arrayBuffer());

    let metadata: Metadata;
    try {
      metadata = await sharp(inputBuffer).metadata();
    } catch {
      return NextResponse.json({ error: 'Invalid image file' }, { status: 400 });
    }

    if (
      !metadata.format ||
      !(ALLOWED_CHAMPION_IMAGE_FORMATS as readonly string[]).includes(metadata.format)
    ) {
      return NextResponse.json(
        { error: 'Unsupported image format. Please upload a JPG, PNG, WebP, or GIF.' },
        { status: 400 },
      );
    }

    const optimizedBuffer = await sharp(inputBuffer)
      .rotate()
      .resize(900, 1350, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();

    const imageData = optimizedBuffer.toString('base64');
    const mimeType = 'image/webp';

    if (!process.env.DATABASE_URL) {
      throw new Error('Database URL not configured');
    }

    const sql = neon(process.env.DATABASE_URL);
    const result = await sql`
      INSERT INTO champion_images (season_year, mime_type, image_data, updated_at)
      VALUES (${year}, ${mimeType}, ${imageData}, NOW())
      ON CONFLICT (season_year)
      DO UPDATE SET
        mime_type = EXCLUDED.mime_type,
        image_data = EXCLUDED.image_data,
        updated_at = NOW()
      RETURNING updated_at
    `;

    const updatedAtRaw = result[0]?.updated_at;
    const updatedAtDate = updatedAtRaw ? new Date(updatedAtRaw) : new Date();
    const updatedAtMs = Number.isNaN(updatedAtDate.getTime())
      ? Date.now()
      : updatedAtDate.getTime();
    const updatedAtIso = Number.isNaN(updatedAtDate.getTime())
      ? new Date().toISOString()
      : updatedAtDate.toISOString();

    return NextResponse.json({
      year,
      url: `/api/champion-images/${year}?v=${updatedAtMs}`,
      updatedAt: updatedAtIso,
    });
  } catch (error) {
    if (isMissingChampionImagesTable(error)) {
      return NextResponse.json(
        { error: 'Champion images require the latest database migration to be applied' },
        { status: 503 },
      );
    }
    console.error('Error uploading champion image:', error);
    return NextResponse.json(
      { error: 'Failed to save champion image' },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const cookieStore = await cookies();
    const isAdmin = cookieStore.get('admin_token')?.value === 'true';
    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { year } = await params;
    if (!isValidSeasonYear(year)) {
      return NextResponse.json({ error: 'Invalid season year' }, { status: 400 });
    }

    if (!process.env.DATABASE_URL) {
      throw new Error('Database URL not configured');
    }

    const sql = neon(process.env.DATABASE_URL);
    await sql`DELETE FROM champion_images WHERE season_year = ${year}`;

    return NextResponse.json({ deleted: true, year });
  } catch (error) {
    if (isMissingChampionImagesTable(error)) {
      return NextResponse.json(
        { error: 'Champion images require the latest database migration to be applied' },
        { status: 503 },
      );
    }
    console.error('Error deleting champion image:', error);
    return NextResponse.json(
      { error: 'Failed to remove champion image' },
      { status: 500 },
    );
  }
}
