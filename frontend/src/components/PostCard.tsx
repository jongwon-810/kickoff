import { Link } from 'react-router'
import type { Post } from '../api/post'
import { durationLabel, formatDuration, formatMatchTime, recordChip, teamInitial } from '../pages/postRules'
import { formatDistance } from '../pages/stadiumRules'
import { SKILL_LABELS } from '../pages/teamRules'

type Props = {
  post: Post
  /** 우리 팀이 올린 글이면 이름 옆에 칩을 붙인다. */
  mine?: boolean
  /** 날짜로 묶지 않은 목록에서는 카드가 날짜를 직접 보여 준다. */
  showDate?: boolean
}

/**
 * 모집글 목록의 한 건. 시각 → 팀 → 구장 순으로만 보여 주고, 누르면 상세로 간다. 비용과 매너 점수는 상세에서 본다.
 * 노쇼나 당일 취소 기록이 있는 팀만 팀 줄 오른쪽에 경고가 붙는다(문제가 있을 때만 눈에 띄게).
 */
export function PostCard({ post, mine = false, showDate = false }: Props) {
  const { host, stadium } = post
  const [start, end] = formatDuration(post.matchAt, post.durationMin).split(' – ')
  const record = recordChip(host)

  return (
    <Link to={`/posts/${post.id}`} className="post-card post-card-simple">
      <span className="post-card-top">
        <span className="post-card-time">
          {showDate && <span className="post-card-date">{formatMatchTime(post.matchAt).split(' ').slice(0, 2).join(' ')}</span>}
          <strong>{start}</strong>
          <span className="post-card-end">– {end}</span>
          <span className="post-card-duration">{durationLabel(post.durationMin)}</span>
        </span>
      </span>

      <span className="post-card-team">
        <span className="post-card-initial" aria-hidden="true">
          {teamInitial(host.name)}
        </span>
        <span className="post-card-who">
          <span className="post-card-name">
            {host.name}
            {mine && <span className="post-card-mine">우리 팀</span>}
          </span>
          <span className="post-card-sub">
            {host.region} · {SKILL_LABELS[host.skillLevel]}
          </span>
        </span>
        {record.warn && (
          <span className="record-chip post-card-record" data-warn="true">
            {record.text}
          </span>
        )}
      </span>

      <span className="post-card-place">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
          <circle cx="12" cy="9.5" r="2.5" />
        </svg>
        <span className="post-card-stadium">{stadium.name}</span>
        {post.distanceMeters !== undefined && (
          <span className="post-card-distance">{formatDistance(post.distanceMeters)}</span>
        )}
      </span>
    </Link>
  )
}
