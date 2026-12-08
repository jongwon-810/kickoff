import { http, HttpResponse } from 'msw'
import { server } from './server'

export const TEAM_PROFILE = '*/api/v1/teams/:teamId/profile'

/** 팀 상세(profile) 응답. 소개·포메이션·활동·최근 경기는 비어 있는 팀이 기본이다. */
export function teamProfile(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    name: 'FC 번개',
    region: '서울 마포구',
    skillLevel: 'INTERMEDIATE',
    intro: null,
    formationsEleven: [],
    formationsSix: [],
    playDays: [],
    playTimes: [],
    playPlace: null,
    memberCount: 3,
    recruiting: false,
    recentGames: [],
    ...overrides,
  }
}

export const NO_REPUTATION = {
  mannerScore: null,
  reviewCount: 0,
  noShowCount: 0,
  lateCancelCount: 0,
  wins: 0,
  draws: 0,
  losses: 0,
}

/** 팀 상세와 평판 요청에 답한다. */
export function useTeamProfile(overrides: Record<string, unknown> = {}, reputation: object = NO_REPUTATION) {
  server.use(
    http.get(TEAM_PROFILE, () => HttpResponse.json(teamProfile(overrides))),
    http.get('*/api/v1/teams/:teamId/reputation', () => HttpResponse.json(reputation)),
  )
}
