import { useState } from 'react'
import type { Post } from '../api/post'
import { durationLabel, FEE_LABELS, formatDuration, formatMatchDate, relativeDayLabel } from '../pages/postRules'

/** 상세 맨 위의 경기 정보 카드. 시각이 가장 크고, 구장은 아래 판에 둔다. */
export function PostHero({ post }: { post: Post }) {
  const [now] = useState(() => new Date())
  const [start, end] = formatDuration(post.matchAt, post.durationMin).split(' – ')
  const relative = relativeDayLabel(post.matchAt, now)
  const open = post.status === 'OPEN'

  return (
    <section className="post-hero" aria-label="경기 정보">
      <svg className="post-hero-pitch" aria-hidden="true" width="200" height="200" viewBox="0 0 200 200" fill="none">
        <circle cx="100" cy="100" r="72" />
        <circle cx="100" cy="100" r="4" fill="currentColor" />
      </svg>
      <div className="post-hero-chips">
        <span className="hero-chip hero-chip-fee">{FEE_LABELS[post.feePolicy]}</span>
        <span className="hero-chip">11:11</span>
        {!open && <span className="hero-chip hero-chip-closed">마감</span>}
      </div>
      <p className="post-hero-date">
        {formatMatchDate(post.matchAt)}
        {relative && <span className="hero-relative">{relative}</span>}
      </p>
      <p className="post-hero-time">
        <strong>{start}</strong>
        <span>– {end}</span>
      </p>
      <p className="post-hero-duration">{durationLabel(post.durationMin)} 진행</p>
      <div className="post-hero-place">
        <span className="post-hero-pin" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
            <circle cx="12" cy="9.5" r="2.5" />
          </svg>
        </span>
        <span className="post-hero-where">
          <span className="post-hero-stadium">{post.stadium.name}</span>
          <span className="post-hero-address">{post.stadium.address}</span>
        </span>
      </div>
    </section>
  )
}
