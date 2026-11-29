import { useQuery } from '@tanstack/react-query'
import { apiClient } from './client'

/** 서버 연결 확인. */
export function useHello() {
  return useQuery({
    queryKey: ['hello'],
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<{ message: string }>('/hello', { signal })
      return response.data
    },
  })
}
