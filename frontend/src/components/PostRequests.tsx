import { useState } from 'react'
import { Link } from 'react-router'
import type { Post } from '../api/post'
import {
  useAcceptRequest,
  usePostRequests,
  useRejectRequest,
  type MatchRequest,
} from '../api/request'
import { useMyTeams } from '../api/team'
import { formatMannerScore, formatMatchTime } from '../pages/postRules'
import { STATUS_LABELS } from '../pages/requestRules'
import { SKILL_LABELS } from '../pages/teamRules'
import { ConfirmPanel } from './ConfirmPanel'
import { LoadError } from './LoadError'

/**
 * 주최 팀의 팀장·운영진이 글 상세에서 보는 받은 신청. 팀장은 수락·거절하고, 운영진은 보기만 한다.
 * 취소한 신청은 주최 팀에게 의미가 없어 보이지 않는다.
 */
export function PostRequests({ post }: { post: Post }) {
  const query = usePostRequests(post.id, true)
  const myTeams = useMyTeams()
  const isLeader = myTeams.data?.some((team) => team.id === post.host.id && team.role === 'LEADER') ?? false
  const open = post.status === 'OPEN'

  if (query.isError) {
    return <LoadError error={query.error} onRetry={() => query.refetch()} />
  }
  if (!query.data) {
    return <p>신청을 불러오는 중…</p>
  }

  const requests = query.data.filter((request) => request.status !== 'CANCELED')
  return (
    <section className="team-section" aria-labelledby="received-title">
      <h2 id="received-title">받은 신청 {requests.length}건</h2>
      {requests.length === 0 ? (
        <p>{open ? '아직 신청한 팀이 없어요.' : '받은 신청이 없었어요.'}</p>
      ) : (
        <ul className="request-list">
          {requests.map((request) => (
            <ReceivedRequest key={request.id} request={request} canDecide={isLeader && open} />
          ))}
        </ul>
      )}
      {open && !isLeader && myTeams.data && requests.some((request) => request.status === 'PENDING') && (
        <p className="hint">수락과 거절은 팀장만 할 수 있어요.</p>
      )}
    </section>
  )
}

type Decision = 'accept' | 'reject'

function ReceivedRequest({ request, canDecide }: { request: MatchRequest; canDecide: boolean }) {
  const { applicant } = request
  const accept = useAcceptRequest()
  const reject = useRejectRequest()
  const [deciding, setDeciding] = useState<Decision | null>(null)

  function decide(decision: Decision) {
    accept.reset()
    reject.reset()
    setDeciding(decision)
  }

  return (
    <li className="request-item">
      <div className="request-head">
        <Link to={`/teams/${applicant.id}`} className="team-link">
          {applicant.name}
        </Link>
        <span className={`request-status status-${request.status.toLowerCase()}`}>
          {STATUS_LABELS[request.status]}
        </span>
      </div>
      <p className="team-meta">
        {applicant.region} · {SKILL_LABELS[applicant.skillLevel]}
      </p>
      <p className="team-meta">
        매너 {formatMannerScore(applicant.mannerScore)}
        {applicant.reviewCount > 0 && ` (${applicant.reviewCount}건)`} · 노쇼 {applicant.noShowCount} · 당일 취소{' '}
        {applicant.lateCancelCount}
      </p>
      {request.message && <p className="info-note">{request.message}</p>}
      <p className="hint">{formatMatchTime(request.createdAt)} 신청</p>
      {request.status === 'ACCEPTED' && <p role="status">경기가 확정됐어요.</p>}

      {canDecide && request.status === 'PENDING' && deciding === null && (
        <div className="manage-row">
          <button type="button" onClick={() => decide('accept')}>
            수락
          </button>
          <button type="button" className="secondary" onClick={() => decide('reject')}>
            거절
          </button>
        </div>
      )}
      {deciding === 'accept' && (
        <ConfirmPanel
          title={`${applicant.name}의 신청을 수락할까요?`}
          confirmLabel="수락"
          tone="primary"
          busy={accept.isPending}
          error={accept.error}
          onConfirm={() => accept.mutate(request.id, { onSuccess: () => setDeciding(null) })}
          onCancel={() => setDeciding(null)}
        >
          수락하면 경기가 확정되고 모집이 마감돼요. 다른 대기 신청은 모두 거절돼요.
        </ConfirmPanel>
      )}
      {deciding === 'reject' && (
        <ConfirmPanel
          title={`${applicant.name}의 신청을 거절할까요?`}
          confirmLabel="거절"
          busy={reject.isPending}
          error={reject.error}
          onConfirm={() => reject.mutate(request.id, { onSuccess: () => setDeciding(null) })}
          onCancel={() => setDeciding(null)}
        >
          거절한 팀은 이 글에 다시 신청할 수 없어요.
        </ConfirmPanel>
      )}
    </li>
  )
}
