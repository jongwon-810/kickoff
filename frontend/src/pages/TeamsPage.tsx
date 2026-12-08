import { useState } from 'react'
import { useMyTeams, useTeams, type SkillLevel, type TeamFilters, type TeamListItem } from '../api/team'
import { useSession } from '../api/useSession'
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
  const loggedIn = useSession() === 'authenticated'
  const myTeams = useMyTeams({ enabled: loggedIn })
  // 조건 없이 둘러볼 때만 내 팀을 맨 위에 따로 둔다. 조건이 있으면 내 팀도 결과에 섞어 같은 기준으로 보여 준다.
  const filtering = JSON.stringify(filters) !== JSON.stringify(NO_FILTER)
  const mine = !filtering ? (myTeams.data ?? []) : []
  const mineIds = new Set(mine.map((team) => team.id))
  const items = (query.data?.pages.flatMap((page) => page.items) ?? []).filter((team) => !mineIds.has(team.id))
  const total = query.data?.pages[0]?.totalElements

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

        <div className="filter-pills" role="group" aria-label="팀 거르기">
          <PillSelect label="지역" value={filters.region} onChange={(region) => set({ region })}>
            {SEOUL_DISTRICTS.map((district) => (
              <option key={district} value={`서울 ${district}`}>
                {district}
              </option>
            ))}
          </PillSelect>
          <PillSelect label="실력" value={filters.skillLevel} onChange={(skillLevel) => set({ skillLevel: skillLevel as SkillLevel | '' })}>
            {(Object.keys(SKILL_LABELS) as SkillLevel[]).map((level) => (
              <option key={level} value={level}>
                {SKILL_LABELS[level]}
              </option>
            ))}
          </PillSelect>
          <PillSelect label="포메이션" value={filters.formation} onChange={(formation) => set({ formation })}>
            {(Object.keys(FORMATIONS) as (keyof typeof FORMATIONS)[]).map((mode) => (
              <optgroup key={mode} label={MODE_LABELS[mode]}>
                {FORMATIONS[mode].map((formation) => (
                  <option key={formation} value={formation}>
                    {formation}
                  </option>
                ))}
              </optgroup>
            ))}
          </PillSelect>
        </div>

        {mine.length > 0 && (
          <section aria-labelledby="my-team-list-title">
            <div className="section-title">
              <h2 id="my-team-list-title">내 팀</h2>
            </div>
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
          <div className="section-title">
            <h2 id="all-team-list-title">{filtering ? '찾은 팀' : '모든 팀'}{total === undefined ? '' : ` ${total}개`}</h2>
            <span className="summary-text">매너 높은 순</span>
          </div>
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

/** 알약 모양의 고르기 칸. 고른 것이 없으면 이름만, 있으면 진하게 보인다. */
function PillSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: React.ReactNode
}) {
  return (
    <label className="pill-select" data-active={value ? 'true' : undefined}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{label}</option>
        {children}
      </select>
    </label>
  )
}
