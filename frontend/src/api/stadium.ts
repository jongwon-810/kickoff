import { useQuery } from '@tanstack/react-query'
import { apiClient } from './client'

export type Stadium = {
  id: number
  name: string
  address: string
  /** "서울 송파구" 형식. */
  region: string
  latitude: number
  longitude: number
  surface: 'UNKNOWN' | string
  source: 'PUBLIC' | 'USER'
}
/** 반경 검색 결과. 중심에서 구장까지의 거리가 붙는다. */
export type NearbyStadium = Stadium & { distanceMeters: number }

export type Paged<T> = { items: T[]; page: number; size: number; totalElements: number }

/** 한 번에 받는 최대 개수(서버 상한). 구장은 수십 곳이라 한 페이지로 충분하다. */
export const PAGE_SIZE = 50

export const stadiumKeys = {
  all: ['stadiums'],
  nearby: (lat: number, lng: number, radius: number) => ['stadiums', 'nearby', lat, lng, radius],
  search: (keyword: string | null) => ['stadiums', 'search', keyword],
}

/** 중심 좌표에서 반경(미터) 안의 구장을 가까운 순으로. */
export function useNearbyStadiums(input: { lat: number; lng: number; radius: number }) {
  return useQuery({
    queryKey: stadiumKeys.nearby(input.lat, input.lng, input.radius),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<Paged<NearbyStadium>>('/stadiums', {
        params: { ...input, size: PAGE_SIZE },
        signal,
      })
      return response.data
    },
  })
}

/** 이름이나 주소로 찾은 구장(이름 순). keyword가 null이면 요청하지 않는다. */
export function useStadiumSearch(keyword: string | null) {
  return useQuery({
    queryKey: stadiumKeys.search(keyword),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<Paged<Stadium>>('/stadiums', {
        params: { keyword, size: PAGE_SIZE },
        signal,
      })
      return response.data
    },
    enabled: keyword !== null,
  })
}
