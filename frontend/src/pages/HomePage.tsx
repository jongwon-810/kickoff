import { useState } from 'react'
import { usePosts, type PostFilters } from '../api/post'
import { DateStrip } from '../components/DateStrip'
import { LoadError } from '../components/LoadError'
import { PostCard } from '../components/PostCard'
import { PostFilter } from '../components/PostFilter'
import { PostsHeader } from '../components/PostsHeader'
import { PostTabs } from '../components/PostTabs'
import type { MapOrigin } from '../components/StadiumMap'
import {
  activeFilterCount,
  DEFAULT_FILTER,
  groupPostsByDay,
  relativeDayLabel,
  SORT_LABELS,
  type FilterState,
} from './postRules'
import { SEOUL_CITY_HALL } from './stadiumRules'
import { useManagedTeamPosts } from './useManagedTeamPosts'

const CITY_HALL: MapOrigin = { ...SEOUL_CITY_HALL, label: '서울시청' }

/** 모집 중인 글을 둘러보는 첫 화면. 날짜는 위의 날짜 줄에서, 나머지 조건은 필터 버튼 아래에서 고른다. */
export function HomePage() {
  const [date, setDate] = useState('')
  const [filter, setFilter] = useState<FilterState>(DEFAULT_FILTER)
  const [origin, setOrigin] = useState(CITY_HALL)
  const [filterOpen, setFilterOpen] = useState(false)

  const filters: PostFilters = {
    date: date || null,
    region: filter.region || null,
    skillLevel: filter.skillLevel || null,
    sort: filter.sort,
    origin: { lat: origin.lat, lng: origin.lng },
  }
  const query = usePosts(filters)
  const [now] = useState(() => new Date())
  const { myTeams, teams, pending } = useManagedTeamPosts()
  const myTeamIds = new Set((myTeams.data ?? []).map((team) => team.id))
  const count = activeFilterCount(filter)

  return (
    <>
      <PostsHeader />
      <div className="page-body post-page">
        <PostTabs current="all" showMine={teams.length > 0} pending={pending} />
        <DateStrip value={date} onChange={setDate} />

        <div className="summary-row">
          <p className="summary-text">
            {query.data ? `${query.data.totalElements}개 · ${SORT_LABELS[filter.sort]}` : ''}
          </p>
          <button
            type="button"
            className="filter-button"
            aria-expanded={filterOpen}
            aria-controls="post-filter"
            onClick={() => setFilterOpen(!filterOpen)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="8" cy="17" r="2" />
            </svg>
            필터
            {count > 0 && (
              <>
                {' '}
                <span className="filter-count">{count}</span>
              </>
            )}
          </button>
        </div>

        {filterOpen && <PostFilter filter={filter} onFilter={setFilter} origin={origin} onOrigin={setOrigin} />}

        <PostList query={query} sort={filter.sort} now={now} myTeamIds={myTeamIds} />
      </div>
    </>
  )
}

type PostListProps = {
  query: ReturnType<typeof usePosts>
  sort: FilterState['sort']
  now: Date
  myTeamIds: Set<number>
}

function PostList({ query, sort, now, myTeamIds }: PostListProps) {
  if (query.error) {
    return <LoadError error={query.error} onRetry={() => query.refetch()} />
  }
  if (!query.data) {
    return <p className="hint">불러오는 중…</p>
  }
  const { items, totalElements } = query.data
  if (items.length === 0) {
    return <p>모집 중인 글이 없어요</p>
  }
  return (
    <>
      {totalElements > items.length && (
        <p className="result-count">{`${totalElements}개 중 ${items.length}개만 보여 드려요. 조건을 좁혀 보세요.`}</p>
      )}
      {sort === 'TIME' ? (
        groupPostsByDay(items).map((group) => {
          const relative = relativeDayLabel(group.posts[0].matchAt, now)
          return (
            <section key={group.date} className="post-group">
              <h2 className="post-group-head">
                <span className="post-group-date">{group.label}</span>
                {relative && <span className="post-group-relative">{relative}</span>}
                <span className="post-group-count">{group.posts.length}개</span>
              </h2>
              <ul className="post-list">
                {group.posts.map((post) => (
                  <li key={post.id}>
                    <PostCard post={post} mine={myTeamIds.has(post.host.id)} />
                  </li>
                ))}
              </ul>
            </section>
          )
        })
      ) : (
        <ul className="post-list">
          {items.map((post) => (
            <li key={post.id}>
              <PostCard post={post} mine={myTeamIds.has(post.host.id)} showDate />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
