import { Link } from 'react-router'
import { PageHeader } from './PageHeader'

/** 모집 탭 위쪽의 제목과 글쓰기 버튼. 전체 목록과 우리 팀 글 목록이 같이 쓴다. */
export function PostsHeader() {
  return (
    <div className="home-head">
      <PageHeader title="모집글" />
      <Link to="/posts/new" className="write-button" aria-label="글쓰기">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </Link>
    </div>
  )
}
