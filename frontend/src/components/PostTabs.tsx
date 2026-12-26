import { Link } from 'react-router'

type Props = {
  current: 'all' | 'mine'
  /** 우리 팀 글 탭을 보여 줄지(로그인했고 팀장·운영진인 팀이 있을 때). */
  showMine: boolean
  /** 우리 팀 글에서 답하지 않은 신청의 총 건수. 0이면 숫자를 붙이지 않는다. */
  pending: number
}

/** 모집 탭 위쪽의 `모집 중 / 우리 팀 글` 전환. 우리 팀 글에는 답하지 않은 신청 수를 붙인다. */
export function PostTabs({ current, showMine, pending }: Props) {
  if (!showMine) return null
  return (
    <nav className="post-tabs" aria-label="모집글 보기">
      <Link to="/" aria-current={current === 'all' ? 'page' : undefined}>
        모집 중
      </Link>
      <Link
        to="/posts/mine"
        aria-current={current === 'mine' ? 'page' : undefined}
        aria-label={pending > 0 ? `우리 팀 글, 답하지 않은 신청 ${pending}건` : undefined}
      >
        우리 팀 글
        {pending > 0 && <span className="count-badge">{pending}</span>}
      </Link>
    </nav>
  )
}
