import type { PostSort } from '../api/post'
import type { SkillLevel } from '../api/team'
import { DEFAULT_FILTER, SORT_LABELS, type FilterState } from '../pages/postRules'
import { SEOUL_DISTRICTS, SKILL_LABELS } from '../pages/teamRules'
import { FilterGroup, FilterSheet, Segment } from './FilterSheet'
import { OriginRow } from './OriginRow'
import type { MapOrigin } from './StadiumMap'

const SORTS = Object.keys(SORT_LABELS) as PostSort[]
const SKILLS = Object.keys(SKILL_LABELS) as SkillLevel[]

type Props = {
  filter: FilterState
  onFilter: (filter: FilterState) => void
  origin: MapOrigin
  onOrigin: (origin: MapOrigin) => void
  /** 속한 팀이 있을 때만 우리 팀 글 조건을 보여 준다. */
  hasTeam: boolean
  /** 지금 조건에 맞는 글 수. 아직 모르면 undefined. */
  resultCount: number | undefined
  onClose: () => void
}

/** 모집글 필터 시트: 정렬, 실력, 지역, 거리 기준, 우리 팀 글. */
export function PostFilter({ filter, onFilter, origin, onOrigin, hasTeam, resultCount, onClose }: Props) {
  return (
    <FilterSheet
      id="post-filter"
      resultLabel={resultCount === undefined ? '글 보기' : `${resultCount}개 글 보기`}
      onReset={() => onFilter(DEFAULT_FILTER)}
      onClose={onClose}
    >
      <FilterGroup label="정렬" id="filter-sort-label">
        {SORTS.map((value) => (
          <Segment key={value} pressed={filter.sort === value} onClick={() => onFilter({ ...filter, sort: value })}>
            {SORT_LABELS[value]}
          </Segment>
        ))}
      </FilterGroup>

      <FilterGroup label="실력" id="filter-skill-label">
        <Segment pressed={filter.skillLevel === ''} onClick={() => onFilter({ ...filter, skillLevel: '' })}>
          전체
        </Segment>
        {SKILLS.map((value) => (
          <Segment key={value} pressed={filter.skillLevel === value} onClick={() => onFilter({ ...filter, skillLevel: value })}>
            {SKILL_LABELS[value]}
          </Segment>
        ))}
      </FilterGroup>

      <div className="field">
        <label htmlFor="filter-region">지역</label>
        <select id="filter-region" value={filter.region} onChange={(event) => onFilter({ ...filter, region: event.target.value })}>
          <option value="">전체</option>
          {SEOUL_DISTRICTS.map((district) => (
            <option key={district} value={`서울 ${district}`}>
              {`서울 ${district}`}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-rows">
        <OriginRow origin={origin} onOrigin={onOrigin} />

        {hasTeam && (
          <div className="filter-switch-row">
            <div>
              <p className="filter-switch-title" id="filter-mine-label">
                우리 팀 글 숨기기
              </p>
              <p className="hint">우리 팀 글은 따로 모아 봐요</p>
            </div>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={filter.hideMine}
              aria-labelledby="filter-mine-label"
              onClick={() => onFilter({ ...filter, hideMine: !filter.hideMine })}
            >
              <span aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </FilterSheet>
  )
}
