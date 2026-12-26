import { Link } from 'react-router'
import type { TeamPost } from '../api/post'
import { formatDuration, formatMatchDate, receivedSummary } from '../pages/postRules'
import { AgendaDate } from './AgendaDate'
import { Chevron } from './Chevron'

/**
 * 우리 팀 글 한 건. 왼쪽은 날짜, 오른쪽 윗부분은 시간·팀·구장이고 글 상세로 간다. 아래 줄은 신청 탭의 그 글로 간다.
 * 두 링크가 겹치지 않도록 전체를 링크로 만들지 않는다. 모집 중인지 마감인지는 묶음 머리가 말해 준다.
 */
export function MyPostCard({ post, now }: { post: TeamPost; now: Date }) {
  const received = receivedSummary(post)

  return (
    <article className="agenda-day">
      <div className="agenda-head">
        <AgendaDate matchAt={post.matchAt} now={now} />
      </div>
      <div className="agenda-body">
        <Link to={`/posts/${post.id}`} className="post-row">
          <span className="sr-only">{formatMatchDate(post.matchAt)}</span>
          <span className="post-row-top">
            <strong>{formatDuration(post.matchAt, post.durationMin)}</strong>
          </span>
          <span className="post-row-name">{post.host.name}</span>
          <span>{post.stadium.name}</span>
        </Link>
        {received.kind === 'none' ? (
          <p className="my-post-requests none">{received.title}</p>
        ) : (
          <Link to={`/requests?post=${post.id}`} className="my-post-requests">
            {received.kind === 'pending' && <span className="my-post-dot" aria-hidden="true" />}
            <span className="my-post-requests-title">{received.title}</span>
            {received.note && (
              <span className="my-post-requests-note">
                {received.kind === 'pending' ? `· ${received.note}` : received.note}
              </span>
            )}
            <Chevron />
          </Link>
        )}
      </div>
    </article>
  )
}
