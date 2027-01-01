import { useQuery } from '@tanstack/react-query';
import type { ChampionImageMap } from '../lib/championImages';

export function useChampionImages() {
  return useQuery({
    queryKey: ['champion-images'],
    queryFn: async (): Promise<ChampionImageMap> => {
      const response = await fetch('/api/champion-images');
      if (!response.ok) {
        throw new Error('Failed to fetch champion images');
      }
      const data = await response.json();
      return (data?.images ?? {}) as ChampionImageMap;
    },
    staleTime: 1000 * 60 * 5,
  });
}
