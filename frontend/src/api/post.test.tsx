import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { server } from '../test/server'
import { fakeToken } from '../test/token'
import { ApiError } from './error'
import { createQueryClient } from './queryClient'
import { session } from './session'
import { useCreatePost, useDeletePost, usePost, usePosts, useUpdatePost, type Post } from './post'

const POSTS = '*/api/v1/posts'
const ORIGIN = { lat: 37.5663, lng: 126.9779 }

const POST: Post = {
  id: 7,
  status: 'OPEN',
  matchAt: '2026-12-05T21:00:00Z',
  durationMin: 120,
  format: 'ELEVEN',
  feePolicy: 'NEGOTIABLE',
  note: null,
  host: {
    id: 1,
    name: '번개FC',
    region: '서울 마포구',
    skillLevel: 'INTERMEDIATE',
    mannerScore: null,
    reviewCount: 0,
    noShowCount: 0,
    lateCancelCount: 0,
  },
  stadium: { id: 3, name: '손기정체육공원', address: '중구 손기정로 101', region: '서울 중구', latitude: 37.55, longitude: 126.96 },
}

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createQueryClient({ retry: false })}>{children}</QueryClientProvider>
}

describe('모집글 조회', () => {
  it('목록은 정렬과 기준 좌표, 최대 개수로 요청하고 비어 있는 필터는 보내지 않는다', async () => {
    let url: URL | undefined
    server.use(
      http.get(POSTS, ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json({ items: [POST], page: 0, size: 20, totalElements: 1 })
      }),
    )

    const { result } = renderHook(
      () => usePosts({ date: null, region: null, skillLevel: null, sort: 'TIME', origin: ORIGIN, excludeTeamIds: [] }),
      { wrapper },
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(Object.fromEntries(url!.searchParams)).toEqual({
      sort: 'TIME',
      lat: '37.5663',
      lng: '126.9779',
      page: '0',
      size: '10',
    })
    expect(result.current.data?.pages[0].items[0].host.name).toBe('번개FC')
  })

  it('목록은 날짜, 지역, 실력 필터를 있을 때만 보낸다', async () => {
    let url: URL | undefined
    server.use(
      http.get(POSTS, ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json({ items: [], page: 0, size: 20, totalElements: 0 })
      }),
    )

    const { result } = renderHook(
      () =>
        usePosts({
          date: '2026-12-06',
          region: '서울 중구',
          skillLevel: 'ADVANCED',
          sort: 'DISTANCE',
          origin: ORIGIN,
          excludeTeamIds: [3, 8],
        }),
      { wrapper },
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(url!.searchParams.get('date')).toBe('2026-12-06')
    expect(url!.searchParams.get('region')).toBe('서울 중구')
    expect(url!.searchParams.get('skillLevel')).toBe('ADVANCED')
    expect(url!.searchParams.get('sort')).toBe('DISTANCE')
    expect(url!.searchParams.get('excludeTeamIds')).toBe('3,8')
  })

  it('상세는 글을 돌려주고, 없는 글은 404 에러가 된다', async () => {
    server.use(
      http.get(`${POSTS}/7`, () => HttpResponse.json({ ...POST, canManage: true })),
      http.get(`${POSTS}/9`, () => HttpResponse.json({ code: 'NOT_FOUND', message: '대상을 찾을 수 없습니다.' }, { status: 404 })),
    )

    session.end()
    const found = renderHook(() => usePost(7), { wrapper })
    const missing = renderHook(() => usePost(9), { wrapper })

    await waitFor(() => expect(found.result.current.isSuccess).toBe(true))
    expect(found.result.current.data?.canManage).toBe(true)
    await waitFor(() => expect(missing.result.current.isError).toBe(true))
    expect(missing.result.current.error).toBeInstanceOf(ApiError)
    expect((missing.result.current.error as ApiError).status).toBe(404)
  })

  it('상세는 로그인 상태를 확인하기 전에는 요청하지 않는다(새로고침 직후 관리 권한이 빠지지 않게)', async () => {
    const authorizations: (string | null)[] = []
    server.use(
      http.get(`${POSTS}/7`, ({ request }) => {
        authorizations.push(request.headers.get('Authorization'))
        return HttpResponse.json({ ...POST, canManage: request.headers.has('Authorization') })
      }),
    )

    const { result } = renderHook(() => usePost(7), { wrapper })
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(authorizations).toEqual([])

    act(() => session.start(fakeToken('1')))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(authorizations).toHaveLength(1)
    expect(authorizations[0]).toMatch(/^Bearer /)
    expect(result.current.data?.canManage).toBe(true)
  })

  it('상세는 로그인하거나 로그아웃하면 그 회원 기준으로 다시 받는다', async () => {
    server.use(
      http.get(`${POSTS}/7`, ({ request }) =>
        HttpResponse.json({ ...POST, canManage: request.headers.has('Authorization') }),
      ),
    )
    session.end()
    const { result } = renderHook(() => usePost(7), { wrapper })
    await waitFor(() => expect(result.current.data?.canManage).toBe(false))

    act(() => session.start(fakeToken('1')))

    await waitFor(() => expect(result.current.data?.canManage).toBe(true))
  })
})

describe('모집글 쓰기', () => {
  it('등록은 입력을 그대로 보내고 만든 글을 돌려준다', async () => {
    let body: unknown
    server.use(
      http.post(POSTS, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(POST, { status: 201 })
      }),
    )
    const { result } = renderHook(() => useCreatePost(), { wrapper })
    const input = {
      hostTeamId: 1,
      stadiumId: 3,
      matchAt: '2026-12-05T21:00:00.000Z',
      durationMin: 120,
      feePolicy: 'SPLIT' as const,
      note: '아침 같이 먹어요',
    }

    let created: Post | undefined
    await act(async () => {
      created = await result.current.mutateAsync(input)
    })

    expect(body).toEqual(input)
    expect(created?.id).toBe(7)
  })

  it('수정은 PATCH로, 삭제는 DELETE로 보낸다', async () => {
    const calls: string[] = []
    server.use(
      http.patch(`${POSTS}/7`, async ({ request }) => {
        calls.push(`PATCH ${JSON.stringify(await request.json())}`)
        return HttpResponse.json(POST)
      }),
      http.delete(`${POSTS}/7`, () => {
        calls.push('DELETE')
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const update = renderHook(() => useUpdatePost(7), { wrapper })
    const remove = renderHook(() => useDeletePost(7), { wrapper })

    await act(async () => {
      await update.result.current.mutateAsync({ durationMin: 90 })
      await remove.result.current.mutateAsync()
    })

    expect(calls).toEqual(['PATCH {"durationMin":90}', 'DELETE'])
  })
})
