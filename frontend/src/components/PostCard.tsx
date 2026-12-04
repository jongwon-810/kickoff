import { Link } from 'react-router'
import type { Post } from '../api/post'
import { FEE_LABELS, formatMannerScore, formatMatchRange } from '../pages/postRules'
import { formatDistance } from '../pages/stadiumRules'
import { SKILL_LABELS } from '../pages/teamRules'

/** 모집글 목록의 한 건. 누르면 상세로 간다. */
export function PostCard({ post }: { post: Post }) {
  const { host, stadium } = post
  return (
    <Link to={`/posts/${post.id}`} className="post-card">
      <span className="post-card-team">
        <span className="post-card-name">{host.name}</span>
        <span className="post-card-fee">{FEE_LABELS[post.feePolicy]}</span>
      </span>
      <span className="post-card-sub">
        {host.region} · {SKILL_LABELS[host.skillLevel]} · 11:11
      </span>
      <span className="post-card-sub">
        매너 {formatMannerScore(host.mannerScore)} · 노쇼 {host.noShowCount} · 당일 취소 {host.lateCancelCount}
      </span>
      <span className="post-card-time">{formatMatchRange(post.matchAt, post.durationMin)}</span>
      <span className="post-card-sub">
        {stadium.name}
        {post.distanceMeters !== undefined && ` · ${formatDistance(post.distanceMeters)}`}
      </span>
    </Link>
  )
}
