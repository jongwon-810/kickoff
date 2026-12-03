import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { KakaoMaps } from '../map/kakao'
import { loadKakaoMaps, MapUnavailableError } from '../map/kakaoLoader'
import { StadiumMap } from './StadiumMap'

vi.mock('../map/kakaoLoader', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../map/kakaoLoader')>()),
  loadKakaoMaps: vi.fn(),
}))

const ORIGIN = { lat: 37.5663, lng: 126.9779, label: '서울시청' }
const A = { id: 1, name: '시청 앞 구장', latitude: 37.57, longitude: 126.9779 }
const B = { id: 2, name: '은평구립축구장', latitude: 37.6304, longitude: 126.9235 }

type FakeOverlay = {
  options: { position: { getLat(): number; getLng(): number }; content: HTMLElement }
  setMap: ReturnType<typeof vi.fn>
  setZIndex: ReturnType<typeof vi.fn>
}

/** 카카오맵을 흉내 낸다. 지도와 핀에 한 일을 기록해 확인한다. */
function fakeMaps() {
  const overlays: FakeOverlay[] = []
  const map = { setCenter: vi.fn(), setLevel: vi.fn(), setBounds: vi.fn(), panTo: vi.fn(), relayout: vi.fn() }
  const extended: unknown[] = []
  const maps = {
    load: vi.fn(),
    Map: vi.fn(function () {
      return map
    }),
    LatLng: vi.fn(function (lat: number, lng: number) {
      return { getLat: () => lat, getLng: () => lng }
    }),
    LatLngBounds: vi.fn(function () {
      return { extend: (point: unknown) => extended.push(point) }
    }),
    CustomOverlay: vi.fn(function (options: FakeOverlay['options']) {
      const overlay = { options, setMap: vi.fn(), setZIndex: vi.fn() }
      overlays.push(overlay)
      return overlay
    }),
  }
  vi.mocked(loadKakaoMaps).mockResolvedValue(maps as unknown as KakaoMaps)
  return { maps, map, overlays, extended }
}

const pinOf = (overlay: FakeOverlay) => overlay.options.content

function renderMap(props: Partial<React.ComponentProps<typeof StadiumMap>> = {}) {
  const onSelect = vi.fn()
  const all = { origin: ORIGIN, stadiums: [A, B], selectedId: null, onSelect, ...props }
  const view = render(<StadiumMap {...all} />)
  return { ...view, onSelect, update: (next: Partial<typeof all>) => view.rerender(<StadiumMap {...all} {...next} />) }
}

beforeEach(() => {
  vi.mocked(loadKakaoMaps).mockReset()
})

