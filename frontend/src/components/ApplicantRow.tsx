import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAcceptRequest, useRejectRequest, type MatchRequest } from '../api/request'
import { formatMannerScore, formatMatchTime } from '../pages/postRules'
import { STATUS_LABELS } from '../pages/requestRules'
import { SKILL_LABELS } from '../pages/teamRules'
import { AcceptedNote } from './AcceptedNote'
import { ConfirmPanel } from './ConfirmPanel'

type Decision = 'accept' | 'reject'

/**
 * 주최 팀이 받은 신청 한 건(신청한 팀 한 줄). 팀의 평판과 메시지를 보여 주고, 결정할 수 있으면 수락·거절을 둔다.
 * 수락과 거절은 모두 확인 패널로 한 번 더 묻는다.
 */
export function ApplicantRow({ request, canDecide }: { request: MatchRequest; canDecide: boolean }) {
  const { applicant } = request
  const navigate = useNavigate()
  const accept = useAcceptRequest()
  const reject = useRejectRequest()
  const [deciding, setDeciding] = useState<Decision | null>(null)

  function decide(decision: Decision) {
    accept.reset()
    reject.reset()
    setDeciding(decision)
  }

  return (
    <li className="applicant">
      <div className="applicant-head">
        <Link to={`/teams/${applicant.id}`} className="team-link">
          {applicant.name}
        </Link>
        {request.status !== 'PENDING' && (
          <span className={`request-status status-${request.status.toLowerCase()}`}>
            {STATUS_LABELS[request.status]}
          </span>
        )}
      </div>
      <p className="team-meta">
        {applicant.region} · {SKILL_LABELS[applicant.skillLevel]}
      </p>
      <p className="team-meta">
        매너 {formatMannerScore(applicant.mannerScore)} · 노쇼 {applicant.noShowCount}
      </p>
      {request.message && <p className="info-note">{request.message}</p>}
      <p className="hint">{formatMatchTime(request.createdAt)} 신청</p>
      {request.status === 'ACCEPTED' && <AcceptedNote />}

      {canDecide && request.status === 'PENDING' && deciding === null && (
        <div className="applicant-actions">
          <button type="button" className="secondary" onClick={() => decide('reject')}>
            거절
          </button>
          <button type="button" onClick={() => decide('accept')}>
            수락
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
          onConfirm={() =>
            accept.mutate(request.id, {
              onSuccess: (game) => {
                setDeciding(null)
                navigate(`/games/${game.gameId}`)
              },
            })
          }
          onCancel={() => setDeciding(null)}
        >
          경기가 확정되고 다른 신청은 거절돼요.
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
