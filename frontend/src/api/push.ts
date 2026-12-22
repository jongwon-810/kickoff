import { useQuery } from '@tanstack/react-query'
import { apiClient } from './client'

/** 서버의 VAPID 공개 키. 서버에서 푸시가 꺼져 있으면 null. 바뀌지 않으므로 한 번만 가져온다. */
export function usePushPublicKey() {
  return useQuery({
    queryKey: ['push', 'public-key'],
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<{ publicKey: string | null }>('/push/public-key', { signal })
      return response.data.publicKey
    },
    staleTime: Infinity,
  })
}
