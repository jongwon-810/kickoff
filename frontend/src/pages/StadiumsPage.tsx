import { useMemo, useState, type FormEvent } from 'react'
import { useNearbyStadiums, useStadiumSearch, type Paged, type Stadium } from '../api/stadium'
import { LoadError } from '../components/LoadError'
import { PageHeader } from '../components/PageHeader'
import { StadiumMap, type MapOrigin, type MapStadium } from '../components/StadiumMap'
import {
  DEFAULT_RADIUS_KM,
  formatDistance,
  parseKeyword,
  RADIUS_OPTIONS_KM,
  SEOUL_CITY_HALL,
} from './stadiumRules'

type View = 'nearby' | 'search'
const VIEWS: { value: View; label: string }[] = [
  { value: 'nearby', label: '내 주변' },
  { value: 'search', label: '이름·주소' },
]

const CITY_HALL: MapOrigin = { ...SEOUL_CITY_HALL, label: '서울시청' }
const EMPTY: MapStadium[] = []

const LOCATION_ERRORS: Record<number, string> = {
  1: '위치 권한이 없어서 내 위치를 쓸 수 없어요.',
  2: '내 위치를 알 수 없어요.',
  3: '내 위치를 확인하는 데 시간이 너무 오래 걸려요.',
}

/**
 * 구장을 찾는 화면. 목록이 본체이고 지도는 보조다(지도를 못 불러와도 목록으로 모두 할 수 있다).
 * 기준 위치와 반경은 보기를 바꿔도 남도록 여기서 들고 있다.
 */
export function StadiumsPage() {
  const [view, setView] = useState<View>('nearby')
  const [origin, setOrigin] = useState(CITY_HALL)
  const [radiusKm, setRadiusKm] = useState(DEFAULT_RADIUS_KM)

  return (
    <>
      <PageHeader title="구장 찾기" />
      <div className="page-body stadium-page">
        <div className="view-switch" role="group" aria-label="찾는 방법">
          {VIEWS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              className={value === view ? undefined : 'secondary'}
              aria-pressed={value === view}
              onClick={() => setView(value)}
            >
              {label}
            </button>
          ))}
        </div>
        {view === 'nearby' ? (
          <NearbyView origin={origin} onOrigin={setOrigin} radiusKm={radiusKm} onRadius={setRadiusKm} />
        ) : (
          <SearchView />
        )}
      </div>
    </>
  )
}

function NearbyView(props: {
  origin: MapOrigin
  onOrigin: (origin: MapOrigin) => void
  radiusKm: number
  onRadius: (radiusKm: number) => void
}) {
  const { origin, onOrigin, radiusKm, onRadius } = props
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState<string | null>(null)
  const query = useNearbyStadiums({ lat: origin.lat, lng: origin.lng, radius: radiusKm * 1000 })

  /** 위치는 이 버튼을 눌렀을 때만 묻는다. 거부해도 지금 기준 그대로 쓴다. */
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
      <div className="field">
        <label htmlFor="radius">반경</label>
        <select id="radius" value={radiusKm} onChange={(event) => onRadius(Number(event.target.value))}>
          {RADIUS_OPTIONS_KM.map((km) => (
            <option key={km} value={km}>
              {km}km
            </option>
          ))}
        </select>
      </div>
      <Results
        resultKey={`${origin.lat},${origin.lng},${radiusKm}`}
        query={query}
        origin={origin}
        limitPrefix="가까운 "
      />
    </>
  )
}

function SearchView() {
  const [input, setInput] = useState('')
  const [keyword, setKeyword] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const query = useStadiumSearch(keyword)

  function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = parseKeyword(input)
    setInvalid(parsed === null)
    if (parsed !== null) {
      setKeyword(parsed)
    }
  }

  return (
    <>
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="keyword">구장 이름 또는 주소</label>
          <input
            id="keyword"
            value={input}
            aria-invalid={invalid}
            aria-describedby={invalid ? 'keyword-error' : undefined}
            onChange={(event) => setInput(event.target.value)}
          />
          {invalid && (
            <p id="keyword-error" role="alert" className="alert">
              검색어는 1~30자로 입력해 주세요.
            </p>
          )}
        </div>
        <button type="submit">검색</button>
      </form>
      {keyword === null ? (
        <p className="hint">이름이나 주소로 구장을 찾아보세요.</p>
      ) : (
        <Results resultKey={keyword} query={query} origin={null} limitPrefix="" />
      )}
    </>
  )
}

type ResultQuery = {
  data: Paged<Stadium & { distanceMeters?: number }> | undefined
  error: Error | null
  refetch: () => unknown
}

/** 지도와 결과 목록. 목록에서든 지도에서든 구장을 고르면 둘 다 그 구장을 가리킨다. */
function Results(props: {
  /** 조건이 바뀌면 달라지는 값. 선택을 풀어야 하는 때를 알려 준다. */
  resultKey: string
  query: ResultQuery
  origin: MapOrigin | null
  limitPrefix: string
}) {
  const { resultKey, query, origin, limitPrefix } = props
  const [selection, setSelection] = useState<{ key: string; id: number } | null>(null)
  const selectedId = selection?.key === resultKey ? selection.id : null
  const items = query.data?.items
  const mapStadiums = useMemo(
    () => items?.map(({ id, name, latitude, longitude }) => ({ id, name, latitude, longitude })) ?? EMPTY,
    [items],
  )
  const select = (id: number) => setSelection({ key: resultKey, id })

  return (
    <>
      <StadiumMap origin={origin} stadiums={mapStadiums} selectedId={selectedId} onSelect={select} />
      {query.error ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : !query.data || !items ? (
        <p className="hint">불러오는 중…</p>
      ) : items.length === 0 ? (
        <p>찾은 구장이 없어요</p>
      ) : (
        <>
          <p className="result-count">
            {query.data.totalElements > items.length
              ? `${query.data.totalElements}곳 중 ${limitPrefix}${items.length}곳만 보여 드려요`
              : `${items.length}곳`}
          </p>
          <ul className="stadium-list">
            {items.map((stadium) => (
              <li key={stadium.id}>
                <button
                  type="button"
                  className="stadium-item"
                  aria-pressed={stadium.id === selectedId}
                  onClick={() => select(stadium.id)}
                >
                  <span className="stadium-name">{stadium.name}</span>
                  <span className="stadium-address">{stadium.address}</span>
                  {stadium.distanceMeters !== undefined && (
                    <span className="stadium-distance">{formatDistance(stadium.distanceMeters)}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
