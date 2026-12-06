import { useState } from 'react'
import { Link } from 'react-router'
import { AcceptedNote } from '../components/AcceptedNote'
import { ApplicantRow } from '../components/ApplicantRow'
import { ConfirmPanel } from '../components/ConfirmPanel'
import { LoadError } from '../components/LoadError'
import { PageHeader } from '../components/PageHeader'
import {
  REQUEST_PAGE_SIZE,
  useCancelRequest,
  useReceivedRequests,
  useTeamRequests,
  type MatchRequest,
} from '../api/request'
import { useMyTeams, type MyTeam } from '../api/team'
import { formatMatchRange } from './postRules'
import { groupByPost, isManager, STATUS_LABELS } from './requestRules'

/**
 * 우리 팀이 받은 신청과 보낸 신청. 팀장·운영진인 팀만 보이고, 팀이 여러 개면 위의 칩으로 팀을 고른다.
 * 받은 신청은 처리할 일이라 처음 탭으로 두고 같은 경기에 온 신청을 묶어 나란히 보여 준다. 취소한 신청은 숨긴다.
 */
export function RequestsPage() {
  const myTeams = useMyTeams()
  const [selectedId, setSelectedId] = useState<number | null>(null)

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
      const team = teams.find((candidate) => candidate.id === selectedId) ?? teams[0]
      body = (
        <>
          {teams.length > 1 && (
            <div className="team-chips" role="group" aria-label="팀 선택">
              {teams.map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  className="chip"
                  aria-pressed={candidate.id === team.id}
                  onClick={() => setSelectedId(candidate.id)}
                >
                  {candidate.name}
                </button>
              ))}
            </div>
          )}
          <TeamRequests key={team.id} team={team} />
        </>
      )
    }
  }

  return (
    <>
      <PageHeader title="신청" />
      <div className="page-body requests-page">{body}</div>
    </>
  )
}

type Tab = 'received' | 'sent'

function TeamRequests({ team }: { team: MyTeam }) {
  const received = useReceivedRequests(team.id)
  const sent = useTeamRequests(team.id)
  const [tab, setTab] = useState<Tab>('received')
  // 탭 이름에 붙는 숫자는 아직 답하지 않은 신청이다.
  const waiting = received.data?.items.filter((request) => request.status === 'PENDING').length ?? 0

  return (
    <>
      <div className="segmented" role="tablist" aria-label="신청 종류">
        <button
          type="button"
          role="tab"
          id="tab-received"
          aria-label={waiting > 0 ? `받은 신청, 답하지 않은 신청 ${waiting}건` : undefined}
          aria-selected={tab === 'received'}
          aria-controls="panel-requests"
          onClick={() => setTab('received')}
        >
          받은 신청
          {waiting > 0 && <span className="count-badge">{waiting}</span>}
        </button>
        <button
          type="button"
          role="tab"
          id="tab-sent"
          aria-selected={tab === 'sent'}
          aria-controls="panel-requests"
          onClick={() => setTab('sent')}
        >
          보낸 신청
        </button>
      </div>
      <div role="tabpanel" id="panel-requests" aria-labelledby={`tab-${tab}`} className="request-panel">
        {tab === 'received' ? (
          <ReceivedList team={team} query={received} />
        ) : (
          <SentList query={sent} />
        )}
      </div>
    </>
  )
}

/** 우리 팀의 글에 온 신청. 같은 경기의 신청을 한 묶음에 모아 팀끼리 비교하게 한다. 수락·거절은 팀장만 한다. */
function ReceivedList({ team, query }: { team: MyTeam; query: ReturnType<typeof useReceivedRequests> }) {
  const isLeader = team.role === 'LEADER'

  if (query.isError) {
    return <LoadError error={query.error} onRetry={() => query.refetch()} />
  }
  if (!query.data) {
    return <p>불러오는 중…</p>
  }
  if (query.data.items.length === 0) {
    return <p>아직 받은 신청이 없어요.</p>
  }

  const groups = groupByPost(query.data.items)
  return (
    <>
      {groups.map(({ post, requests }) => (
        <section key={post.id} className="game-group" aria-labelledby={`game-${post.id}`}>
          <Link to={`/posts/${post.id}`} className="game-head">
            <h2 id={`game-${post.id}`}>{formatMatchRange(post.matchAt, post.durationMin)}</h2>
            <span>
              {post.stadium.name} · 신청 {requests.length}팀
            </span>
          </Link>
          <ul className="applicant-list">
            {requests.map((request) => (
              <ApplicantRow
                key={request.id}
                request={request}
                canDecide={isLeader && post.status === 'OPEN'}
              />
            ))}
          </ul>
        </section>
      ))}
      {!isLeader && query.data.items.some((request) => request.status === 'PENDING') && (
        <p className="hint">수락과 거절은 팀장만 할 수 있어요.</p>
      )}
      {query.data.totalElements > REQUEST_PAGE_SIZE && (
        <p className="hint">최근 {REQUEST_PAGE_SIZE}건만 보여요.</p>
      )}
    </>
  )
}

/** 우리 팀이 다른 팀 글에 보낸 신청. 취소한 신청은 보여 주지 않는다. */
function SentList({ query }: { query: ReturnType<typeof useTeamRequests> }) {
  const sent = query.data?.items.filter((request) => request.status !== 'CANCELED')

  if (query.isError) {
    return <LoadError error={query.error} onRetry={() => query.refetch()} />
  }
  if (!query.data || !sent) {
    return <p>불러오는 중…</p>
  }
  if (sent.length === 0) {
    return <p>보낸 신청이 없어요. 모집 탭에서 마음에 드는 글을 찾아 신청해 보세요.</p>
  }
  return (
    <>
      <ul className="request-list">
        {sent.map((request) => (
          <SentRequest key={request.id} request={request} />
        ))}
      </ul>
      {query.data.totalElements > REQUEST_PAGE_SIZE && (
        <p className="hint">최근 {REQUEST_PAGE_SIZE}건만 보여요.</p>
      )}
    </>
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
      {request.status === 'ACCEPTED' && <AcceptedNote />}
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
