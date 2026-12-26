import { useRef, useState } from 'react'
import { usePosts, type PostFilters } from '../api/post'
import { useSession } from '../api/useSession'
import { AgendaDate } from '../components/AgendaDate'
import { DateStrip } from '../components/DateStrip'
import { LoadError } from '../components/LoadError'
import { PostCard } from '../components/PostCard'
import { FilterButton } from '../components/FilterButton'
import { InstallBanner } from '../components/InstallGuide'
import { PostFilter } from '../components/PostFilter'
import { PostsHeader } from '../components/PostsHeader'
import { PostTabs } from '../components/PostTabs'
import type { MapOrigin } from '../components/StadiumMap'
import {
  activeFilterCount,
  DEFAULT_FILTER,
  groupPostsByDay,
  SORT_LABELS,
  type FilterState,
} from './postRules'
import { SEOUL_CITY_HALL } from './stadiumRules'
import { useManagedTeamPosts } from './useManagedTeamPosts'

const CITY_HALL: MapOrigin = { ...SEOUL_CITY_HALL, label: '서울시청' }

/** 모집 중인 글을 둘러보는 첫 화면. 날짜는 위의 날짜 줄에서, 나머지 조건은 필터 버튼으로 여는 시트에서 고른다. */
export function HomePage() {
  const [date, setDate] = useState('')
  const [filter, setFilter] = useState<FilterState>(DEFAULT_FILTER)
  const [origin, setOrigin] = useState(CITY_HALL)
  const [filterOpen, setFilterOpen] = useState(false)

  const { authenticated, myTeams, teams, pending } = useManagedTeamPosts()
  const myTeamIds = new Set((myTeams.data ?? []).map((team) => team.id))
  const filters: PostFilters = {
    date: date || null,
    region: filter.region || null,
    skillLevel: filter.skillLevel || null,
    sort: filter.sort,
    origin: { lat: origin.lat, lng: origin.lng },
    excludeTeamIds: filter.hideMine ? [...myTeamIds].sort((a, b) => a - b) : [],
  }
  // 우리 팀을 알기 전에 불러오면 우리 팀 글이 잠깐 보였다 사라진다. 로그인 여부와 내 팀을 알 때까지 기다린다.
  const sessionStatus = useSession()
  const query = usePosts(filters, {
    enabled: sessionStatus !== 'loading' && !(authenticated && myTeams.isPending),
  })
  const [now] = useState(() => new Date())
  const count = activeFilterCount(filter)
  const total = query.data?.pages.at(-1)?.totalElements
  const filterButton = useRef<HTMLButtonElement>(null)

  function closeFilter() {
    setFilterOpen(false)
    filterButton.current?.focus()
  }

  return (
    <>
      <PostsHeader />
      <div className="page-body post-page home-page">
        <InstallBanner />
        <PostTabs current="all" showMine={teams.length > 0} pending={pending} />
        <DateStrip value={date} onChange={setDate} />

        <div className="summary-row">
          <p className="summary-text">
            {total === undefined ? '' : `${total}개 · ${SORT_LABELS[filter.sort]}`}
          </p>
          <FilterButton ref={filterButton} count={count} open={filterOpen} controls="post-filter" onClick={() => setFilterOpen(true)} />
        </div>

        {filterOpen && (
          <PostFilter
            filter={filter}
            onFilter={setFilter}
            origin={origin}
            onOrigin={setOrigin}
            hasTeam={myTeamIds.size > 0}
            resultCount={total}
            onClose={closeFilter}
          />
        )}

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
  // 다음 쪽만 실패했으면 이미 보여 준 글은 그대로 두고 버튼 자리에서 알린다.
  if (query.error && !query.isFetchNextPageError) {
    return <LoadError error={query.error} onRetry={() => query.refetch()} />
  }
  if (!query.data) {
    return <p className="hint">불러오는 중…</p>
  }
  // 넘기는 사이에 글이 올라오거나 내려가면 같은 글이 두 쪽에 걸칠 수 있어 한 번만 보인다.
  const items = [...new Map(query.data.pages.flatMap((page) => page.items).map((post) => [post.id, post])).values()]
  if (items.length === 0) {
    return <p>모집 중인 글이 없어요</p>
  }
  return (
    <>
      {sort === 'TIME' ? (
        <div className="agenda">
          {groupPostsByDay(items).map((group) => (
            <section key={group.date} className="agenda-day">
              <h2 className="agenda-head">
                <span className="sr-only">{`${group.label} ${group.posts.length}개`}</span>
                <AgendaDate matchAt={group.posts[0].matchAt} now={now} />
              </h2>
              <ul className="agenda-posts">
                {group.posts.map((post) => (
                  <li key={post.id}>
                    <PostCard post={post} mine={myTeamIds.has(post.host.id)} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        // 거리순·매너순은 날짜가 뒤섞이므로 묶지 않고 글마다 날짜를 붙인다.
        <ul className="agenda">
          {items.map((post) => (
            <li key={post.id} className="agenda-day">
              <div className="agenda-head">
                <AgendaDate matchAt={post.matchAt} now={now} />
              </div>
              <PostCard post={post} mine={myTeamIds.has(post.host.id)} showDate />
            </li>
          ))}
        </ul>
      )}
      {query.isFetchNextPageError && (
        <p role="alert" className="alert">
          글을 더 불러오지 못했어요. 다시 눌러 주세요.
        </p>
      )}
      {query.hasNextPage && (
        <button
          type="button"
          className="secondary more-button"
          disabled={query.isFetchingNextPage}
          onClick={() => query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? '불러오는 중…' : '더 보기'}
        </button>
      )}
    </>
  )
}
