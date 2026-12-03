import { useEffect, useRef, useState } from 'react'
import type { KakaoCustomOverlay, KakaoLatLng, KakaoMap, KakaoMaps } from '../map/kakao'
import { loadKakaoMaps, MapUnavailableError } from '../map/kakaoLoader'
import { SEOUL_CITY_HALL } from '../pages/stadiumRules'

export type MapStadium = { id: number; name: string; latitude: number; longitude: number }
export type MapOrigin = { lat: number; lng: number; label: string }

type Props = {
  /**
   * 검색의 기준 위치. 따로 표시한다. 이름·주소 검색처럼 기준이 없으면 null.
   * 객체가 바뀌면 핀을 다시 찍으므로, 값이 같으면 같은 객체를 넘긴다.
   */
  origin: MapOrigin | null
  stadiums: MapStadium[]
  selectedId: number | null
  onSelect: (id: number) => void
}

type Pin = { element: HTMLElement; overlay: KakaoCustomOverlay; point: KakaoLatLng }

const DEFAULT_LEVEL = 5

const UNAVAILABLE_MESSAGES = {
  'no-key': '지도 키가 설정되지 않았어요. 목록으로 확인해 주세요.',
  'load-failed': '지도를 불러오지 못했어요. 목록으로 확인해 주세요.',
}

/**
 * 카카오맵 위에 구장 핀을 찍는다. 지도는 보조 수단이라 화면 낭독에서는 숨기고(aria-hidden),
 * 모든 정보와 동작은 목록에 있다. 지도를 쓸 수 없으면 안내만 보인다.
 */
export function StadiumMap({ origin, stadiums, selectedId, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<KakaoMap | null>(null)
  const pins = useRef(new Map<number, Pin>())
  const [maps, setMaps] = useState<KakaoMaps | null>(null)
  const [unavailable, setUnavailable] = useState<'no-key' | 'load-failed' | null>(null)

  // 핀을 다시 만들지 않고도 최신 값을 읽도록 ref에 둔다.
  const onSelectRef = useRef(onSelect)
  const selectedIdRef = useRef(selectedId)
  useEffect(() => {
    onSelectRef.current = onSelect
    selectedIdRef.current = selectedId
  })

  useEffect(() => {
    let cancelled = false
    loadKakaoMaps().then(
      (loaded) => !cancelled && setMaps(loaded),
      (error: unknown) =>
        !cancelled && setUnavailable(error instanceof MapUnavailableError ? error.reason : 'load-failed'),
    )
    return () => {
      cancelled = true
    }
  }, [])

  // 지도는 한 번만 만든다.
  useEffect(() => {
    if (!maps || !box.current) {
      return
    }
    // 처음 중심은 아래 핀 갱신이 곧바로 구장과 기준 위치에 맞춘다.
    map.current = new maps.Map(box.current, {
      center: new maps.LatLng(SEOUL_CITY_HALL.lat, SEOUL_CITY_HALL.lng),
      level: DEFAULT_LEVEL,
    })
    return () => {
      map.current = null
    }
  }, [maps])

  // 구장이나 기준 위치가 바뀌면 핀을 모두 지우고 다시 찍는다.
  useEffect(() => {
    const current = map.current
    if (!maps || !current) {
      return
    }
    const created = pins.current
    const bounds = new maps.LatLngBounds()
    // 기준 위치가 없으면(이름 검색) 구장 핀만 찍고, 구장도 없을 때의 중심은 서울시청이다.
    const center = origin ?? SEOUL_CITY_HALL
    const centerPoint = new maps.LatLng(center.lat, center.lng)

    const put = (element: HTMLElement, position: KakaoLatLng) => {
      const overlay = new maps.CustomOverlay({ position, content: element, xAnchor: 0.5, yAnchor: 1 })
      overlay.setMap(current)
      return overlay
    }

    let originOverlay: KakaoCustomOverlay | null = null
    if (origin) {
      originOverlay = put(pinElement(origin.label, 'map-pin map-origin'), centerPoint)
      bounds.extend(centerPoint)
    }
    for (const stadium of stadiums) {
      const element = pinElement(stadium.name, 'map-pin')
      element.classList.toggle('selected', stadium.id === selectedIdRef.current)
      element.addEventListener('click', () => onSelectRef.current(stadium.id))
      const point = new maps.LatLng(stadium.latitude, stadium.longitude)
      created.set(stadium.id, { element, overlay: put(element, point), point })
      bounds.extend(point)
    }

    if (stadiums.length > 0) {
      current.setBounds(bounds)
    } else {
      current.setCenter(centerPoint)
      current.setLevel(DEFAULT_LEVEL)
    }

    return () => {
      originOverlay?.setMap(null)
      created.forEach(({ overlay }) => overlay.setMap(null))
      created.clear()
    }
  }, [maps, origin, stadiums])

  // 선택이 바뀌면 핀 모양을 바꾸고 그 구장으로 옮긴다.
  useEffect(() => {
    if (!maps) {
      return
    }
    pins.current.forEach((pin, id) => {
      const selected = id === selectedId
      pin.element.classList.toggle('selected', selected)
      pin.overlay.setZIndex(selected ? 10 : 1)
    })
    const pin = selectedId === null ? undefined : pins.current.get(selectedId)
    if (pin) {
      map.current?.panTo(pin.point)
    }
  }, [maps, selectedId])

  if (unavailable) {
    return (
      <p role="status" className="map-notice">
        {UNAVAILABLE_MESSAGES[unavailable]}
      </p>
    )
  }
  return <div ref={box} className="map-box" aria-hidden="true" />
}

/** 핀 하나의 DOM. 구장 이름은 선택했을 때만 CSS로 보인다. */
function pinElement(label: string, className: string): HTMLElement {
  const element = document.createElement('div')
  element.className = className
  const name = document.createElement('span')
  name.textContent = label
  element.append(name)
  return element
}
