import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import type { PostHost } from '../api/post'
import { useAcceptRequest, useRejectRequest, type MatchRequest } from '../api/request'
import { formatMannerScore, formatMatchWhen } from '../pages/postRules'
import { STATUS_LABELS } from '../pages/requestRules'
import { SKILL_LABELS } from '../pages/teamRules'
import { AcceptedNote } from './AcceptedNote'
import { ConfirmPanel } from './ConfirmPanel'
import { TeamPopupButton } from './TeamPopupButton'

type Decision = 'accept' | 'reject'

/**
 * 신청 한 건에 대한 수락·거절 결정. 어느 버튼이든 확인 팝업으로 한 번 더 묻고,
 * 수락하면 경기 화면으로, 거절하면 목록에서 사라진다. 팝업(popup)은 카드 어디에 두어도 화면 가운데에 뜬다.
 */
function useDecision(request: MatchRequest): { decide: (decision: Decision, trigger: HTMLElement) => void; popup: ReactNode } {
  const { applicant, post } = request
  const navigate = useNavigate()
  const accept = useAcceptRequest()
  const reject = useRejectRequest()
  const [deciding, setDeciding] = useState<Decision | null>(null)
  // 팝업을 닫으면 눌렀던 버튼으로 초점이 돌아온다.
  const trigger = useRef<HTMLElement | null>(null)

  function decide(decision: Decision, from: HTMLElement) {
    accept.reset()
    reject.reset()
    trigger.current = from
    setDeciding(decision)
  }

  function close() {
    setDeciding(null)
    trigger.current?.focus()
  }

  const summary = (
    <>
      {formatMatchWhen(post.matchAt, post.durationMin)}
      <br />
      {post.stadium.name}
    </>
  )

  const popup =
    deciding === 'accept' ? (
      <ConfirmPanel
        title={`${applicant.name}의 신청을 수락할까요?`}
        confirmLabel="수락"
        tone="primary"
        busy={accept.isPending}
        error={accept.error}
        summary={summary}
        onConfirm={() =>
          accept.mutate(request.id, {
            onSuccess: (game) => {
              setDeciding(null)
              navigate(`/games/${game.gameId}`)
            },
          })
        }
        onCancel={close}
      >
        경기가 확정되고 다른 신청은 거절돼요.
      </ConfirmPanel>
    ) : deciding === 'reject' ? (
      <ConfirmPanel
        title={`${applicant.name}의 신청을 거절할까요?`}
        confirmLabel="거절"
        tone="neutral"
        busy={reject.isPending}
        error={reject.error}
        summary={summary}
        onConfirm={() => reject.mutate(request.id, { onSuccess: () => setDeciding(null) })}
        onCancel={close}
      >
        거절한 팀은 이 글에 다시 신청할 수 없어요.
      </ConfirmPanel>
    ) : null

  return { decide, popup }
}

/** "매너 3.4". 노쇼가 한 번이라도 있을 때만 "· 노쇼 1"을 경고색으로 덧붙인다. */
function Reputation({ team }: { team: Pick<PostHost, 'mannerScore' | 'noShowCount'> }) {
  return (
    <>
      매너 <b>{formatMannerScore(team.mannerScore)}</b>
      {team.noShowCount >= 1 && (
        <>
          {' '}
          · 노쇼 <b className="stat-danger">{team.noShowCount}</b>
        </>
      )}
    </>
  )
}

/**
 * 신청한 팀 한 줄(한 팀만 신청했어도 같다). 이름을 누르면 팀 정보 팝업이 열리고,
 * 결정할 수 있으면 오른쪽에 거절·수락을 둔다.
 */
export function ApplicantRow({ request, canDecide }: { request: MatchRequest; canDecide: boolean }) {
  const { applicant } = request
  const { decide, popup } = useDecision(request)

  return (
    <li className="applicant">
      <div className="applicant-top">
        <div className="applicant-id">
          <TeamPopupButton team={applicant} className="applicant-name">
            {applicant.name}
          </TeamPopupButton>
          <p className="applicant-rep">
            {SKILL_LABELS[applicant.skillLevel]} · <Reputation team={applicant} />
          </p>
          {request.message && <p className="applicant-message">{request.message}</p>}
          {request.status !== 'PENDING' && (
            <span className={`request-status status-${request.status.toLowerCase()}`}>
              {STATUS_LABELS[request.status]}
            </span>
          )}
          {request.status === 'ACCEPTED' && <AcceptedNote gameId={request.gameId} />}
        </div>
        {canDecide && request.status === 'PENDING' && (
          <div className="applicant-actions">
            <button type="button" className="req-decline small" onClick={(event) => decide('reject', event.currentTarget)}>
              거절
            </button>
            <button type="button" className="primary small" onClick={(event) => decide('accept', event.currentTarget)}>
              수락
            </button>
          </div>
        )}
      </div>
      {popup}
    </li>
  )
}
