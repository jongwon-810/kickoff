import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ApplicantRow } from '../components/ApplicantRow'
import { RequestGameCard } from '../components/RequestGameCard'
import { ConfirmPanel } from '../components/ConfirmPanel'
import { LoadError } from '../components/LoadError'
import { PageHeader } from '../components/PageHeader'
import {
  REQUEST_PAGE_SIZE,
  useCancelRequest,
  useTeamsRequests,
  type MatchRequest,
} from '../api/request'
import type { Paged } from '../api/stadium'
import { useMyTeams, type MyTeam } from '../api/team'
import { formatDuration, formatMatchDay } from './postRules'
import { groupByPost, isManager, pendingCount, sortReceivedGroups, sortSent, type PostGroup } from './requestRules'

/**
 * 우리 팀이 받은 신청과 보낸 신청(시작 전 경기만). 팀장·운영진인 팀의 신청을 한 목록에 모아 경기마다 카드로 보여 준다.
 * 받은 신청은 처리할 일이라 처음 탭으로 둔다. 취소한 신청은 숨긴다.
 */
export function RequestsPage() {
  const myTeams = useMyTeams()

  let body: ReactNode
  if (myTeams.isError) {
    body = <LoadError error={myTeams.error} onRetry={() => myTeams.refetch()} />
  } else if (!myTeams.data) {
    body = <Skeleton />
  } else {
    const teams = myTeams.data.filter(isManager)
    if (myTeams.data.length === 0) {
      body = (
        <StateCard title="팀을 만들면 신청할 수 있어요" action={<Link to="/teams/new" className="button-link primary">팀 만들기</Link>}>
          팀을 만들고 다른 팀의 모집글에 신청해 보세요.
        </StateCard>
      )
    } else if (teams.length === 0) {
      body = (
        <StateCard title="신청은 팀장과 운영진이 해요" action={<Link to="/games" className="button-link secondary">경기 보러 가기</Link>}>
          팀원은 신청을 보낼 수 없어요. 확정된 경기는 경기 탭에서 볼 수 있어요.
        </StateCard>
      )
    } else {
      body = <RequestsBody teams={teams} />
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
type TeamQuery = {
  data?: Paged<MatchRequest>
  error: Error | null
  isError: boolean
  refetch: () => unknown
}

function RequestsBody({ teams }: { teams: MyTeam[] }) {
  const { received, sent } = useTeamsRequests(teams.map((team) => team.id))
  const [tab, setTab] = useState<Tab>('received')
  const waiting = received.reduce((sum, query) => sum + pendingCount(query.data?.items ?? []), 0)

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
          <ReceivedList teams={teams} queries={received} />
        ) : (
          <SentList teams={teams} queries={sent} />
        )}
      </div>
    </>
  )
}

/** 팀별 요청의 상태를 한 목록 상태로 합친다. 한 팀이 실패해도 나머지 팀의 신청은 그대로 보인다. */
function summarize(teams: MyTeam[], queries: TeamQuery[]) {
  const failed = queries.flatMap((query, index) => (query.isError ? [{ team: teams[index], query }] : []))
  const loaded = queries.filter((query) => query.data)
  const items = loaded.flatMap((query) => query.data!.items)
  const pending = queries.length > loaded.length + failed.length
  const truncated = loaded.some((query) => query.data!.totalElements > REQUEST_PAGE_SIZE)
  return { failed, items, pending, truncated }
}

function FailedTeams({ teams, failed }: { teams: MyTeam[]; failed: { team: MyTeam; query: TeamQuery }[] }) {
  return (
    <>
      {failed.map(({ team, query }) => (
        <div key={team.id} role="alert" className="req-error">
          <p className="req-error-title">
            {teams.length > 1 ? `${team.name}의 신청을 불러오지 못했어요` : '신청을 불러오지 못했어요'}
          </p>
          <p className="hint">{query.error?.message}</p>
          <button type="button" className="secondary small" onClick={() => query.refetch()}>
            다시 시도
          </button>
        </div>
      ))}
    </>
  )
}

function ReceivedList({ teams, queries }: { teams: MyTeam[]; queries: TeamQuery[] }) {
  const { failed, items, pending, truncated } = summarize(teams, queries)
  // 답할 수 있는(대기 중인) 신청만 보인다. 확정된 경기는 경기 탭에, 거절한 신청은 더 볼 일이 없다.
  const groups = sortReceivedGroups(groupByPost(items.filter((request) => request.status === 'PENDING')))

  if (pending && groups.length === 0 && failed.length === 0) {
    return <Skeleton />
  }
  return (
    <>
      <FailedTeams teams={teams} failed={failed} />
      {groups.length === 0 && !pending && failed.length === 0 && (
        <StateCard
          title="답할 신청이 없어요"
          picture
          action={<Link to="/games" className="button-link secondary">경기 탭 보기</Link>}
        >
          새 신청이 오면 여기에 모여요. 확정된 경기는 경기 탭에서 볼 수 있어요.
        </StateCard>
      )}
      {groups.map((group) => (
        <ReceivedCard key={group.post.id} group={group} team={teams.find((team) => team.id === group.post.host.id)} />
      ))}
      {truncated && <p className="hint">최근 {REQUEST_PAGE_SIZE}건만 보여요.</p>}
    </>
  )
}

