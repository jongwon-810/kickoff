import { useRef, useState } from 'react'
import { useMyTeams, useTeams, type SkillLevel, type TeamFilters, type TeamListItem } from '../api/team'
import { useSession } from '../api/useSession'
import { FilterButton } from '../components/FilterButton'
import { FilterGroup, FilterSheet, Segment } from '../components/FilterSheet'
import { LoadError } from '../components/LoadError'
import { MyTeamCard } from '../components/MyTeamCard'
import { TeamListCard } from '../components/TeamListCard'
import { FORMATIONS, MODE_LABELS, SEOUL_DISTRICTS, SKILL_LABELS } from './teamRules'

const NO_FILTER: TeamFilters = { q: '', region: '', skillLevel: '', formation: '' }

/** 팀 탭: 모든 팀을 매너 높은 순으로 둘러본다. 팀을 누르면 팝업 없이 바로 팀 상세로 간다. */
export function TeamsPage() {
  const [filters, setFilters] = useState<TeamFilters>(NO_FILTER)
  const set = (patch: Partial<TeamFilters>) => setFilters((current) => ({ ...current, ...patch }))
  const query = useTeams(filters)
  const [filterOpen, setFilterOpen] = useState(false)
  const filterButton = useRef<HTMLButtonElement>(null)
  const loggedIn = useSession() === 'authenticated'
  const myTeams = useMyTeams({ enabled: loggedIn })
  // 조건 없이 둘러볼 때만 내 팀을 맨 위에 따로 둔다. 조건이 있으면 내 팀도 결과에 섞어 같은 기준으로 보여 준다.
  const filtering = JSON.stringify(filters) !== JSON.stringify(NO_FILTER)
  const mine = !filtering ? (myTeams.data ?? []) : []
  const mineIds = new Set(mine.map((team) => team.id))
  const items = (query.data?.pages.flatMap((page) => page.items) ?? []).filter((team) => !mineIds.has(team.id))
  const total = query.data?.pages[0]?.totalElements
  const count = [filters.region, filters.skillLevel, filters.formation].filter(Boolean).length
  const closeFilter = () => {
    setFilterOpen(false)
    filterButton.current?.focus()
  }

  return (
    <>
      <header className="page-header">
        <h1>팀</h1>
      </header>
      <div className="page-body team-list-page">
        <label className="search-field">
          <span className="sr-only">팀 찾기</span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <input
            type="search"
            value={filters.q}
            placeholder="팀 이름이나 지역으로 찾기"
            onChange={(event) => set({ q: event.target.value })}
          />
        </label>

        <div className="summary-row">
          <p className="summary-text">매너 높은 순</p>
          <FilterButton ref={filterButton} count={count} open={filterOpen} controls="team-list-filter" onClick={() => setFilterOpen(true)} />
        </div>

        {filterOpen && (
          <TeamListFilter
            filters={filters}
            onFilters={(patch) => set(patch)}
            onReset={() => setFilters((current) => ({ ...NO_FILTER, q: current.q }))}
            total={total}
            onClose={closeFilter}
          />
        )}

        {mine.length > 0 && (
          <section aria-labelledby="my-team-list-title">
            <h2 id="my-team-list-title" className="agenda-title">
              내 팀 <span>{mine.length}</span>
            </h2>
            <ul className="team-list">
              {mine.map((team) => (
                <li key={team.id}>
                  <MyTeamCard team={team} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="all-team-list-title">
          {/* 위에 따로 둔 내 팀은 빼고 세어, 숫자와 보이는 팀 수가 맞게 한다. */}
          <h2 id="all-team-list-title" className="agenda-title">
            {filtering ? '찾은 팀' : mine.length > 0 ? '다른 팀' : '모든 팀'}{' '}
            {total !== undefined && <span>{total - mine.length}</span>}
          </h2>
          <TeamList query={query} items={items} />
        </section>
      </div>
    </>
  )
}

function TeamList({ query, items }: { query: ReturnType<typeof useTeams>; items: TeamListItem[] }) {
  if (query.isError) {
    return <LoadError error={query.error} onRetry={() => query.refetch()} />
  }
  if (!query.data) {
    return <p className="hint">불러오는 중…</p>
  }
  if (items.length === 0) {
    return <p className="hint">조건에 맞는 팀이 없어요. 조건을 바꿔 보세요.</p>
  }
  return (
    <>
      <ul className="team-list">
        {items.map((team) => (
          <li key={team.id}>
            <TeamListCard
              {...team}
              record={{ wins: team.wins, draws: team.draws, losses: team.losses }}
            />
          </li>
        ))}
      </ul>
      {query.hasNextPage && (
        <button type="button" className="secondary more-button" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
          {query.isFetchingNextPage ? '불러오는 중…' : '더 보기'}
        </button>
      )}
    </>
  )
}

/** 팀 탭 필터 시트: 지역, 실력, 포메이션. 이름 검색은 목록 위의 검색창에 그대로 둔다. */
function TeamListFilter({
  filters,
  onFilters,
  onReset,
  total,
  onClose,
}: {
  filters: TeamFilters
  onFilters: (patch: Partial<TeamFilters>) => void
  onReset: () => void
  total: number | undefined
  onClose: () => void
}) {
  return (
    <FilterSheet
      id="team-list-filter"
      resultLabel={total === undefined ? '팀 보기' : `${total}개 팀 보기`}
      onReset={onReset}
      onClose={onClose}
    >
      <div className="field">
        <label htmlFor="team-filter-region">지역</label>
        <select id="team-filter-region" value={filters.region} onChange={(event) => onFilters({ region: event.target.value })}>
          <option value="">전체</option>
          {SEOUL_DISTRICTS.map((district) => (
            <option key={district} value={`서울 ${district}`}>
              {`서울 ${district}`}
            </option>
          ))}
        </select>
      </div>

      <FilterGroup label="실력" id="team-filter-skill-label">
        <Segment pressed={filters.skillLevel === ''} onClick={() => onFilters({ skillLevel: '' })}>
          전체
        </Segment>
        {(Object.keys(SKILL_LABELS) as SkillLevel[]).map((level) => (
          <Segment key={level} pressed={filters.skillLevel === level} onClick={() => onFilters({ skillLevel: level })}>
            {SKILL_LABELS[level]}
          </Segment>
        ))}
      </FilterGroup>

      <div className="field">
        <span className="field-label" id="team-filter-formation-label">
          포메이션
        </span>
        <div className="filter-chip-groups" role="group" aria-labelledby="team-filter-formation-label">
          {(Object.keys(FORMATIONS) as (keyof typeof FORMATIONS)[]).map((mode) => (
            <div key={mode} className="filter-chip-group">
              <span className="hint">{MODE_LABELS[mode]}</span>
              <div className="filter-chips">
                {FORMATIONS[mode].map((formation) => (
                  <button
                    key={formation}
                    type="button"
                    className="filter-chip"
                    aria-pressed={filters.formation === formation}
                    // 이미 고른 것을 다시 누르면 조건이 풀린다.
                    onClick={() => onFilters({ formation: filters.formation === formation ? '' : formation })}
                  >
                    {formation}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </FilterSheet>
  )
}
