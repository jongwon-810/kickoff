import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Post } from '../api/post'
import { formatDuration } from '../pages/postRules'
import { MatchDateBlock } from './MatchDateBlock'

type Props = {
  post: Post
  /** 다른 화면이 이 카드로 바로 오게 하는 DOM id(예: 우리 팀 글에서 온 `?post=`). */
  id?: string
  /** 대진 줄의 두 팀. opponent가 null이면 "상대 고르는 중"(또는 closedLabel). */
  home: string
  opponent: string | null
  /** 상대가 없는 채로 끝난 경기에 쓰는 문구(기본은 "상대 고르는 중"). */
  emptyOpponent?: string
  muted?: boolean
  /** 대진 줄에서 우리 팀이 어느 쪽인지. 그쪽 이름에 노란 형광펜을 칠해 눈에 띄게 한다. */
  mine?: 'home' | 'opponent'
  /** 머리 오른쪽 위에 붙는 상태 배지 글자. */
  badge?: string
  /** 머리의 구장 아래에 노란 알약으로 붙는 짧은 요약(예: "신청 2팀"). 카드끼리 한눈에 구분하는 데 쓴다. */
  count?: string
  children?: ReactNode
}

/**
 * 신청 탭의 경기 카드. 머리(날짜 블록·대진·시각·구장)는 보여 주기만 하고, 아래는 children이다.
 * 받은 신청과 보낸 신청이 같은 모양을 쓴다.
 */
export function RequestGameCard({ id, post, home, opponent, emptyOpponent = '상대 고르는 중', muted, mine, badge, count, children }: Props) {
  const titleId = useId()
  return (
    <section id={id} className="req-card" aria-labelledby={titleId}>
      <div className="req-card-head">
        <MatchDateBlock matchAt={post.matchAt} muted={muted} />
        <span className="req-card-info">
          <span id={titleId} className="req-card-title" role="heading" aria-level={2}>
            <span className={mine === 'home' ? 'req-card-me' : undefined}>{home}</span> vs{' '}
            <span className={mine === 'opponent' ? 'req-card-me' : opponent ? undefined : 'req-card-open'}>
              {opponent ?? emptyOpponent}
            </span>
          </span>
          <span className="req-card-meta">{formatDuration(post.matchAt, post.durationMin)}</span>
          <span className="req-card-meta">{post.stadium.name}</span>
          {badge && <span className="request-status req-card-badge">{badge}</span>}
          {count && <span className="req-card-count">{count}</span>}
        </span>
      </div>
      {children}
    </section>
  )
}

/** 확정된 경기 카드 아래의 줄. 그 경기의 상세로 간다(경기 id를 모르면 경기 목록). */
export function ConfirmedBar({ gameId }: { gameId: number | null }) {
  return (
    <Link to={gameId === null ? '/games' : `/games/${gameId}`} className="req-card-confirmed">
      <span>경기 확정</span>
      <span>이 경기 보기 ›</span>
    </Link>
  )
}
