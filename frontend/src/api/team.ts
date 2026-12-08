import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from './client'

export type SkillLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'
export type TeamRole = 'LEADER' | 'MANAGER' | 'MEMBER'

/** 누구에게나 보이는 팀 정보. */
export type Team = { id: number; name: string; region: string; skillLevel: SkillLevel }
/** 내가 속한 팀과 그 팀에서의 내 역할. */
export type MyTeam = Team & { role: TeamRole }
export type TeamMember = { memberId: number; nickname: string; role: TeamRole }

/** 팀 조회 키는 모두 'teams'로 시작해, 팀이 바뀌면 all 하나로 다시 불러온다. */
export const teamKeys = {
  all: ['teams'],
  mine: ['teams', 'mine'],
  detail: (id: number) => ['teams', id],
  members: (id: number) => ['teams', id, 'members'],
  inviteCode: (id: number) => ['teams', id, 'invite-code'],
  reputation: (id: number) => ['teams', id, 'reputation'],
  profile: (id: number) => ['teams', id, 'profile'],
  list: (filters: TeamFilters) => ['teams', 'list', filters],
}

export type DayName = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY'
export type PlayTime = 'DAWN' | 'MORNING' | 'DAY' | 'EVENING' | 'NIGHT'
export type GameResult = 'WIN' | 'DRAW' | 'LOSS'

/** 팀 탭의 팀 상세. 초대 코드와 명단은 없고 팀원 수만 있다. */
export type TeamProfile = Team & {
  intro: string | null
  /** 먼저 오는 것이 대표다. */
  formationsEleven: string[]
  formationsSix: string[]
  playDays: DayName[]
  playTimes: PlayTime[]
  /** 치른 경기에서 가장 많이 쓴 구장. 경기가 없으면 null. */
  playPlace: { stadiumName: string; region: string } | null
  memberCount: number
  recruiting: boolean
  recentGames: { gameId: number; matchAt: string; opponentName: string; result: GameResult }[]
}

/** 팀 탭 목록의 한 줄. 평가가 없으면 mannerScore는 null이다. */
export type TeamListItem = Team & {
  memberCount: number
  wins: number
  draws: number
  losses: number
  mannerScore: number | null
  recruiting: boolean
  mainFormation: string | null
}

export type TeamFilters = {
  q: string
  /** "서울 마포구"처럼 지역의 앞부분. */
  region: string
  skillLevel: SkillLevel | ''
  formation: string
}

const TEAM_PAGE_SIZE = 20

/** 팀 탭 목록. 누구나 본다. 매너 높은 순이고, 더 보기를 누르면 다음 쪽을 이어 붙인다. */
export function useTeams(filters: TeamFilters) {
  return useInfiniteQuery({
    queryKey: teamKeys.list(filters),
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const response = await apiClient.get<{
        items: TeamListItem[]
        page: number
        size: number
        totalElements: number
      }>('/teams', {
        params: {
          q: filters.q || undefined,
          region: filters.region || undefined,
          skillLevel: filters.skillLevel || undefined,
          formation: filters.formation || undefined,
          page: pageParam,
          size: TEAM_PAGE_SIZE,
        },
        signal,
      })
      return response.data
    },
    getNextPageParam: (last) => ((last.page + 1) * last.size < last.totalElements ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  })
}

/** 팀 상세(소개·포메이션·활동·최근 경기). 누구나 본다. */
export function useTeamProfile(id: number) {
  return useQuery({
    queryKey: teamKeys.profile(id),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<TeamProfile>(`/teams/${id}/profile`, { signal })
      return response.data
    },
  })
}

/** 누구나 볼 수 있는 팀 정보. */
export function useTeam(id: number, enabled = true) {
  return useQuery({
    queryKey: teamKeys.detail(id),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<Team>(`/teams/${id}`, { signal })
      return response.data
    },
    enabled,
  })
}

/** 팀의 평판과 전적. 누구나 볼 수 있다. */
export type TeamReputation = {
  /** 매너 평균(소수 둘째 자리). 평가가 없으면 null. */
  mannerScore: number | null
  reviewCount: number
  noShowCount: number
  lateCancelCount: number
  wins: number
  draws: number
  losses: number
}

export function useTeamReputation(id: number) {
  return useQuery({
    queryKey: teamKeys.reputation(id),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<TeamReputation>(`/teams/${id}/reputation`, { signal })
      return response.data
    },
  })
}