/** 한 경기에 온 답할 신청 카드. 수락·거절은 팀장만 한다. */
function ReceivedCard({ group, team }: { group: PostGroup; team: MyTeam | undefined }) {
  const { post, requests } = group
  const isLeader = team?.role === 'LEADER'
  const waiting = pendingCount(requests)

  return (
    <RequestGameCard post={post} home={post.host.name} opponent={null} mine="home">
      <p className="req-card-note">
        {isLeader
          ? waiting === 1
            ? '수락하면 경기가 확정돼요.'
            : `${waiting}팀이 신청했어요. 한 팀을 골라 주세요.`
          : '운영진은 신청을 볼 수만 있어요. 수락과 거절은 팀장이 해요.'}
      </p>
      <ul className="applicant-list">
        {requests.map((request) => (
          <ApplicantRow key={request.id} request={request} canDecide={isLeader && post.status === 'OPEN'} />
        ))}
      </ul>
    </RequestGameCard>
  )
}

function SentList({ teams, queries }: { teams: MyTeam[]; queries: TeamQuery[] }) {
  const { failed, items, pending, truncated } = summarize(teams, queries)
  const sent = sortSent(items)

  if (pending && sent.length === 0 && failed.length === 0) {
    return <Skeleton />
  }
  return (
    <>
      <FailedTeams teams={teams} failed={failed} />
      {sent.length === 0 && !pending && failed.length === 0 && (
        <StateCard
          title="아직 보낸 신청이 없어요"
          picture
          action={<Link to="/" className="button-link primary">모집글 보러 가기</Link>}
        >
          모집 탭에서 마음에 드는 글을 찾아 신청해 보세요.
        </StateCard>
      )}
      {sent.map((request) =>
        request.status === 'PENDING' ? (
          <SentCard key={request.id} request={request} />
        ) : (
          <ResultRow key={request.id} request={request} />
        ),
      )}
      {truncated && <p className="hint">최근 {REQUEST_PAGE_SIZE}건만 보여요.</p>}
    </>
  )
}

/** 보낸 신청 한 건의 카드. 대기 중인 신청: 보낸 메시지와 취소. */
function SentCard({ request }: { request: MatchRequest }) {
  const { post, applicant } = request
  const cancel = useCancelRequest()
  const [confirming, setConfirming] = useState(false)

  return (
    <RequestGameCard
      post={post}
      home={post.host.name}
      opponent={applicant.name}
      mine="opponent"
    >
      <>
          <p className="req-card-note">{post.host.name}의 답을 기다리고 있어요.</p>
          <div className="req-card-body">
          {request.message && <p className="applicant-message">{request.message}</p>}
          <Link to={`/teams/${post.host.id}`} className="team-link req-card-link">
            주최 팀 {post.host.name} 보기 <span aria-hidden="true">›</span>
          </Link>
          {confirming ? (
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
          ) : (
            <button type="button" className="secondary small" onClick={() => setConfirming(true)}>
              신청 취소
            </button>
          )}
          </div>
      </>
    </RequestGameCard>
  )
}

/** 이미 답이 온 신청은 한 줄로. 수락은 그 경기로, 거절은 모집글로 간다. */
function ResultRow({ request }: { request: MatchRequest }) {
  const { post } = request
  const accepted = request.status === 'ACCEPTED'
  const { day, caption } = formatMatchDay(post.matchAt)
  const to = accepted ? (request.gameId === null ? '/games' : `/games/${request.gameId}`) : `/posts/${post.id}`

  return (
    <Link to={to} className={accepted ? 'result-row accepted' : 'result-row'}>
      <span className="result-row-date">
        {caption} {day}일
      </span>
      <span className="result-row-title">
        {post.host.name} · {formatDuration(post.matchAt, post.durationMin)}
      </span>
      <span className="result-row-state">{accepted ? '수락됨 · 이 경기 보기' : '거절됨'}</span>
      <span aria-hidden="true">›</span>
    </Link>
  )
}

/** 비어 있거나 권한이 없을 때의 안내. picture면 빈 축구장 그림을 붙인다. */
function StateCard({
  title,
  picture,
  action,
  children,
}: {
  title: string
  picture?: boolean
  action: ReactNode
  children: ReactNode
}) {
  return (
    <div className="state-card">
      {picture && (
        <svg className="state-picture" viewBox="0 0 120 80" aria-hidden="true">
          <rect x="4" y="4" width="112" height="72" rx="8" fill="none" stroke="currentColor" strokeWidth="2" />
          <line x1="60" y1="4" x2="60" y2="76" stroke="currentColor" strokeWidth="2" />
          <circle cx="60" cy="40" r="12" fill="none" stroke="currentColor" strokeWidth="2" />
          <rect x="4" y="26" width="16" height="28" fill="none" stroke="currentColor" strokeWidth="2" />
          <rect x="100" y="26" width="16" height="28" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      )}
      <h2 className="state-title">{title}</h2>
      <p className="state-body">{children}</p>
      {action}
    </div>
  )
}

/** 불러오는 동안 카드 모양 회색 뼈대. 깜빡임은 모션 줄이기 설정에서 멈춘다. */
function Skeleton() {
  return (
    <div role="status" aria-label="신청을 불러오는 중" className="req-skeleton">
      <div className="skeleton-card" />
      <div className="skeleton-card" />
    </div>
  )
}
