import type { ReactNode } from 'react'
import { Link } from 'react-router'

/** 로그인·가입의 머리말: 홈으로 나가는 닫기와 큰 제목. 이 화면들에는 하단 메뉴가 없다. */
export function AuthHeader({ children }: { children: ReactNode }) {
  return (
    <header className="auth-header">
      <Link to="/" className="close-link" aria-label="닫기">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </Link>
      <h1>{children}</h1>
    </header>
  )
}
