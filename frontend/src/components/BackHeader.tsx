import type { ReactNode } from 'react'
import { Link } from 'react-router'

/** 화면 왼쪽 위의 뒤로 가기. action이 있으면 오른쪽 끝에 둔다(`⋯` 메뉴). 본문에 따로 큰 제목이 없으면 heading을 켜서 title을 h1로 만든다. */
export function BackHeader({
  to,
  label,
  title,
  heading = false,
  action,
}: {
  to: string
  label: string
  title?: string
  heading?: boolean
  action?: ReactNode
}) {
  return (
    <header className={title ? 'back-header has-title' : 'back-header'}>
      <Link to={to} className="close-link" aria-label={label}>
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </Link>
      {title && (heading ? <h1 className="back-header-title">{title}</h1> : <span className="back-header-title">{title}</span>)}
      {action && <div className="back-header-action">{action}</div>}
    </header>
  )
}
