import { useState } from 'react'
import type { MapOrigin } from './StadiumMap'

const LOCATION_ERRORS: Record<number, string> = {
  1: '위치 권한이 없어서 내 위치를 쓸 수 없어요.',
  2: '내 위치를 알 수 없어요.',
  3: '내 위치를 확인하는 데 시간이 너무 오래 걸려요.',
}

/**
 * 거리의 기준 위치를 보여 주고, 버튼을 누르면 내 위치로 바꾼다.
 * 위치는 버튼을 눌렀을 때만 묻고, 거부해도 지금 기준을 그대로 쓴다.
 */
export function OriginRow({ origin, onOrigin }: { origin: MapOrigin; onOrigin: (origin: MapOrigin) => void }) {
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState<string | null>(null)

  function locate() {
    if (!navigator.geolocation) {
      setLocationError('이 기기에서는 위치를 쓸 수 없어요.')
      return
    }
    setLocating(true)
    setLocationError(null)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false)
        onOrigin({ lat: coords.latitude, lng: coords.longitude, label: '내 위치' })
      },
      (error) => {
        setLocating(false)
        setLocationError(LOCATION_ERRORS[error.code] ?? LOCATION_ERRORS[2])
      },
      { timeout: 10_000 },
    )
  }

  return (
    <>
      <div className="origin-row">
        <p className="origin-label">{origin.label} 기준</p>
        <button type="button" className="secondary small" disabled={locating} onClick={locate}>
          {locating ? '위치 확인 중…' : '내 위치로 보기'}
        </button>
      </div>
      {locationError && (
        <p role="alert" className="alert">
          {locationError}
        </p>
      )}
    </>
  )
}
