import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from './client'
import { postKeys, type Post, type PostHost } from './post'
import type { Paged } from './stadium'
import { useSessionUserId } from './useSession'

export type RequestStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELED'

/** 신청 한 건. 신청 팀의 평판과 대상 글이 함께 온다. 전화번호와 초대 코드는 오지 않는다. */
export type MatchRequest = {
  id: number
  status: RequestStatus
  message: string | null
  /** UTC ISO 시각. */
  createdAt: string
  applicant: PostHost
  post: Post
  /** 수락돼 경기가 생긴 신청이면 그 경기 id. 목록 응답에서만 채워진다. */
  gameId: number | null
}

/** 보낸 신청 목록에서 한 번에 받는 건수. 서버 상한이다. */
export const REQUEST_PAGE_SIZE = 50

/**
 * 신청 조회 키는 모두 'requests'로 시작해, 신청이 바뀌면 all 하나로 다시 불러온다.
 * 신청은 누가 보느냐에 따라 달라서 회원 id를 키에 둔다.
 */
export const requestKeys = {
  all: ['requests'],
  /** 주최 팀이 보는 글의 신청 목록. */
  forPost: (postId: number, userId: string | null) => ['requests', 'post', postId, userId],
  /** 글에 내 팀들이 낸 신청. */
  mineForPost: (postId: number, userId: string | null) => ['requests', 'mine', postId, userId],
  /** 한 팀이 보낸 신청. */
  forTeam: (teamId: number, userId: string | null) => ['requests', 'team', teamId, userId],
  /** 한 팀(주최)의 글들에 온 신청. */
  receivedByTeam: (teamId: number, userId: string | null) => ['requests', 'received', teamId, userId],
}

/** 주최 팀의 팀장·운영진이 보는 글의 신청 목록(최신순). */
export function usePostRequests(postId: number, enabled: boolean) {
  const userId = useSessionUserId()
  return useQuery({
    queryKey: requestKeys.forPost(postId, userId),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<MatchRequest[]>(`/posts/${postId}/requests`, { signal })
      return response.data
    },
    enabled,
  })
}

/** 내가 팀장·운영진인 팀들이 이 글에 낸 신청. 신청한 적 없으면 빈 목록이다. */
export function useMyPostRequests(postId: number, enabled: boolean) {
  const userId = useSessionUserId()
  return useQuery({
    queryKey: requestKeys.mineForPost(postId, userId),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<MatchRequest[]>(`/posts/${postId}/requests/mine`, { signal })
      return response.data
    },
    enabled,
  })
}

async function fetchTeamRequests(path: 'requests' | 'requests/received', teamId: number, signal?: AbortSignal) {
  const response = await apiClient.get<Paged<MatchRequest>>(`/teams/${teamId}/${path}`, {
    params: { size: REQUEST_PAGE_SIZE },
    signal,
  })
  return response.data
}

/**
 * 내가 팀장·운영진인 팀들의 받은 신청과 보낸 신청(시작 전 경기만). 팀마다 요청 하나씩이라 한 팀이 실패해도
 * 나머지는 그대로 보인다. 결과는 teamIds와 같은 순서다.
 */
export function useTeamsRequests(teamIds: number[]) {
  const userId = useSessionUserId()
  const received = useQueries({
    queries: teamIds.map((teamId) => ({
      queryKey: requestKeys.receivedByTeam(teamId, userId),
      queryFn: ({ signal }: { signal?: AbortSignal }) => fetchTeamRequests('requests/received', teamId, signal),
    })),
  })
  const sent = useQueries({
    queries: teamIds.map((teamId) => ({
      queryKey: requestKeys.forTeam(teamId, userId),
      queryFn: ({ signal }: { signal?: AbortSignal }) => fetchTeamRequests('requests', teamId, signal),
    })),
  })
  return { received, sent }
}

/**
 * 신청이 바뀌면 신청 목록과 모집글을 다시 불러온다. 수락은 글을 마감하고 거절·취소는 신청 상태를 바꾸므로,
 * 실패했을 때도(다른 사람이 먼저 바꿨을 수 있다) 같이 다시 불러와 화면이 서버와 어긋나지 않게 한다.
 */
function useRefreshRequests() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: requestKeys.all }),
      queryClient.invalidateQueries({ queryKey: postKeys.all }),
    ])
}

/** 신청하거나, 취소한 신청을 다시 낸다. 메시지는 선택이다. */
export function useApply(postId: number) {
  const refresh = useRefreshRequests()
  return useMutation({
    mutationFn: async (input: { applicantTeamId: number; message: string | null }) => {
      const response = await apiClient.post<MatchRequest>(`/posts/${postId}/requests`, input)
      return response.data
    },
    onSettled: refresh,
  })
}

/** 대기 중인 신청을 취소한다. 행은 남고 상태만 바뀐다. */
export function useCancelRequest() {
  const refresh = useRefreshRequests()
  return useMutation({
    mutationFn: async (requestId: number) => {
      await apiClient.delete(`/requests/${requestId}`)
    },
    onSettled: refresh,
  })
}

/** 주최 팀장이 대기 중인 신청을 거절한다. */
export function useRejectRequest() {
  const refresh = useRefreshRequests()
  return useMutation({
    mutationFn: async (requestId: number) => {
      const response = await apiClient.post<MatchRequest>(`/requests/${requestId}/reject`)
      return response.data
    },
    onSettled: refresh,
  })
}

/** 주최 팀장이 신청을 수락한다. 글이 마감되고 경기가 만들어진다. */
export function useAcceptRequest() {
  const refresh = useRefreshRequests()
  return useMutation({
    mutationFn: async (requestId: number) => {
      const response = await apiClient.post<{ gameId: number; matchAt: string; endAt: string }>(
        `/requests/${requestId}/accept`,
      )
      return response.data
    },
    onSettled: refresh,
  })
}
