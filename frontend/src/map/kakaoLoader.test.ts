import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { KakaoMaps } from './kakao'

const SDK = 'script[src*="dapi.kakao.com"]'

/** 로더는 불러온 결과를 모듈 안에 기억하므로, 테스트마다 새로 불러온다. */
async function freshLoader() {
  vi.resetModules()
  return import('./kakaoLoader')
}

function scripts() {
  return document.querySelectorAll<HTMLScriptElement>(SDK)
}

/** SDK 스크립트가 도착한 것처럼 꾸민다. maps.load는 콜백을 바로 부른다. */
function arrive(fakeMaps: Partial<KakaoMaps> = {}) {
  const maps = { load: (callback: () => void) => callback(), ...fakeMaps } as KakaoMaps
  window.kakao = { maps }
  scripts()[0].dispatchEvent(new Event('load'))
  return maps
}

beforeEach(() => {
  vi.stubEnv('VITE_KAKAO_MAP_KEY', 'test-key')
})

afterEach(() => {
  scripts().forEach((script) => script.remove())
  delete window.kakao
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('카카오맵 로더', () => {
  it('키가 없으면 스크립트를 넣지 않고 거부한다', async () => {
    vi.stubEnv('VITE_KAKAO_MAP_KEY', '')
    const { loadKakaoMaps } = await freshLoader()

    await expect(loadKakaoMaps()).rejects.toMatchObject({ name: 'MapUnavailableError', reason: 'no-key' })
    expect(scripts()).toHaveLength(0)
  })

  it('키로 스크립트를 한 번 넣고, maps.load가 끝나면 maps를 돌려준다', async () => {
    const { loadKakaoMaps } = await freshLoader()

    const loading = loadKakaoMaps()
    expect(scripts()).toHaveLength(1)
    const url = new URL(scripts()[0].src)
    expect(url.origin + url.pathname).toBe('https://dapi.kakao.com/v2/maps/sdk.js')
    expect(Object.fromEntries(url.searchParams)).toEqual({ appkey: 'test-key', autoload: 'false' })

    const maps = arrive()

    await expect(loading).resolves.toBe(maps)
  })

  it('maps.load의 콜백이 올 때까지 기다린다', async () => {
    const { loadKakaoMaps } = await freshLoader()
    let finish: () => void = () => {}
    const loading = loadKakaoMaps()
    let settled = false
    void loading.then(() => (settled = true))

    arrive({ load: (callback) => (finish = callback) })
    await Promise.resolve()
    expect(settled).toBe(false)

    finish()
    await loading
    expect(settled).toBe(true)
  })

  it('동시에 여러 번 불러도 스크립트는 하나다', async () => {
    const { loadKakaoMaps } = await freshLoader()

    const first = loadKakaoMaps()
    const second = loadKakaoMaps()
    arrive()

    expect(await first).toBe(await second)
    expect(scripts()).toHaveLength(1)
  })

  it('이미 불러왔으면 스크립트를 다시 넣지 않는다', async () => {
    const { loadKakaoMaps } = await freshLoader()
    const first = loadKakaoMaps()
    arrive()
    await first

    await loadKakaoMaps()

    expect(scripts()).toHaveLength(1)
  })

  it('스크립트를 못 받으면 거부하고, 다음 호출에서 다시 시도한다', async () => {
    const { loadKakaoMaps } = await freshLoader()

    const failed = loadKakaoMaps()
    scripts()[0].dispatchEvent(new Event('error'))
    await expect(failed).rejects.toMatchObject({ reason: 'load-failed' })
    expect(scripts()).toHaveLength(0)

    const retry = loadKakaoMaps()
    expect(scripts()).toHaveLength(1)
    const maps = arrive()
    await expect(retry).resolves.toBe(maps)
  })

  it('maps.load가 끝나지 않으면 시간이 지나 거부한다', async () => {
    vi.useFakeTimers()
    const { loadKakaoMaps } = await freshLoader()

    const loading = loadKakaoMaps()
    const rejected = expect(loading).rejects.toMatchObject({ reason: 'load-failed' })
    arrive({ load: () => {} })
    await vi.advanceTimersByTimeAsync(10_000)

    await rejected
    expect(scripts()).toHaveLength(0)
  })
})
