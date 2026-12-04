import type { PostSort } from '../api/post'
import type { SkillLevel } from '../api/team'
import { DEFAULT_FILTER, SORT_LABELS, type FilterState } from '../pages/postRules'
import { SEOUL_DISTRICTS, SKILL_LABELS } from '../pages/teamRules'
import { OriginRow } from './OriginRow'
import type { MapOrigin } from './StadiumMap'

const SORTS = Object.keys(SORT_LABELS) as PostSort[]
const SKILLS = Object.keys(SKILL_LABELS) as SkillLevel[]

type Props = {
  filter: FilterState
  onFilter: (filter: FilterState) => void
  origin: MapOrigin
  onOrigin: (origin: MapOrigin) => void
}

/** 필터 버튼 아래로 펼쳐지는 조건: 지역, 실력, 정렬, 거리 기준. 바꾸면 바로 목록에 반영된다. */
export function PostFilter({ filter, onFilter, origin, onOrigin }: Props) {
  return (
    <div className="filter-panel" id="post-filter">
      <div className="field">
        <label htmlFor="filter-region">지역</label>
        <select
          id="filter-region"
          value={filter.region}
          onChange={(event) => onFilter({ ...filter, region: event.target.value })}
        >
          <option value="">전체</option>
          {SEOUL_DISTRICTS.map((district) => (
            <option key={district} value={`서울 ${district}`}>
              {`서울 ${district}`}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <span className="field-label" id="filter-skill-label">
          실력
        </span>
        <div className="chips" role="group" aria-labelledby="filter-skill-label">
          <Chip pressed={filter.skillLevel === ''} onClick={() => onFilter({ ...filter, skillLevel: '' })}>
            전체
          </Chip>
          {SKILLS.map((value) => (
            <Chip
              key={value}
              pressed={filter.skillLevel === value}
              onClick={() => onFilter({ ...filter, skillLevel: value })}
            >
              {SKILL_LABELS[value]}
            </Chip>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label" id="filter-sort-label">
          정렬
        </span>
        <div className="chips" role="group" aria-labelledby="filter-sort-label">
          {SORTS.map((value) => (
            <Chip key={value} pressed={filter.sort === value} onClick={() => onFilter({ ...filter, sort: value })}>
              {SORT_LABELS[value]}
            </Chip>
          ))}
        </div>
      </div>

      <OriginRow origin={origin} onOrigin={onOrigin} />

      <div className="filter-actions">
        <button type="button" className="text-button" onClick={() => onFilter(DEFAULT_FILTER)}>
          초기화
        </button>
      </div>
    </div>
  )
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  )
}
