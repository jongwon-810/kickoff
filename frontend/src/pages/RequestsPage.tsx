import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApplicantRow } from '../components/ApplicantRow'
import { ConfirmPanel } from '../components/ConfirmPanel'
import { LoadError } from '../components/LoadError'
import { PageHeader } from '../components/PageHeader'
import { Skeleton, StateCard } from '../components/StateCard'
import {
  REQUEST_PAGE_SIZE,
  useCancelRequest,
  useTeamsRequests,
  type MatchRequest,
} from '../api/request'
import type { Paged } from '../api/stadium'
import { useMyTeams, type MyTeam } from '../api/team'
import { TeamFilter } from '../components/TeamFilter'
import { TeamPopupButton } from '../components/TeamPopupButton'
import { iGa } from './josa'
import { narrowToTeam } from './teamFilter'
import { formatMatchWhen } from './postRules'
import {
  agoLabel,
  groupByPost,
  isManager,
  pendingCount,
  sortReceivedGroups,
  sortSent,
  type PostGroup,
} from './requestRules'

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
    body = <Skeleton label="신청을 불러오는 중" />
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
  // 팀이 여러 개면 한 팀의 신청만 골라 볼 수 있다. 빈 값은 모든 팀.
  const [teamId, setTeamId] = useState('')
  // 신청한 지 얼마나 됐는지 보일 기준 시각. 렌더마다 바뀌지 않게 처음 한 번만 얻는다.
  const [now] = useState(() => new Date())
  const [params] = useSearchParams()
  const targetPost = params.get('post')
  const settled = received.every((query) => !query.isPending)
  const scrolled = useRef(false)

  // 우리 팀 글에서 `?post=`로 오면 받은 신청 탭의 그 글 카드로 한 번만 스크롤한다.
  useEffect(() => {
    if (!targetPost || !settled || tab !== 'received' || scrolled.current) return
    const card = document.getElementById(`req-post-${targetPost}`)
    if (!card) return
    scrolled.current = true
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    card.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }, [targetPost, settled, tab, received])

  const waiting = received.reduce((sum, query) => sum + pendingCount(query.data?.items ?? []), 0)
  // 고른 팀의 것만 보이고, 필터 줄과 시트의 버튼은 지금 보이는 개수를 말한다. 받은 신청은 답할 수 있는 것만 센다.
  const shown = narrowToTeam(teams, tab === 'received' ? received : sent, teamId)
  const loaded = shown.queries.filter((query) => query.data)
  const shownItems = loaded.flatMap((query) => query.data!.items)
  const shownCount = loaded.length === 0 ? undefined : tab === 'received' ? pendingCount(shownItems) : shownItems.length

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
      <TeamFilter teams={teams} value={teamId} onChange={setTeamId} noun="신청" count={shownCount} />
      <div role="tabpanel" id="panel-requests" aria-labelledby={`tab-${tab}`} className="request-panel">
        {tab === 'received' ? (
          <ReceivedList {...shown} now={now} />
        ) : (
          <SentList {...shown} now={now} />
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

function ReceivedList({ teams, queries, now }: { teams: MyTeam[]; queries: TeamQuery[]; now: Date }) {
  const { failed, items, pending, truncated } = summarize(teams, queries)
  // 답할 수 있는(대기 중인) 신청만 보인다. 확정된 경기는 경기 탭에, 거절한 신청은 더 볼 일이 없다.
  const groups = sortReceivedGroups(groupByPost(items.filter((request) => request.status === 'PENDING')))

  if (pending && groups.length === 0 && failed.length === 0) {
    return <Skeleton label="신청을 불러오는 중" />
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
        <ReceivedCard
          key={group.post.id}
          group={group}
          team={teams.find((team) => team.id === group.post.host.id)}
          now={now}
        />
      ))}
      {truncated && <p className="hint">최근 {REQUEST_PAGE_SIZE}건만 보여요.</p>}
    </>
  )
}

/** 카드 맨 위: (있으면) 작은 안내 줄, 문장으로 된 제목(옆에 얼마나 지났는지), 보조 줄. 제목 안의 팀 이름은 누르면 팀 정보 팝업이 열린다. */
function CardHead({
  id,
  eyebrow,
  title,
  ago,
  sub,
}: {
  id: string
  eyebrow?: string
  title: ReactNode
  ago?: string
  sub?: string
}) {
  return (
    <header className="req-card-head">
      {eyebrow && <p className="req-eyebrow">{eyebrow}</p>}
      <div className="req-card-titlerow">
        <h2 id={id} className="req-card-title">
          {title}
        </h2>
        {ago && <span className="req-ago">{ago}</span>}
      </div>
      {sub && <p className="req-card-sub">{sub}</p>}
    </header>
  )
}

