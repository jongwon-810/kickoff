/** 위치를 모를 때의 기준점: 서울시청. */
export const SEOUL_CITY_HALL = { lat: 37.5663, lng: 126.9779 }

export const RADIUS_OPTIONS_KM = [1, 3, 5, 10, 20]
export const DEFAULT_RADIUS_KM = 10

/** 서버가 받는 검색어 길이(코드포인트 기준)와 같다. */
const MAX_KEYWORD_LENGTH = 30

/** 검색어를 다듬는다. 비었거나 너무 길어 서버가 거절할 값이면 null. */
export function parseKeyword(input: string): string | null {
  const keyword = input.trim()
  // 이모지 같은 글자는 UTF-16으로 두 칸이라, 서버처럼 글자 단위로 센다.
  const length = [...keyword].length
  return length > 0 && length <= MAX_KEYWORD_LENGTH ? keyword : null
}

/** 1km 미만은 미터, 이상은 소수 첫째 자리까지의 킬로미터. */
export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${meters}m`
  }
  return `${Math.round(meters / 100) / 10}km`
}
