import { useState, type ReactNode } from 'react'
import type { Post } from '../api/post'
import { durationLabel, FEE_LABELS, formatDuration, formatMatchDate, relativeDayLabel } from '../pages/postRules'
import { SKILL_LABELS } from '../pages/teamRules'

function Icon({ children, size = 22 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

/** 상세 맨 위의 경기 정보 카드. 맨 위 띠가 모집 상태를, 아래가 제목과 일시·구장·방식·메모를 알려 준다. */
export function PostHero({ post }: { post: Post }) {
  const [now] = useState(() => new Date())
  const relative = relativeDayLabel(post.matchAt, now)
  const open = post.status === 'OPEN'
  // 우리 팀 글이면 팀 이름에 노란 밑줄을 긋는다(목록과 신청 화면과 같은 표시).
  const title = post.canManage ? <span className="req-card-me">{post.host.name}</span> : post.host.name

  return (
    <section className="card post-hero" aria-label="경기 정보">
      <div className={open ? 'status-strip is-act' : 'status-strip is-wait'}>
        <span className="status-strip-label">
          <Icon size={16}>
            {open ? (
              <>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v6M12 16.5v.5" />
              </>
            ) : (
              <>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </>
            )}
          </Icon>
          {open ? '모집 중' : '마감'}
        </span>
        <span className="status-strip-notes">
          {relative && <span className="status-strip-note">{relative}</span>}
          {post.requestCount !== undefined && <span className="status-strip-note">신청 {post.requestCount}팀</span>}
        </span>
      </div>
      <div className="post-hero-body">
        <h2 className="post-hero-title">{title}가 상대를 찾아요</h2>
        <div className="post-hero-rows">
          <div className="info-row">
            <span className="info-icon" aria-hidden="true">
              <Icon>
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path d="M16 2v4M8 2v4M3 10h18" />
              </Icon>
            </span>
            <div>
              <p className="info-main">{formatMatchDate(post.matchAt)}</p>
              <p className="info-sub">
                {formatDuration(post.matchAt, post.durationMin)} · {durationLabel(post.durationMin)}
              </p>
            </div>
          </div>
          <div className="info-row">
            <span className="info-icon" aria-hidden="true">
              <Icon>
                <path d="M12 22s7-6.5 7-12a7 7 0 10-14 0c0 5.5 7 12 7 12z" />
                <circle cx="12" cy="10" r="2.5" />
              </Icon>
            </span>
            <div>
              <p className="info-main">{post.stadium.name}</p>
              <p className="info-sub">{post.stadium.address}</p>
            </div>
          </div>
          <div className="info-row">
            <span className="info-icon" aria-hidden="true">
              <Icon>
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
              </Icon>
            </span>
            <div>
              <p className="info-main">11 vs 11 · {SKILL_LABELS[post.host.skillLevel]}</p>
              <p className="info-sub">비용 {FEE_LABELS[post.feePolicy]}</p>
            </div>
          </div>
        </div>
        {post.note && <p className="info-note post-hero-note">{post.note}</p>}
      </div>
    </section>
  )
}
