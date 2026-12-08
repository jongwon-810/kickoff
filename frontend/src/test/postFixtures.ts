import type { Post, TeamPost } from '../api/post'

/** 2026-12-06 일요일 06:00 KST 시작, 두 시간 경기. 화면에는 "12/6 일 06:00"으로 나온다. */
export const MATCH_AT = '2026-12-05T21:00:00Z'

export function makePost(overrides: Partial<Post> = {}): Post {
  return {
    id: 1,
    status: 'OPEN',
    matchAt: MATCH_AT,
    durationMin: 120,
    format: 'ELEVEN',
    feePolicy: 'SPLIT',
    note: null,
    host: {
      id: 10,
      name: '번개FC',
      region: '서울 마포구',
      skillLevel: 'INTERMEDIATE',
      mannerScore: 4.6,
      reviewCount: 5,
      noShowCount: 1,
      lateCancelCount: 2,
    },
    stadium: {
      id: 100,
      name: '손기정체육공원',
      address: '서울특별시 중구 청파로 456',
      region: '서울 중구',
      latitude: 37.5555,
      longitude: 126.9666,
    },
    ...overrides,
  }
}

export const pagedPosts = (items: Post[], totalElements = items.length) => ({
  items,
  page: 0,
  size: 20,
  totalElements,
})

/** 우리 팀 글 목록의 한 건. 받은 신청 수는 기본으로 없다. */
export function makeTeamPost(overrides: Partial<TeamPost> = {}): TeamPost {
  return { ...makePost(), requestCount: 0, pendingCount: 0, ...overrides }
}
