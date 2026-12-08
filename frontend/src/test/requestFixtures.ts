import type { MatchRequest } from '../api/request'
import type { MyTeam } from '../api/team'
import { makePost } from './postFixtures'

/** 번개FC(10)의 글에 낸 신청. 신청 팀은 새벽FC(20). */
export function makeRequest(overrides: Partial<MatchRequest> = {}): MatchRequest {
  return {
    id: 500,
    status: 'PENDING',
    message: null,
    createdAt: '2026-12-05T10:00:00Z',
    applicant: {
      id: 20,
      name: '새벽FC',
      region: '서울 강남구',
      skillLevel: 'ADVANCED',
      mannerScore: 4.2,
      reviewCount: 8,
      noShowCount: 0,
      lateCancelCount: 1,
    },
    post: makePost(),
    gameId: null,
    ...overrides,
  }
}

/** 내가 속한 팀. 기본은 새벽FC(20)의 팀장이다. */
export function makeMyTeam(overrides: Partial<MyTeam> = {}): MyTeam {
  return {
    id: 20,
    name: '새벽FC',
    region: '서울 강남구',
    skillLevel: 'ADVANCED',
    role: 'LEADER',
    ...overrides,
  }
}
