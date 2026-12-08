import { Link } from 'react-router'
import type { Post } from '../api/post'
import { usePostRequests } from '../api/request'
import { LoadError } from './LoadError'

/**
 * 우리 팀 글의 받은 신청 요약 한 줄. 신청을 고르고 답하는 일은 신청 탭에서 하므로, 여기서는 건수만 보여 주고
 * 그 글의 신청 카드로 보낸다. 취소한 신청은 주최 팀에게 의미가 없어 세지 않는다.
 */
export function ReceivedSummary({ post }: { post: Post }) {
  const query = usePostRequests(post.id, true)

  if (query.isError) {
    return <LoadError error={query.error} onRetry={() => query.refetch()} />
  }
  if (!query.data) {
    return <p className="hint">신청을 불러오는 중…</p>
  }

  const received = query.data.filter((request) => request.status !== 'CANCELED')
  const pending = received.filter((request) => request.status === 'PENDING').length
  return (
    <Link to={`/requests?post=${post.id}`} className="received-summary">
      <span className="received-summary-title">받은 신청 {received.length}건</span>
      {pending > 0 && <span className="received-summary-pending">답하지 않은 {pending}건</span>}
      <svg
        className="received-summary-arrow"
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
        <path d="M9 5l7 7-7 7" />
      </svg>
    </Link>
  )
}
