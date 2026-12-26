import { useState } from 'react'
import type { Post } from '../api/post'
import { durationLabel, FEE_LABELS, formatDuration, formatMatchDate, relativeDayLabel } from '../pages/postRules'
import { SKILL_LABELS } from '../pages/teamRules'

/** 상세 맨 위의 경기 정보. 모집 상태 아래에 날짜와 시간을 크게 두고, 구장·방식·비용·한마디를 한 줄씩 놓는다. */
export function PostHero({ post }: { post: Post }) {
  const [now] = useState(() => new Date())
  const relative = relativeDayLabel(post.matchAt, now)
  const open = post.status === 'OPEN'

  return (
    <section className="post-hero" aria-label="경기 정보">
      <div className="post-hero-status">
        <span className={open ? 'post-hero-chip is-open' : 'post-hero-chip'}>{open ? '모집 중' : '마감'}</span>
        {relative && <span>{relative}</span>}
        {post.requestCount !== undefined && <span>신청 {post.requestCount}팀</span>}
      </div>
      <p className="post-hero-when">
        <span>{formatMatchDate(post.matchAt)}</span>
        <strong>{formatDuration(post.matchAt, post.durationMin)}</strong>
      </p>
      <dl className="team-activity">
        <div className="team-row">
          <dt>구장</dt>
          <dd>
            {post.stadium.name}
            <span className="fact-sub">{post.stadium.address}</span>
          </dd>
        </div>
        <div className="team-row">
          <dt>방식</dt>
          <dd>
            11 vs 11 · {SKILL_LABELS[post.host.skillLevel]}
            <span className="fact-sub">{durationLabel(post.durationMin)}</span>
          </dd>
        </div>
        <div className="team-row">
          <dt>비용</dt>
          <dd>{FEE_LABELS[post.feePolicy]}</dd>
        </div>
        {post.note && (
          <div className="team-row">
            <dt>한마디</dt>
            <dd className="info-note post-hero-note">{post.note}</dd>
          </div>
        )}
      </dl>
    </section>
  )
}
