import { useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'
import type { Post } from '../api/post'
import { useApply, useCancelRequest, useMyPostRequests, type MatchRequest } from '../api/request'
import { useMyTeams, type MyTeam } from '../api/team'
import { useSession } from '../api/useSession'
import { isManager, MESSAGE_MAX, messageError, STATUS_LABELS } from '../pages/requestRules'
import { AcceptedNote } from './AcceptedNote'
import { ConfirmPanel } from './ConfirmPanel'
import { LoadError } from './LoadError'

/**
 * 모집글 상세의 신청 영역. 팀장·운영진이 팀으로 신청하고, 낸 신청의 상태를 보고, 대기 중인 신청을 취소한다.
 * 글이 마감됐으면 낸 신청의 결과만 보여 준다.
 */
export function PostApply({ post }: { post: Post }) {
  const status = useSession()
  if (status !== 'authenticated') {
    return post.status === 'OPEN' ? <LoginPrompt postId={post.id} /> : null
  }
  return <ApplyForTeams post={post} />
}

function LoginPrompt({ postId }: { postId: number }) {
  return (
    <section className="team-section" aria-labelledby="apply-title">
      <h2 id="apply-title">신청</h2>
      <p>로그인한 팀장·운영진만 신청할 수 있어요.</p>
      <Link to="/login" state={{ from: `/posts/${postId}` }} className="button-link">
        로그인
      </Link>
    </section>
  )
}

function ApplyForTeams({ post }: { post: Post }) {
  const open = post.status === 'OPEN'
  const myTeams = useMyTeams()
  const mine = useMyPostRequests(post.id, true)

  const failed = myTeams.error ?? mine.error
  if (failed) {
    return (
      <LoadError
        error={failed}
        onRetry={() => {
          if (myTeams.isError) void myTeams.refetch()
          if (mine.isError) void mine.refetch()
        }}
      />
    )
  }
  if (!myTeams.data || !mine.data) {
    return <p>불러오는 중…</p>
  }

  // 주최 팀은 자기 글에 신청할 수 없다. 팀장·운영진인 다른 팀으로는 신청할 수 있다.
  const candidates = myTeams.data.filter((team) => isManager(team) && team.id !== post.host.id)
  const sent = mine.data.filter((request) => request.status !== 'CANCELED')
  const sentTeamIds = new Set(sent.map((request) => request.applicant.id))
  // 취소한 신청은 같은 글에 다시 낼 수 있다. 거절·수락된 팀은 다시 낼 수 없다.
  const available = candidates.filter((team) => !sentTeamIds.has(team.id))

  if (!open && sent.length === 0) {
    return null
  }
  if (candidates.length === 0 && sent.length === 0) {
    // 이 글을 올린 팀의 운영진은 아래 받은 신청에서 일한다.
    if (post.canManage) {
      return null
    }
    return <NoTeam hasTeams={myTeams.data.length > 0} />
  }

  return (
    <>
      {open && available.length > 0 && (
        <section className="team-section req-box" aria-labelledby="apply-title">
          <h2 id="apply-title">이 경기에 신청하기</h2>
          <ApplyForm postId={post.id} teams={available} />
        </section>
      )}
      {sent.length > 0 && (
        <section className="team-section req-box" aria-labelledby="sent-title">
          <h2 id="sent-title">이미 보낸 신청</h2>
          <ul className="request-list">
            {sent.map((request) => (
              <SentRequest key={request.id} request={request} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function NoTeam({ hasTeams }: { hasTeams: boolean }) {
  return (
    <section className="team-section" aria-labelledby="apply-title">
      <h2 id="apply-title">신청</h2>
      {hasTeams ? (
        <p>팀장이나 운영진만 신청할 수 있어요.</p>
      ) : (
        <>
          <p>팀을 먼저 만들어 주세요.</p>
          <Link to="/teams/new" className="button-link">
            팀 만들기
          </Link>
        </>
      )}
    </section>
  )
}

/** 내가 낸 신청 한 건. 대기 중이면 취소할 수 있다. */
function SentRequest({ request }: { request: MatchRequest }) {
  const cancel = useCancelRequest()
  const [confirming, setConfirming] = useState(false)

  return (
    <li className="request-item">
      <div className="request-head">
        <strong>{request.applicant.name}</strong>
        <span className={`request-status status-${request.status.toLowerCase()}`}>
          {STATUS_LABELS[request.status]}
        </span>
      </div>
      {request.message && <p className="info-note">{request.message}</p>}
      {request.status === 'ACCEPTED' && <AcceptedNote gameId={request.gameId} />}
      {request.status === 'REJECTED' && <p className="hint">이 글에는 다시 신청할 수 없어요.</p>}
      {request.status === 'PENDING' && !confirming && (
        <button type="button" className="secondary small" onClick={() => setConfirming(true)}>
          신청 취소
        </button>
      )}
      {confirming && (
        <ConfirmPanel
          title={`${request.post.host.name}에 보낸 신청을 취소할까요?`}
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
    </li>
  )
}

function ApplyForm({ postId, teams }: { postId: number; teams: MyTeam[] }) {
  const apply = useApply(postId)
  const [teamId, setTeamId] = useState<number | null>(teams.length === 1 ? teams[0].id : null)
  const [message, setMessage] = useState('')
  const [teamProblem, setTeamProblem] = useState<string>()
  const problem = messageError(message)

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    apply.reset()
    if (teamId === null) {
      setTeamProblem('신청할 팀을 골라 주세요.')
      return
    }
    if (problem) return
    apply.mutate({ applicantTeamId: teamId, message: message.trim() || null })
  }

  return (
    <form className="form apply-form" noValidate onSubmit={handleSubmit}>
      {teams.length === 1 ? (
        <div className="field">
          <span className="field-label">신청 팀</span>
          <p className="field-value">{teams[0].name}</p>
        </div>
      ) : (
        <div className="field">
          <label htmlFor="apply-team">신청 팀</label>
          <select
            id="apply-team"
            value={teamId ?? ''}
            aria-invalid={teamProblem ? true : undefined}
            onChange={(event) => {
              setTeamId(event.target.value ? Number(event.target.value) : null)
              setTeamProblem(undefined)
            }}
          >
            <option value="">선택해 주세요</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
          {teamProblem && <p className="alert">{teamProblem}</p>}
        </div>
      )}
      <div className="field">
        <label htmlFor="apply-message">메시지 (선택)</label>
        <textarea
          id="apply-message"
          rows={3}
          value={message}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? 'apply-message-error' : undefined}
          placeholder="인사나 하고 싶은 말을 적어 보세요."
          onChange={(event) => setMessage(event.target.value)}
        />
        <p className="hint">
          {message.trim().length}/{MESSAGE_MAX}
        </p>
        {problem && (
          <p id="apply-message-error" className="alert">
            {problem}
          </p>
        )}
      </div>
      {apply.error && (
        <p role="alert" className="alert">
          {apply.error.message}
        </p>
      )}
      <button type="submit" className="primary apply-submit" disabled={apply.isPending}>
        신청하기
      </button>
    </form>
  )
}
