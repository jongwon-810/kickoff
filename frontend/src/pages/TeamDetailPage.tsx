import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../api/error'
import { useInviteCode, useMyTeams, useTeam, useTeamMembers } from '../api/team'
import { useSession } from '../api/useSession'
import { PageHeader } from '../components/PageHeader'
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
  const isMember = loggedIn && (myTeams.data?.some((mine) => mine.id === id) ?? false)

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
      <PageHeader title={team.data.name} />
      <div className="page-body team-detail">
        <p className="team-meta">
          {team.data.region} · {SKILL_LABELS[team.data.skillLevel]}
        </p>
        {myTeams.isError && <LoadError error={myTeams.error} onRetry={() => myTeams.refetch()} />}
        {isMember && (
          <>
            <InviteCode id={id} />
            <Members id={id} />
          </>
        )}
      </div>
    </>
  )
}

function InviteCode({ id }: { id: number }) {
  const { data, isError, error, refetch } = useInviteCode(id, true)
  const [copied, setCopied] = useState<'done' | 'failed'>()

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
      {copied === 'done' && <p role="status">복사했어요.</p>}
      {copied === 'failed' && (
        <p role="alert" className="alert">
          복사하지 못했어요. 코드를 직접 입력해 주세요.
        </p>
      )}
    </section>
  )
}

function Members({ id }: { id: number }) {
  const { data, isError, error, refetch } = useTeamMembers(id, true)
  if (isError) {
    return (
      <section className="team-section" aria-label="팀원">
        <LoadError error={error} onRetry={() => refetch()} />
      </section>
    )
  }
  if (!data) {
    return null
  }
  return (
    <section className="team-section" aria-labelledby="members-title">
      <h2 id="members-title">팀원 {data.length}명</h2>
      <ul className="member-list">
        {data.map((member) => (
          <li key={member.memberId}>
            <span>{member.nickname}</span>
            <span className="member-role">{ROLE_LABELS[member.role]}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** 조회 실패 안내와 다시 시도. */
function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="team-section">
      <p role="alert" className="alert">
        {error.message}
      </p>
      <button type="button" className="secondary" onClick={onRetry}>
        다시 시도
      </button>
    </div>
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
