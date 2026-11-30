import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Member } from './auth'
import { apiClient } from './client'
import { session } from './session'

const ME = ['me']

/** 로그인한 회원 본인의 정보. */
export function useMe() {
  return useQuery({
    queryKey: ME,
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<Member>('/members/me', { signal })
      return response.data
    },
  })
}

export function useUpdateMe() {
  const queryClient = useQueryClient()
  return useMutation({
    /** phone이 빈 문자열이면 지운다. */
    mutationFn: async (input: { nickname: string; phone: string }) => {
      const response = await apiClient.patch<Member>('/members/me', input)
      return response.data
    },
    onSuccess: (member) => {
      // 그사이 회원이 바뀌었으면, 늦게 온 응답을 저장하지 않는다.
      if (String(member.id) === session.getUserId()) {
        queryClient.setQueryData(ME, member)
      }
    },
  })
}