describe('구장 지도', () => {
  it('기준 위치와 구장마다 핀을 만든다', async () => {
    const { overlays, map } = fakeMaps()

    renderMap()

    await waitFor(() => expect(overlays).toHaveLength(3))
    expect(overlays.filter((o) => pinOf(o).classList.contains('map-origin'))).toHaveLength(1)
    expect(overlays.filter((o) => !pinOf(o).classList.contains('map-origin'))).toHaveLength(2)
    expect(overlays.every((o) => o.setMap.mock.calls.at(-1)?.[0] === map)).toBe(true)
    expect(pinOf(overlays[1]).textContent).toContain('시청 앞 구장')
  })

  it('지도 칸은 화면 낭독에서 숨긴다(정보와 동작은 목록에 있다)', async () => {
    const { overlays } = fakeMaps()

    const { container } = renderMap()

    await waitFor(() => expect(overlays).toHaveLength(3))
    expect(container.querySelector('.map-box')).toHaveAttribute('aria-hidden', 'true')
  })

  it('선택한 구장의 핀에만 selected를 달고, 선택이 바뀌면 그 구장으로 옮긴다', async () => {
    const { overlays, map } = fakeMaps()
    const { update } = renderMap({ selectedId: 2 })
    await waitFor(() => expect(overlays).toHaveLength(3))

    expect(pinOf(overlays[1]).classList.contains('selected')).toBe(false)
    expect(pinOf(overlays[2]).classList.contains('selected')).toBe(true)

    update({ selectedId: 1 })

    expect(pinOf(overlays[1]).classList.contains('selected')).toBe(true)
    expect(pinOf(overlays[2]).classList.contains('selected')).toBe(false)
    expect(map.panTo).toHaveBeenLastCalledWith(expect.objectContaining({ getLat: expect.any(Function) }))
    expect(map.panTo.mock.lastCall?.[0].getLat()).toBe(A.latitude)
    expect(overlays[1].setZIndex).toHaveBeenLastCalledWith(10)
  })

  it('핀을 누르면 그 구장을 선택한다', async () => {
    const { overlays } = fakeMaps()
    const { onSelect } = renderMap()
    await waitFor(() => expect(overlays).toHaveLength(3))

    fireEvent.click(pinOf(overlays[2]))

    expect(onSelect).toHaveBeenCalledWith(2)
  })

  it('구장이 바뀌면 이전 핀을 지우고 새로 만든다', async () => {
    const { overlays } = fakeMaps()
    const { update } = renderMap({ stadiums: [A, B] })
    await waitFor(() => expect(overlays).toHaveLength(3))

    update({ stadiums: [B] })

    await waitFor(() => expect(overlays).toHaveLength(5))
    overlays.slice(0, 3).forEach((o) => expect(o.setMap).toHaveBeenLastCalledWith(null))
  })

  it('선택 함수만 바뀌면 핀을 다시 만들지 않는다', async () => {
    const { overlays } = fakeMaps()
    const { update } = renderMap()
    await waitFor(() => expect(overlays).toHaveLength(3))

    update({ onSelect: vi.fn() })

    expect(overlays).toHaveLength(3)
  })

  it('구장이 있으면 기준과 모든 구장이 보이게 맞춘다', async () => {
    const { overlays, map, extended } = fakeMaps()

    renderMap()

    await waitFor(() => expect(map.setBounds).toHaveBeenCalledTimes(1))
    expect(overlays).toHaveLength(3)
    expect(extended).toHaveLength(3)
  })

  it('구장이 없으면 기준 위치를 중심으로 둔다', async () => {
    const { overlays, map } = fakeMaps()

    renderMap({ stadiums: [] })

    await waitFor(() => expect(overlays).toHaveLength(1))
    expect(map.setBounds).not.toHaveBeenCalled()
    expect(map.setCenter.mock.lastCall?.[0].getLat()).toBe(ORIGIN.lat)
  })

  it('기준 위치가 없으면 구장 핀만 찍고 구장에 맞춘다', async () => {
    const { overlays, map, extended } = fakeMaps()

    renderMap({ origin: null })

    await waitFor(() => expect(map.setBounds).toHaveBeenCalledTimes(1))
    expect(overlays).toHaveLength(2)
    expect(overlays.some((o) => pinOf(o).classList.contains('map-origin'))).toBe(false)
    expect(extended).toHaveLength(2)
  })

  it('기준 위치도 구장도 없으면 서울시청을 중심으로 둔다', async () => {
    const { overlays, map } = fakeMaps()

    renderMap({ origin: null, stadiums: [] })

    await waitFor(() => expect(map.setCenter).toHaveBeenCalled())
    expect(overlays).toHaveLength(0)
    expect(map.setCenter.mock.lastCall?.[0].getLat()).toBe(37.5663)
  })

  it('치우면 핀을 지운다', async () => {
    const { overlays } = fakeMaps()
    const { unmount } = renderMap()
    await waitFor(() => expect(overlays).toHaveLength(3))

    unmount()

    overlays.forEach((o) => expect(o.setMap).toHaveBeenLastCalledWith(null))
  })

  it('불러오기가 끝나기 전에 치우면 아무것도 만들지 않는다', async () => {
    const { maps } = fakeMaps()
    let finish: (value: KakaoMaps) => void = () => {}
    vi.mocked(loadKakaoMaps).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { unmount } = renderMap()

    unmount()
    await act(async () => finish(maps as unknown as KakaoMaps))

    expect(maps.Map).not.toHaveBeenCalled()
  })

  it('키가 없으면 그 이유를 알리고 목록을 쓰게 한다', async () => {
    vi.mocked(loadKakaoMaps).mockRejectedValue(new MapUnavailableError('no-key'))

    const { container } = renderMap()

    expect(await screen.findByRole('status')).toHaveTextContent('지도 키가 설정되지 않았어요. 목록으로 확인해 주세요.')
    expect(container.querySelector('.map-box')).toBeNull()
  })

  it('지도를 못 불러오면 안내한다', async () => {
    vi.mocked(loadKakaoMaps).mockRejectedValue(new MapUnavailableError('load-failed'))

    renderMap()

    expect(await screen.findByRole('status')).toHaveTextContent('지도를 불러오지 못했어요. 목록으로 확인해 주세요.')
  })
})
