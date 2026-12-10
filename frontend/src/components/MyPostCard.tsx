import { Link } from 'react-router'
import type { TeamPost } from '../api/post'
import { durationLabel, formatDuration, formatMatchTime, receivedSummary, teamInitial } from '../pages/postRules'

/**
 * 우리 팀 글 한 건. 윗부분은 시간·팀·구장이고 글 상세로 간다. 아래 줄은 신청 탭의 그 글로 간다.
 * 두 링크가 겹치지 않도록 카드 전체를 링크로 만들지 않는다. 모집 중인지 마감인지는 묶음 머리가 말해 준다.
 */
export function MyPostCard({ post }: { post: TeamPost }) {
  const [start, end] = formatDuration(post.matchAt, post.durationMin).split(' – ')
  const date = formatMatchTime(post.matchAt).split(' ').slice(0, 2).join(' ')
  const received = receivedSummary(post)

  return (
    <article className="my-post-card post-card-simple">
      <Link to={`/posts/${post.id}`} className="my-post-main">
        <span className="post-card-top">
          <span className="post-card-time">
            <span className="post-card-date">{date}</span>
            <strong>{start}</strong>
            <span className="post-card-end">– {end}</span>
            <span className="post-card-duration">{durationLabel(post.durationMin)}</span>
          </span>
        </span>
        <span className="post-card-team">
          <span className="post-card-initial" aria-hidden="true">
            {teamInitial(post.host.name)}
          </span>
          <span className="post-card-who">
            <span className="post-card-name">{post.host.name}</span>
            <span className="post-card-sub">{post.stadium.name}</span>
          </span>
        </span>
      </Link>
      {received.kind === 'none' ? (
        <p className="my-post-requests none">{received.title}</p>
      ) : (
        <Link to={`/requests?post=${post.id}`} className="my-post-requests">
          {received.kind === 'pending' && <span className="my-post-dot" aria-hidden="true" />}
          <span className={received.kind === 'pending' ? 'my-post-requests-title urgent' : 'my-post-requests-title'}>
            {received.title}
          </span>
          {received.note && <span className="my-post-requests-note">{received.kind === 'pending' ? `· ${received.note}` : received.note}</span>}
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 5l7 7-7 7" />
          </svg>
        </Link>
      )}
    </article>
  )
}