/** 한 경기에 온 답할 신청 카드. 한 팀이든 여러 팀이든 신청한 팀을 줄로 늘어놓는다. 수락·거절은 팀장만 한다. */
function ReceivedCard({ group, team, now }: { group: PostGroup; team: MyTeam | undefined; now: Date }) {
  const { post, requests } = group
  const titleId = useId()
  const isLeader = team?.role === 'LEADER'
  const canDecide = isLeader && post.status === 'OPEN'
  const waiting = pendingCount(requests)
  const latest = requests.reduce((last, request) => (request.createdAt > last ? request.createdAt : last), '')
  const viewOnly = <p className="req-note">운영진은 신청을 볼 수만 있어요. 수락과 거절은 팀장이 해요.</p>

  const [only] = requests
  const single = requests.length === 1
  // 한 팀이든 여러 팀이든 같은 틀이다. 경기(언제·어디서)는 위에 한 번만 쓰고 신청한 팀을 줄로 늘어놓는다.
  return (
    <section id={`req-post-${post.id}`} className="req-card" aria-labelledby={titleId}>
      <CardHead
        id={titleId}
        title={
          single ? (
            // 팀 이름을 누르는 곳은 아래 줄 하나만 둔다.
            `${only.applicant.name}${iGa(only.applicant.name)} 경기를 신청했어요`
          ) : (
            `${waiting}팀이 경기를 신청했어요`
          )
        }
        ago={`${agoLabel(latest, now)} 신청`}
        sub={`${formatMatchWhen(post.matchAt, post.durationMin)} · ${post.stadium.name}`}
      />
      <ul className="applicant-list">
        {requests.map((request) => (
          <ApplicantRow key={request.id} request={request} canDecide={canDecide} />
        ))}
      </ul>
      {!isLeader && viewOnly}
    </section>
  )
}

function SentList({ teams, queries, now }: { teams: MyTeam[]; queries: TeamQuery[]; now: Date }) {
  const { failed, items, pending, truncated } = summarize(teams, queries)
  const sent = sortSent(items)
  const waiting = sent.filter((request) => request.status === 'PENDING')
  const answered = sent.filter((request) => request.status !== 'PENDING')

  if (pending && sent.length === 0 && failed.length === 0) {
    return <Skeleton label="신청을 불러오는 중" />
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
      {waiting.map((request) => (
        <SentCard key={request.id} request={request} now={now} />
      ))}
      {answered.length > 0 && (
        <div className="req-answered">
          <h2 className="req-answered-title">답이 온 신청</h2>
          <ul className="req-answered-list">
            {answered.map((request) => (
              <ResultRow key={request.id} request={request} />
            ))}
          </ul>
        </div>
      )}
      {truncated && <p className="hint">최근 {REQUEST_PAGE_SIZE}건만 보여요.</p>}
    </>
  )
}

/** 보낸 신청 한 건의 카드. 대기 중인 신청: 주최 팀의 답을 기다린다는 소식, 보낸 메시지, 취소. */
function SentCard({ request, now }: { request: MatchRequest; now: Date }) {
  const { post, applicant } = request
  const titleId = useId()
  const cancel = useCancelRequest()
  const [confirming, setConfirming] = useState(false)
  // 팝업을 닫으면 눌렀던 버튼으로 초점이 돌아온다.
  const trigger = useRef<HTMLButtonElement>(null)

  function close() {
    setConfirming(false)
    trigger.current?.focus()
  }

  return (
    <section className="req-card" aria-labelledby={titleId}>
      <CardHead
        id={titleId}
        eyebrow={`답 기다리는 중 · ${agoLabel(request.createdAt, now)} 보냄`}
        title={
          <>
            <TeamPopupButton team={post.host} className="req-title-link">
              {post.host.name}
            </TeamPopupButton>
            의 답을 기다리고 있어요
          </>
        }
      />
      <dl className="req-facts">
        <dt>언제</dt>
        <dd>{formatMatchWhen(post.matchAt, post.durationMin)}</dd>
        <dt>어디서</dt>
        <dd>{post.stadium.name}</dd>
        <dt>우리 팀</dt>
        <dd>{applicant.name}</dd>
      </dl>
      {request.message && <p className="req-bubble req-bubble-mine">{request.message}</p>}
      <button ref={trigger} type="button" className="secondary req-cancel" onClick={() => setConfirming(true)}>
        신청 취소
      </button>
      {confirming && (
        <ConfirmPanel
          title={`${post.host.name}에 보낸 신청을 취소할까요?`}
          confirmLabel="신청 취소"
          tone="neutral"
          busy={cancel.isPending}
          error={cancel.error}
          summary={
            <>
              {formatMatchWhen(post.matchAt, post.durationMin)}
              <br />
              {post.stadium.name}
            </>
          }
          onConfirm={() => cancel.mutate(request.id, { onSuccess: () => setConfirming(false) })}
          onCancel={close}
        >
          취소해도 이 글에 다시 신청할 수 있어요.
        </ConfirmPanel>
      )}
    </section>
  )
}

/** 이미 답이 온 신청은 한 줄로. 수락은 그 경기로, 거절은 모집글로 간다. */
function ResultRow({ request }: { request: MatchRequest }) {
  const { post } = request
  const accepted = request.status === 'ACCEPTED'
  const to = accepted ? (request.gameId === null ? '/games' : `/games/${request.gameId}`) : `/posts/${post.id}`

  return (
    <li>
      <Link to={to} className={accepted ? 'req-result accepted' : 'req-result'}>
        <span className="req-result-text">
          <span className="req-result-title">
            {accepted ? `${post.host.name}${iGa(post.host.name)} 수락했어요` : `${post.host.name}에서 거절됐어요`}
          </span>
          <span className="req-result-sub">
            {formatMatchWhen(post.matchAt)}
            {accepted && ' · 경기 확정'}
          </span>
        </span>
        <span className="req-result-go">{accepted ? '경기 보기 ›' : '모집글 ›'}</span>
      </Link>
    </li>
  )
}
