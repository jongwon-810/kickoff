import type { ReactNode } from 'react'

/** 비어 있거나 권한이 없을 때의 안내. picture면 빈 축구장 그림을 붙인다. */
export function StateCard({
  title,
  picture,
  action,
  children,
}: {
  title: string
  picture?: boolean
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="state-card">
      {picture && (
        <svg className="state-picture" viewBox="0 0 120 80" aria-hidden="true">
          <rect x="4" y="4" width="112" height="72" rx="8" fill="none" stroke="currentColor" strokeWidth="2" />
          <line x1="60" y1="4" x2="60" y2="76" stroke="currentColor" strokeWidth="2" />
          <circle cx="60" cy="40" r="12" fill="none" stroke="currentColor" strokeWidth="2" />
          <rect x="4" y="26" width="16" height="28" fill="none" stroke="currentColor" strokeWidth="2" />
          <rect x="100" y="26" width="16" height="28" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      )}
      <h2 className="state-title">{title}</h2>
      <p className="state-body">{children}</p>
      {action}
    </div>
  )
}

/** 불러오는 동안 카드 모양 회색 뼈대. 깜빡임은 모션 줄이기 설정에서 멈춘다. */
export function Skeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="req-skeleton">
      <div className="skeleton-card" />
      <div className="skeleton-card" />
    </div>
  )
}
