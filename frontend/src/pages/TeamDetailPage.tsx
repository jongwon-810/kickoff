import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../api/error'
import { useInviteCode, useMyTeams, useReissueInviteCode, useTeam, useTeamMembers } from '../api/team'
import { useSession, useSessionUserId } from '../api/useSession'
import { ConfirmPanel } from '../components/ConfirmPanel'
import { LoadError } from '../components/LoadError'
import { PageHeader } from '../components/PageHeader'
import { TeamFooter } from '../components/TeamFooter'
import { TeamMembers } from '../components/TeamMembers'
import { TeamReputation } from '../components/TeamReputation'
import { teamInitial } from './postRules'
import { ROLE_LABELS, SKILL_LABELS } from './teamRules'

export function TeamDetailPage() {
  const { teamId } = useParams()
  const id = Number(teamId)
  // 숫자가 아닌 주소는 서버에 묻지 않고 없는 팀으로 본다.
  if (!Number.isSafeInteger(id) || id <= 0) {
    return <TeamNotFound />
  }
  return <TeamDetail key={id} id={id} />
}

function TeamDetail({ id }: { id: number }) {
  const team = useTeam(id)
  // 팀원인지는 403을 받아 보고 정하지 않고, 내 팀 목록으로 정한다. 팀원이 아니면 명단 요청을 보내지 않는다.
  const loggedIn = useSession() === 'authenticated'
  const myTeams = useMyTeams({ enabled: loggedIn })
  const myRole = loggedIn ? myTeams.data?.find((mine) => mine.id === id)?.role : undefined
  const isMember = myRole !== undefined
  const isLeader = myRole === 'LEADER'
  const myId = useSessionUserId()
  // 명단은 이 화면에서 한 번만 구독해 아래 두 곳에 내려 준다. 따로 구독하면 실패한 조회가 다시 요청된다.
  const members = useTeamMembers(id, isMember)

  if (team.isError) {
    if (team.error instanceof ApiError && team.error.status === 404) {
      return <TeamNotFound />
    }
    return (
      <div className="page-body">
        <LoadError error={team.error} onRetry={() => team.refetch()} />
      </div>
    )
  }
  if (!team.data) {
    return <p className="page-body">불러오는 중…</p>
  }
  return (
    <>
      <div className="page-body team-detail">
        <section className="team-hero" aria-label="팀 소개">
          <svg className="team-hero-pitch" aria-hidden="true" width="200" height="200" viewBox="0 0 200 200" fill="none">
            <circle cx="100" cy="100" r="72" />
            <circle cx="100" cy="100" r="4" fill="currentColor" />
          </svg>
          <span className="team-hero-initial" aria-hidden="true">
            {teamInitial(team.data.name)}
          </span>
          <h1>{team.data.name}</h1>
          <p className="team-hero-meta">
            {team.data.region} · {SKILL_LABELS[team.data.skillLevel]}
          </p>
          {myRole && <span className="team-hero-role">우리 팀 · {ROLE_LABELS[myRole]}</span>}
        </section>
        <TeamReputation id={id} />
        {myTeams.isError && <LoadError error={myTeams.error} onRetry={() => myTeams.refetch()} />}
        {isMember && (
          <>
            <InviteCode id={id} isLeader={isLeader} />
            <TeamMembers teamId={id} members={members} myId={myId} isLeader={isLeader} />
            <TeamFooter teamId={id} role={myRole} memberCount={members.data?.length} />
          </>
        )}
      </div>
    </>
  )
}

function InviteCode({ id, isLeader }: { id: number; isLeader: boolean }) {
  const { data, isError, error, refetch } = useInviteCode(id, true)
  const reissue = useReissueInviteCode(id)
  const [copied, setCopied] = useState<'done' | 'failed'>()
  const [confirming, setConfirming] = useState(false)

  async function copy(code: string) {
    try {
      // 클립보드를 쓸 수 없는 브라우저(권한 거부, http)에서도 실패로 알린다.
      if (!navigator.clipboard) {
        throw new Error('클립보드를 쓸 수 없음')
      }
      await navigator.clipboard.writeText(code)
      setCopied('done')
    } catch {
      setCopied('failed')
    }
  }

  return (
    <section className="team-section" aria-labelledby="invite-code-title">
      <h2 id="invite-code-title">초대 코드</h2>
      {isError && <LoadError error={error} onRetry={() => refetch()} />}
      {data && (
        <div className="invite-code">
          <code>{data}</code>
          <button type="button" className="secondary" onClick={() => copy(data)}>
            복사
          </button>
        </div>
      )}
      {isLeader && data && !confirming && (
        <button type="button" className="secondary" onClick={() => setConfirming(true)}>
          코드 재발급
        </button>
      )}
      {confirming && (
        <ConfirmPanel
          title="초대 코드를 새로 만들까요?"
          confirmLabel="재발급"
          busy={reissue.isPending}
          error={reissue.error}
          onConfirm={() => reissue.mutate(undefined, { onSuccess: () => setConfirming(false) })}
          onCancel={() => setConfirming(false)}
        >
          이전 코드로는 들어올 수 없어요.
        </ConfirmPanel>
      )}
      {copied === 'done' && <p role="status">복사했어요.</p>}
      {copied === 'failed' && (
        <p role="alert" className="alert">
          복사하지 못했어요. 코드를 직접 입력해 주세요.
        </p>
      )}
    </section>
  )
}

function TeamNotFound() {
  return (
    <>
      <PageHeader title="팀을 찾을 수 없어요" />
      <div className="page-body">
        <p>주소가 바뀌었거나 잘못 입력됐습니다.</p>
        <Link to="/">홈으로</Link>
      </div>
    </>
  )
}
