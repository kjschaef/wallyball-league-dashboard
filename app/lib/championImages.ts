export const STATIC_CHAMPION_IMAGE_YEARS = ['2025'] as const;

export const MAX_CHAMPION_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export const ALLOWED_CHAMPION_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_CHAMPION_IMAGE_FORMATS = [
  'jpeg',
  'png',
  'webp',
  'gif',
] as const;

export interface ChampionImageRecord {
  url: string;
  updatedAt: string;
}

export type ChampionImageMap = Record<string, ChampionImageRecord>;

export interface ResolvedChampionImage {
  src: string;
  isUploaded: boolean;
}

export function isValidSeasonYear(year: string): boolean {
  if (!/^\d{4}$/.test(year)) {
    return false;
  }
  const numericYear = Number(year);
  return numericYear >= 2000 && numericYear <= 2100;
}

export function isAllowedChampionImageMimeType(mimeType: string): boolean {
  return (ALLOWED_CHAMPION_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function getChampionImageSource(
  seasonName: string,
  uploadedImages?: ChampionImageMap,
): ResolvedChampionImage | null {
  const uploaded = uploadedImages?.[seasonName];
  if (uploaded?.url) {
    return {
      src: uploaded.url,
      isUploaded: true,
    };
  }

  if ((STATIC_CHAMPION_IMAGE_YEARS as readonly string[]).includes(seasonName)) {
    return {
      src: `/images/champions/${seasonName}.jpg`,
      isUploaded: false,
    };
  }

  return null;
}

export function isMissingChampionImagesTable(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const pgError = error as { code?: string; message?: string };
  return pgError.code === '42P01';
}
