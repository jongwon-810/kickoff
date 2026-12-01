import { Link } from 'react-router'

/** 하단 메뉴가 없는 화면의 왼쪽 위 뒤로 가기. */
export function BackHeader({ to, label }: { to: string; label: string }) {
  return (
    <header className="back-header">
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
    </header>
  )
}
