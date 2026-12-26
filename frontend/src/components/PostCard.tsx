import { Link } from 'react-router'
import type { Post } from '../api/post'
import { formatDuration, formatMatchTime, recordWarning } from '../pages/postRules'
import { formatDistance } from '../pages/stadiumRules'
import { SKILL_LABELS } from '../pages/teamRules'

type Props = {
  post: Post
  /** 우리 팀이 올린 글이면 이름 옆에 칩을 붙인다. */
  mine?: boolean
  /** 날짜 머리가 없는 목록에서는 링크가 날짜를 함께 읽어 준다(눈에는 왼쪽 날짜 칸이 보인다). */
  showDate?: boolean
}

/**
 * 모집글 일정표의 한 건. 시각 → 팀 → 구장 순으로 보여 주고, 누르면 상세로 간다. 경기 방식과 비용은 상세에서 본다.
 * 매너 점수는 평가가 있을 때만, 노쇼·당일 취소는 기록이 있을 때만 나온다.
 */
export function PostCard({ post, mine = false, showDate = false }: Props) {
  const { host, stadium } = post
  const warning = recordWarning(host)
  const meta = [SKILL_LABELS[host.skillLevel], host.mannerScore === null ? null : `매너 ${host.mannerScore.toFixed(1)}`]

  return (
    <Link to={`/posts/${post.id}`} className="post-row">
      {showDate && <span className="sr-only">{formatMatchTime(post.matchAt).split(' ').slice(0, 2).join(' ')}</span>}
      <span className="post-row-top">
        <strong>{formatDuration(post.matchAt, post.durationMin)}</strong>
        {post.distanceMeters !== undefined && <span>{formatDistance(post.distanceMeters)}</span>}
      </span>
      <span className="post-row-team">
        <span className="post-row-name">{host.name}</span>
        <span className="post-row-meta">{meta.filter(Boolean).join(' · ')}</span>
        {mine && <span className="post-card-mine">우리 팀</span>}
      </span>
      <span className="post-row-stadium">{stadium.name}</span>
      {warning && <span className="post-row-warning">{warning}</span>}
    </Link>
  )
}
