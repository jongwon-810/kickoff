import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
