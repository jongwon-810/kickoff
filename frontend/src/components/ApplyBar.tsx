import { useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Post } from '../api/post'
import { useCancelRequest, useMyPostRequests, type MatchRequest } from '../api/request'
import { useMyTeams } from '../api/team'
import { useSession } from '../api/useSession'
import { deriveApplyState } from '../pages/applyRules'
import { ApplySheet } from './ApplySheet'
import { ConfirmPanel } from './ConfirmPanel'
import { LoadError } from './LoadError'

/**
 * 모집글 상세 아래에 고정된 신청 영역. 내 상태(신청 가능·대기 중·수락됨·거절됨·로그인 전·마감·팀 없음)에 따라
 * 안내와 버튼 하나가 바뀐다. 신청 폼은 `신청하기`를 누르면 열리는 시트에 있다.
 */
export function ApplyBar({ post }: { post: Post }) {
  const status = useSession()
  const authenticated = status === 'authenticated'
  const myTeams = useMyTeams({ enabled: authenticated })
  const mine = useMyPostRequests(post.id, authenticated)

  if (authenticated) {
    const failed = myTeams.error ?? mine.error
    if (failed) {
      return (
        <div className="apply-bar">
          <LoadError
            error={failed}
            onRetry={() => {
              if (myTeams.isError) void myTeams.refetch()
              if (mine.isError) void mine.refetch()
            }}
          />
        </div>
      )
    }
    if (!myTeams.data || !mine.data) {
      return (
        <div className="apply-bar">
          <p className="hint">불러오는 중…</p>
        </div>
      )
    }
  }

  const state = deriveApplyState({
    post,
    authenticated,
    myTeams: myTeams.data ?? [],
    mine: mine.data ?? [],
  })

  switch (state.kind) {
    case 'hidden':
      return null
    case 'login':
      return (
        <Bar note="로그인한 팀장·운영진만 신청할 수 있어요.">
          <Link to="/login" state={{ from: `/posts/${post.id}` }} className="button-link primary">
            로그인하고 신청하기
          </Link>
        </Bar>
      )
    case 'closed':
      return (
        <Bar note="모집이 마감됐어요.">
          <button type="button" disabled>
            신청할 수 없어요
          </button>
        </Bar>
      )
    case 'no-team':
      return (
        <Bar note="팀을 먼저 만들어야 신청할 수 있어요.">
          <Link to="/teams/new" className="button-link primary">
            팀 만들기
          </Link>
        </Bar>
      )
    case 'members-only':
      return <Bar note="팀장이나 운영진만 신청할 수 있어요." />
    case 'can-apply':
      return <CanApply post={post} teams={state.teams} />
    case 'sent':
      return <Sent post={post} request={state.request} />
    case 'accepted':
      return (
        <Bar state="수락됨" note="경기가 확정됐어요">
          <Link
            to={state.request.gameId === null ? '/games' : `/games/${state.request.gameId}`}
            className="button-link primary"
          >
            경기 보기
          </Link>
        </Bar>
      )
    case 'rejected':
      return (
        <Bar state="거절됨" note="이 글에는 다시 신청할 수 없어요.">
          <Link to="/" className="button-link secondary">
            다른 모집글 보기
          </Link>
        </Bar>
      )
  }
}

/** 이미 낸 신청의 상태(state)가 있으면 상태·안내와 버튼을 한 줄에 놓고, 없으면 안내 아래에 버튼을 넓게 둔다. */
function Bar({ state, note, children }: { state?: string; note: string; children?: React.ReactNode }) {
  return (
    <div className={state ? 'apply-bar is-row' : 'apply-bar'} role="region" aria-label="신청">
      <p className="apply-bar-note">
        {state && <strong>{state}</strong>}
        <span>{note}</span>
      </p>
      {children}
    </div>
  )
}

function CanApply({ post, teams }: { post: Post; teams: Parameters<typeof ApplySheet>[0]['teams'] }) {
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)

  function close() {
    setOpen(false)
    opener.current?.focus()
  }

  return (
    <Bar note="주최 팀이 수락하면 경기가 확정돼요">
      <button type="button" className="primary" ref={opener} onClick={() => setOpen(true)}>
        이 경기에 신청하기
      </button>
      {open && <ApplySheet post={post} teams={teams} onClose={close} />}
    </Bar>
  )
}

function Sent({ post, request }: { post: Post; request: MatchRequest }) {
  const cancel = useCancelRequest()
  const [confirming, setConfirming] = useState(false)

  return (
    <Bar state="답 기다리는 중" note={`${request.applicant.name} 이름으로 신청`}>
      {!confirming && (
        <button type="button" className="secondary" onClick={() => setConfirming(true)}>
          신청 취소
        </button>
      )}
      {confirming && (
        <ConfirmPanel
          title={`${post.host.name}에 보낸 신청을 취소할까요?`}
          confirmLabel="신청 취소"
          tone="neutral"
          busy={cancel.isPending}
          error={cancel.error}
          onConfirm={() => cancel.mutate(request.id, { onSuccess: () => setConfirming(false) })}
          onCancel={() => setConfirming(false)}
        >
          취소해도 이 글에 다시 신청할 수 있어요.
        </ConfirmPanel>
      )}
    </Bar>
  )
}
