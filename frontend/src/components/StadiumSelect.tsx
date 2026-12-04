import { useEffect, useState } from 'react'
import type { PostStadium } from '../api/post'
import { useNearbyStadiums, useStadiumSearch, type Stadium } from '../api/stadium'
import { parseKeyword, SEOUL_CITY_HALL } from '../pages/stadiumRules'
import { OriginRow } from './OriginRow'
import type { MapOrigin } from './StadiumMap'
import { Results } from './StadiumPicker'

export type PickedStadium = Pick<PostStadium, 'id' | 'name' | 'address'>

const CITY_HALL: MapOrigin = { ...SEOUL_CITY_HALL, label: '서울시청' }
/** 폼에서는 반경을 고르게 하지 않는다. 서울 구장은 이 안에 충분하다. */
const NEARBY_RADIUS_M = 10_000
const SEARCH_DELAY_MS = 300
const MAX_KEYWORD = 30

/** 입력이 멈춘 뒤에야 바뀌는 값. 글자를 칠 때마다 서버에 묻지 않게 한다. */
function useDebounced<T>(value: T, delayMs: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}

type Props = {
  value: PickedStadium | null
  onPick: (stadium: Stadium) => void
}

/**
 * 폼에서 구장 하나를 고른다. 검색창 하나로 이름·주소를 찾고, 비워 두면 서울시청(또는 내 위치) 기준
 * 가까운 구장을 보여 준다. 고르면 목록과 지도를 접고 고른 구장만 남겨 폼이 길어지지 않게 한다.
 */
export function StadiumSelect({ value, onPick }: Props) {
  const [open, setOpen] = useState(value === null)

  if (value && !open) {
    return (
      <div className="picked-box">
        <div role="status" aria-label="고른 구장" className="picked-stadium">
          <strong>{value.name}</strong>
          <span>{value.address}</span>
        </div>
        <button type="button" className="secondary" onClick={() => setOpen(true)}>
          다른 구장 고르기
        </button>
      </div>
    )
  }

  return (
    <StadiumFinder
      onPick={(stadium) => {
        onPick(stadium)
        setOpen(false)
      }}
      onCancel={value ? () => setOpen(false) : undefined}
    />
  )
}

function StadiumFinder({ onPick, onCancel }: { onPick: (stadium: Stadium) => void; onCancel?: () => void }) {
  const [input, setInput] = useState('')
  const [origin, setOrigin] = useState(CITY_HALL)
  const trimmed = input.trim()
  const debounced = useDebounced(trimmed, SEARCH_DELAY_MS)
  const tooLong = trimmed !== '' && [...trimmed].length > MAX_KEYWORD

  return (
    <div className="stadium-finder">
      <div className="field">
        <label htmlFor="stadium-keyword">구장 이름 또는 주소</label>
        <input
          id="stadium-keyword"
          type="search"
          value={input}
          autoComplete="off"
          aria-invalid={tooLong ? true : undefined}
          onChange={(event) => setInput(event.target.value)}
        />
        {tooLong && <p className="alert">검색어는 {MAX_KEYWORD}자까지 입력할 수 있어요.</p>}
      </div>

      {trimmed === '' ? (
        <>
          <OriginRow origin={origin} onOrigin={setOrigin} />
          <NearbyResults origin={origin} onPick={onPick} />
        </>
      ) : tooLong ? null : (
        <SearchResults keyword={parseKeyword(debounced)} onPick={onPick} />
      )}

      {onCancel && (
        <button type="button" className="text-button" onClick={onCancel}>
          그대로 두기
        </button>
      )}
    </div>
  )
}

function NearbyResults({ origin, onPick }: { origin: MapOrigin; onPick: (stadium: Stadium) => void }) {
  const query = useNearbyStadiums({ lat: origin.lat, lng: origin.lng, radius: NEARBY_RADIUS_M })
  return (
    <Results
      resultKey={`${origin.lat},${origin.lng}`}
      query={query}
      origin={origin}
      limitPrefix="가까운 "
      onPick={onPick}
    />
  )
}

function SearchResults({ keyword, onPick }: { keyword: string | null; onPick: (stadium: Stadium) => void }) {
  const query = useStadiumSearch(keyword)
  if (keyword === null) {
    return <p className="hint">찾는 중…</p>
  }
  return <Results resultKey={keyword} query={query} origin={null} limitPrefix="" onPick={onPick} />
}
