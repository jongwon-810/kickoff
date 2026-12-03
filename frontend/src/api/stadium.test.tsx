import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { createQueryClient } from './queryClient'
import { ApiError } from './error'
import { useNearbyStadiums, useStadiumSearch } from './stadium'
import { server } from '../test/server'

const STADIUMS = '*/api/v1/stadiums'

const JAMSIL = {
  id: 3,
  name: '잠실어울림축구장',
  address: '서울특별시 송파구 탄천동로 211 (잠실동)',
  region: '서울 송파구',
  latitude: 37.5029,
  longitude: 127.0794,
  surface: 'UNKNOWN',
  source: 'PUBLIC',
}

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createQueryClient({ retry: false })}>{children}</QueryClientProvider>
}

describe('구장 조회', () => {
  it('반경 검색은 좌표와 미터 반경, 최대 개수로 요청한다', async () => {
    let url: URL | undefined
    server.use(
      http.get(STADIUMS, ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json({
          items: [{ ...JAMSIL, distanceMeters: 411 }],
          page: 0,
          size: 50,
          totalElements: 1,
        })
      }),
    )

    const { result } = renderHook(() => useNearbyStadiums({ lat: 37.5663, lng: 126.9779, radius: 3000 }), {
      wrapper,
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(Object.fromEntries(url!.searchParams)).toEqual({
      lat: '37.5663',
      lng: '126.9779',
      radius: '3000',
      size: '50',
    })
    expect(result.current.data?.items[0].distanceMeters).toBe(411)
  })

  it('검색어가 없으면 요청하지 않는다', async () => {
    let calls = 0
    server.use(
      http.get(STADIUMS, () => {
        calls += 1
        return HttpResponse.json({ items: [], page: 0, size: 50, totalElements: 0 })
      }),
    )

    const { result } = renderHook(() => useStadiumSearch(null), { wrapper })

    expect(result.current.fetchStatus).toBe('idle')
    expect(calls).toBe(0)
  })

  it('이름·주소 검색은 검색어와 최대 개수로 요청한다', async () => {
    let url: URL | undefined
    server.use(
      http.get(STADIUMS, ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json({ items: [JAMSIL], page: 0, size: 50, totalElements: 1 })
      }),
    )

    const { result } = renderHook(() => useStadiumSearch('잠실'), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(Object.fromEntries(url!.searchParams)).toEqual({ keyword: '잠실', size: '50' })
    expect(result.current.data?.items[0].name).toBe('잠실어울림축구장')
  })

  it('서버 오류는 ApiError로 나온다', async () => {
    server.use(
      http.get(STADIUMS, () => HttpResponse.json({ code: 'INVALID_INPUT', message: '잘못된 요청' }, { status: 400 })),
    )

    const { result } = renderHook(() => useStadiumSearch('잠실'), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toBeInstanceOf(ApiError)
    expect((result.current.error as ApiError).code).toBe('INVALID_INPUT')
  })
})
