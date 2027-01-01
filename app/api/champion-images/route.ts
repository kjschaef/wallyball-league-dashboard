import { NextResponse } from 'next/server';
import { neon } from '@neondatabase/serverless';
import {
  ChampionImageMap,
  isMissingChampionImagesTable,
} from '../../lib/championImages';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    if (!process.env.DATABASE_URL) {
      return NextResponse.json({ images: {} as ChampionImageMap });
    }

    const sql = neon(process.env.DATABASE_URL);
    const rows = await sql`
      SELECT season_year, updated_at
      FROM champion_images
      ORDER BY season_year DESC
    `;

    const images: ChampionImageMap = {};
    for (const row of rows) {
      const year = String(row.season_year);
      const updatedAtDate = row.updated_at ? new Date(row.updated_at) : new Date();
      const updatedAtMs = Number.isNaN(updatedAtDate.getTime())
        ? Date.now()
        : updatedAtDate.getTime();
      const updatedAtIso = Number.isNaN(updatedAtDate.getTime())
        ? new Date().toISOString()
        : updatedAtDate.toISOString();

      images[year] = {
        url: `/api/champion-images/${year}?v=${updatedAtMs}`,
        updatedAt: updatedAtIso,
      };
    }

    return NextResponse.json({ images });
  } catch (error) {
    if (isMissingChampionImagesTable(error)) {
      return NextResponse.json({ images: {} as ChampionImageMap });
    }
    console.error('Error fetching champion images:', error);
    return NextResponse.json(
      { error: 'Failed to fetch champion images' },
      { status: 500 },
    );
  }
}
