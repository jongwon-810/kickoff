import type { KakaoMaps } from './kakao'

const LOAD_TIMEOUT_MS = 10_000

/** 지도를 쓸 수 없는 이유. no-key는 설정 문제, load-failed는 네트워크나 도메인 등록 문제다. */
export class MapUnavailableError extends Error {
  readonly reason: 'no-key' | 'load-failed'

  constructor(reason: 'no-key' | 'load-failed') {
    super(reason === 'no-key' ? '지도 키가 설정되지 않았어요.' : '지도를 불러오지 못했어요.')
    this.name = 'MapUnavailableError'
    this.reason = reason
  }
}

let loading: Promise<KakaoMaps> | null = null

/**
 * 카카오맵 SDK를 한 번만 불러온다. 동시에 여러 번 불러도 스크립트는 하나이고,
 * 실패한 결과는 기억하지 않아 다음 호출에서 다시 시도한다.
 */
export function loadKakaoMaps(): Promise<KakaoMaps> {
  loading ??= load().catch((error: unknown) => {
    loading = null
    throw error
  })
  return loading
}

function load(): Promise<KakaoMaps> {
  const key = import.meta.env.VITE_KAKAO_MAP_KEY
  if (!key) {
    return Promise.reject(new MapUnavailableError('no-key'))
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    // autoload=false: 스크립트가 도착한 뒤 maps.load로 준비가 끝나는 때를 알 수 있다.
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&autoload=false`
    script.async = true

    const fail = () => {
      clearTimeout(timer)
      script.remove()
      reject(new MapUnavailableError('load-failed'))
    }
    // maps.load의 콜백이 끝내 오지 않아도(도메인 미등록 등) 지도 자리가 빈 채로 남지 않게 한다.
    const timer = setTimeout(fail, LOAD_TIMEOUT_MS)

    script.onload = () => {
      const maps = window.kakao?.maps
      if (!maps) {
        fail()
        return
      }
      maps.load(() => {
        clearTimeout(timer)
        resolve(maps)
      })
    }
    script.onerror = fail
    document.head.append(script)
  })
}
