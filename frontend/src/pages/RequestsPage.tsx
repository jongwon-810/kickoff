import { useState } from 'react'
import { Link } from 'react-router'
import { ConfirmPanel } from '../components/ConfirmPanel'
import { LoadError } from '../components/LoadError'
import { PageHeader } from '../components/PageHeader'
import { REQUEST_PAGE_SIZE, useCancelRequest, useTeamRequests, type MatchRequest } from '../api/request'
import { useMyTeams, type MyTeam } from '../api/team'
import { formatMatchRange } from './postRules'
import { isManager, STATUS_LABELS } from './requestRules'

/** 우리 팀이 보낸 신청과 결과. 팀장·운영진인 팀만 보이고, 팀이 여러 개면 팀별로 나눠 보여 준다. */
export function RequestsPage() {
  const myTeams = useMyTeams()

  let body
  if (myTeams.isError) {
    body = <LoadError error={myTeams.error} onRetry={() => myTeams.refetch()} />
  } else if (!myTeams.data) {
    body = <p>불러오는 중…</p>
  } else {
    const teams = myTeams.data.filter(isManager)
    if (teams.length === 0) {
      body =
        myTeams.data.length === 0 ? (
          <>
            <p>팀을 만들면 다른 팀의 모집글에 신청할 수 있어요.</p>
            <Link to="/teams/new" className="button-link">
              팀 만들기
            </Link>
          </>
        ) : (
          <p>팀장이나 운영진만 신청을 보낼 수 있어요.</p>
        )
    } else {
      body = (
        teams.map((team) => <TeamRequests key={team.id} team={team} />)
      )
    }
  }

  return (
    <>
      <PageHeader title="보낸 신청" />
      <div className="page-body requests-page">{body}</div>
    </>
  )
}

function TeamRequests({ team }: { team: MyTeam }) {
  const query = useTeamRequests(team.id)

  return (
    <section className="team-section" aria-labelledby={`team-${team.id}-title`}>
      <h2 id={`team-${team.id}-title`}>{team.name}</h2>
      {query.isError ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : !query.data ? (
        <p>불러오는 중…</p>
      ) : query.data.items.length === 0 ? (
        <p>보낸 신청이 없어요. 모집 탭에서 마음에 드는 글을 찾아 신청해 보세요.</p>
      ) : (
        <>
          <ul className="request-list">
            {query.data.items.map((request) => (
              <SentRequest key={request.id} request={request} />
            ))}
          </ul>
          {query.data.totalElements > REQUEST_PAGE_SIZE && (
            <p className="hint">최근 {REQUEST_PAGE_SIZE}건만 보여요.</p>
          )}
        </>
      )}
    </section>
  )
}

/** 보낸 신청 한 건. 글로 가는 링크와 상태, 대기 중이면 취소. */
function SentRequest({ request }: { request: MatchRequest }) {
  const { post } = request
  const cancel = useCancelRequest()
  const [confirming, setConfirming] = useState(false)

  return (
    <li className="request-item">
      <div className="request-head">
        <Link to={`/posts/${post.id}`} className="team-link">
          {post.host.name}
        </Link>
        <span className={`request-status status-${request.status.toLowerCase()}`}>
          {STATUS_LABELS[request.status]}
        </span>
      </div>
      <p className="team-meta">{formatMatchRange(post.matchAt, post.durationMin)}</p>
      <p className="team-meta">{post.stadium.name}</p>
      {request.message && <p className="info-note">{request.message}</p>}
      {request.status === 'ACCEPTED' && <p role="status">경기가 확정됐어요.</p>}
      {request.status === 'PENDING' && !confirming && (
        <button type="button" className="secondary small" onClick={() => setConfirming(true)}>
          신청 취소
        </button>
      )}
      {confirming && (
        <ConfirmPanel
          title={`${post.host.name}에 보낸 신청을 취소할까요?`}
          confirmLabel="신청 취소"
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
