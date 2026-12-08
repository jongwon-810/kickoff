import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { ApiError } from '../api/error'
import { useInviteCode, useMyTeams, useReissueInviteCode, useTeamMembers, useTeamProfile } from '../api/team'
import { useSessionUserId } from '../api/useSession'
import { BackHeader } from '../components/BackHeader'
import { ConfirmPanel } from '../components/ConfirmPanel'
import { LoadError } from '../components/LoadError'
import { TeamManageMenu } from '../components/TeamManageMenu'
import { TeamMembers } from '../components/TeamMembers'
import { TeamProfileBody } from '../components/TeamProfileBody'
import { TeamNotFound } from './TeamProfilePage'

/**
 * 내 정보에서 고른 내 팀. 팀 탭의 팀 상세와 같은 본문 아래에 팀원만 보는 관리(초대 코드, 팀원, 수정·탈퇴)가 붙는다.
 * 팀원이 아니면 팀 탭의 팀 상세로 보낸다.
 */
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
  const profile = useTeamProfile(id)
  // 팀원인지는 403을 받아 보고 정하지 않고, 내 팀 목록으로 정한다. 팀원이 아니면 명단 요청을 보내지 않는다.
  const myTeams = useMyTeams()
  const myRole = myTeams.data?.find((mine) => mine.id === id)?.role
  const isMember = myRole !== undefined
  const isLeader = myRole === 'LEADER'
  const myId = useSessionUserId()
  // 명단은 이 화면에서 한 번만 구독해 아래 두 곳에 내려 준다. 따로 구독하면 실패한 조회가 다시 요청된다.
  const members = useTeamMembers(id, isMember)

  if (profile.isError) {
    if (profile.error instanceof ApiError && profile.error.status === 404) {
      return <TeamNotFound />
    }
    return (
      <div className="page-body">
        <LoadError error={profile.error} onRetry={() => profile.refetch()} />
      </div>
    )
  }
  if (myTeams.isError) {
    return (
      <div className="page-body">
        <LoadError error={myTeams.error} onRetry={() => myTeams.refetch()} />
      </div>
    )
  }
  // 방금 가입한 팀으로 들어오면 캐시에는 아직 팀원이 아니라고 남아 있다. 새로 받는 중이면 기다렸다가 판단한다.
  if (!profile.data || !myTeams.data || (!isMember && myTeams.isFetching)) {
    return <p className="page-body">불러오는 중…</p>
  }
  if (!isMember) {
    return <Navigate to={`/teams/${id}`} replace />
  }
  return (
    <>
      <BackHeader
        to="/me"
        label="뒤로"
        title="팀"
        action={<TeamManageMenu teamId={id} role={myRole} memberCount={members.data?.length} />}
      />
      <div className="page-body team-detail">
        <TeamProfileBody profile={profile.data} editable={isLeader} />
        <div className="section-title team-manage-title">
          <h2>팀 관리</h2>
          <span>팀원에게만 보여요</span>
        </div>
        <InviteCode id={id} isLeader={isLeader} />
        <TeamMembers teamId={id} members={members} myId={myId} isLeader={isLeader} />
        {isLeader && (
          <p className="hint">
            {members.data?.length === 1
              ? '팀원이 들어오면 위임할 수 있어요. 그만두려면 팀을 삭제하세요.'
              : '팀장은 위임해야 나갈 수 있어요.'}
          </p>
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
    <section className="team-section team-invite" aria-labelledby="invite-code-title">
      {isError && <LoadError error={error} onRetry={() => refetch()} />}
      <div className="invite-code">
        <div className="invite-code-text">
          <h2 id="invite-code-title">초대 코드</h2>
          {data && <code>{data}</code>}
        </div>
        {data && (
          <button type="button" className="secondary copy-button" onClick={() => copy(data)}>
            복사
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="9" y="9" width="11" height="11" rx="2" />
              <path d="M5 15V6a2 2 0 012-2h9" />
            </svg>
          </button>
        )}
      </div>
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
