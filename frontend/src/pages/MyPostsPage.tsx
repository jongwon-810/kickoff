import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { TEAM_POST_PAGE_SIZE, type TeamPost } from '../api/post'
import type { Paged } from '../api/stadium'
import type { MyTeam } from '../api/team'
import { LoadError } from '../components/LoadError'
import { MyPostCard } from '../components/MyPostCard'
import { PostsHeader } from '../components/PostsHeader'
import { PostTabs } from '../components/PostTabs'
import { Skeleton, StateCard } from '../components/StateCard'
import { groupMyPosts } from './postRules'
import { useManagedTeamPosts } from './useManagedTeamPosts'

type TeamQuery = {
  data?: Paged<TeamPost>
  error: Error | null
  isError: boolean
  refetch: () => unknown
}

/**
 * 우리 팀이 올린 글. 팀장·운영진인 팀의 글을 한 목록에 모아 모집 중과 마감으로 나눠 보여 주고,
 * 글마다 받은 신청 수와 신청 탭으로 가는 길을 둔다. 한 팀을 불러오지 못해도 나머지 팀의 글은 보인다.
 */
export function MyPostsPage() {
  const { myTeams, teams, posts, pending } = useManagedTeamPosts()

  let body: ReactNode
  if (myTeams.isError) {
    body = <LoadError error={myTeams.error} onRetry={() => myTeams.refetch()} />
  } else if (!myTeams.data) {
    body = <Skeleton label="글을 불러오는 중" />
  } else if (myTeams.data.length === 0) {
    body = (
      <StateCard title="팀을 만들면 글을 올릴 수 있어요" action={<Link to="/teams/new" className="button-link primary">팀 만들기</Link>}>
        팀을 만들고 경기 상대를 모집해 보세요.
      </StateCard>
    )
  } else if (teams.length === 0) {
    body = (
      <StateCard title="글은 팀장과 운영진이 올려요" action={<Link to="/" className="button-link secondary">전체 모집글 보기</Link>}>
        팀원은 글을 올릴 수 없어요. 다른 팀의 모집글에서 경기를 찾아보세요.
      </StateCard>
    )
  } else {
    body = <PostGroups teams={teams} queries={posts} />
  }

  return (
    <>
      <PostsHeader />
      <div className="page-body post-page">
        <PostTabs current="mine" showMine pending={pending} />
        {body}
      </div>
    </>
  )
}

function PostGroups({ teams, queries }: { teams: MyTeam[]; queries: TeamQuery[] }) {
  const failed = queries.flatMap((query, index) => (query.isError ? [{ team: teams[index], query }] : []))
  const loaded = queries.filter((query) => query.data)
  const loading = queries.length > loaded.length + failed.length
  const items = loaded.flatMap((query) => query.data!.items)
  const truncated = loaded.some((query) => query.data!.totalElements > TEAM_POST_PAGE_SIZE)
  const { open, closed } = groupMyPosts(items)

  if (loading && items.length === 0 && failed.length === 0) {
    return <Skeleton label="글을 불러오는 중" />
  }
  return (
    <>
      {failed.map(({ team, query }) => (
        <div key={team.id} role="alert" className="req-error">
          <p className="req-error-title">
            {teams.length > 1 ? `${team.name}의 글을 불러오지 못했어요` : '글을 불러오지 못했어요'}
          </p>
          <p className="hint">{query.error?.message}</p>
          <button type="button" className="secondary small" onClick={() => query.refetch()}>
            다시 시도
          </button>
        </div>
      ))}
      {!loading && failed.length === 0 && items.length === 0 && (
        <StateCard
          title="올린 글이 없어요"
          picture
          action={
            <Link to="/posts/new" className="button-link primary">
              글쓰기
            </Link>
          }
        >
          모집글을 올리면 받은 신청을 여기서 한눈에 볼 수 있어요.
        </StateCard>
      )}
      <Group title="모집 중" posts={open} />
      <Group title="마감" posts={closed} collapsible />
      {truncated && <p className="hint">최근 {TEAM_POST_PAGE_SIZE}건만 보여요.</p>}
    </>
  )
}

/** 글 묶음. collapsible이면 처음에는 접혀 있고, 머리를 누르면 펼쳐진다(지난 글이 위쪽을 밀어내지 않게). */
function Group({ title, posts, collapsible = false }: { title: string; posts: TeamPost[]; collapsible?: boolean }) {
  const [expanded, setExpanded] = useState(!collapsible)
  const [now] = useState(() => new Date())
  const listId = useId()
  if (posts.length === 0) return null
  return (
    <section className="post-group">
      <h2 className="post-group-head">
        {collapsible ? (
          <button
            type="button"
            className="post-group-toggle"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => setExpanded(!expanded)}
          >
            <span className="post-group-date">{title}</span>
            <span className="post-group-count">{posts.length}개</span>
            <svg
              className="post-group-chevron"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        ) : (
          <>
            <span className="post-group-date">{title}</span>
            <span className="post-group-count">{posts.length}개</span>
          </>
        )}
      </h2>
      {expanded && (
        <ul id={listId} className="agenda">
          {posts.map((post) => (
            <li key={post.id}>
              <MyPostCard post={post} now={now} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