/** 팀원 명단(가입한 순서). 팀원만 볼 수 있어, 팀원일 때만 켠다. */
export function useTeamMembers(id: number, enabled: boolean) {
  return useQuery({
    queryKey: teamKeys.members(id),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<TeamMember[]>(`/teams/${id}/members`, { signal })
      return response.data
    },
    enabled,
  })
}

/** 초대 코드. 팀원만 볼 수 있어, 팀원일 때만 켠다. */
export function useInviteCode(id: number, enabled: boolean) {
  return useQuery({
    queryKey: teamKeys.inviteCode(id),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<{ inviteCode: string }>(`/teams/${id}/invite-code`, {
        signal,
      })
      return response.data.inviteCode
    },
    enabled,
  })
}

/** 팀을 만든다. 만든 사람이 팀장이다. 성공하면 내 팀과 팀 상세를 다시 불러온다. */
export function useCreateTeam() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { name: string; region: string; skillLevel: SkillLevel }) => {
      const response = await apiClient.post<Team>('/teams', input)
      return response.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.all }),
  })
}

/** 초대 코드로 가입한다. 성공하면 내 팀과 팀 상세를 다시 불러온다. */
export function useJoinTeam() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { inviteCode: string }) => {
      const response = await apiClient.post<Team>('/teams/join', input)
      return response.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.all }),
  })
}

/** 내가 속한 팀. 참여한 순서. */
export function useMyTeams(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: teamKeys.mine,
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<MyTeam[]>('/members/me/teams', { signal })
      return response.data
    },
    enabled: options.enabled,
  })
}

/** 팀 수정 요청. 보내지 않은 항목은 바뀌지 않고, 빈 목록이나 빈 소개는 비운다. */
export type UpdateTeamInput = {
  name?: string
  region?: string
  skillLevel?: SkillLevel
  intro?: string
  formationsEleven?: string[]
  formationsSix?: string[]
  playDays?: DayName[]
  playTimes?: PlayTime[]
}

/** 팀 이름, 지역, 실력, 소개, 포메이션, 활동을 수정한다. 성공하면 내 팀과 팀 상세를 다시 불러온다. */
export function useUpdateTeam(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: UpdateTeamInput) => {
      const response = await apiClient.patch<Team>(`/teams/${id}`, input)
      return response.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.all }),
  })
}

/** 초대 코드를 새로 만든다. 응답의 새 코드를 바로 보여 준다. */
export function useReissueInviteCode(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const response = await apiClient.post<{ inviteCode: string }>(`/teams/${id}/invite-code`)
      return response.data.inviteCode
    },
    onSuccess: (inviteCode) => queryClient.setQueryData(teamKeys.inviteCode(id), inviteCode),
  })
}

/** 다른 팀원을 운영진과 멤버 사이에서 바꾼다. 팀장은 위임으로만 바뀐다. */
export function useChangeRole(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { memberId: number; role: 'MANAGER' | 'MEMBER' }) => {
      await apiClient.patch(`/teams/${id}/members/${input.memberId}/role`, { role: input.role })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.all }),
  })
}

/** 팀장을 다른 팀원에게 넘긴다. 나는 운영진이 된다. */
export function useDelegateLeader(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { memberId: number }) => {
      await apiClient.post(`/teams/${id}/leader`, { memberId: input.memberId })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.all }),
  })
}

/** 팀장이 팀원을 내보낸다. 서버가 초대 코드도 바꾼다. */
export function useKickMember(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { memberId: number }) => {
      await apiClient.delete(`/teams/${id}/members/${input.memberId}`)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.all }),
  })
}

/**
 * 내가 팀에서 나간다. 호출한 화면이 곧 떠나므로, 다시 불러오지 않고 오래됐다고만 표시한다
 * (이미 나온 팀의 조회가 403·404로 깜빡이지 않게).
 */
export function useLeaveTeam(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { memberId: number }) => {
      await apiClient.delete(`/teams/${id}/members/${input.memberId}`)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.all, refetchType: 'none' }),
  })
}

/** 팀과 모든 팀원 행을 지운다. 되돌릴 수 없다. 표시만 해 두는 이유는 useLeaveTeam과 같다. */
export function useDeleteTeam(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await apiClient.delete(`/teams/${id}`)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.all, refetchType: 'none' }),
  })
}
