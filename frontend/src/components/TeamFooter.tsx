import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useDeleteTeam, useLeaveTeam, type TeamRole } from '../api/team'
import { useSessionUserId } from '../api/useSession'
import { ConfirmPanel } from './ConfirmPanel'

type Props = {
  teamId: number
  role: TeamRole
  /** 명단을 아직 모르면 undefined. */
  memberCount: number | undefined
}

/** 팀 상세 아래쪽: 팀장은 수정과 삭제, 그 밖의 팀원은 탈퇴. */
export function TeamFooter({ teamId, role, memberCount }: Props) {
  const navigate = useNavigate()
  const myId = useSessionUserId()
  const deleteTeam = useDeleteTeam(teamId)
  const leave = useLeaveTeam(teamId)
  const [confirm, setConfirm] = useState<'delete' | 'leave'>()
  const goToMe = { onSuccess: () => navigate('/me', { replace: true }) }

  if (confirm === 'delete') {
    return (
      <ConfirmPanel
        title="팀을 삭제할까요?"
        confirmLabel="삭제"
        busy={deleteTeam.isPending}
        error={deleteTeam.error}
        onConfirm={() => deleteTeam.mutate(undefined, goToMe)}
        onCancel={() => setConfirm(undefined)}
      >
        {memberCount === undefined ? '팀원' : `팀원 ${memberCount}명`}도 팀에서 빠져요. 되돌릴 수 없어요.
      </ConfirmPanel>
    )
  }
  if (confirm === 'leave') {
    return (
      <ConfirmPanel
        title="팀에서 나갈까요?"
        confirmLabel="나가기"
        busy={leave.isPending}
        error={leave.error}
        onConfirm={() => leave.mutate({ memberId: Number(myId) }, goToMe)}
        onCancel={() => setConfirm(undefined)}
      />
    )
  }

  if (role !== 'LEADER') {
    return (
      <section className="team-footer">
        <button type="button" className="danger" onClick={() => setConfirm('leave')}>
          팀 나가기
        </button>
      </section>
    )
  }
  return (
    <section className="team-footer">
      <Link to={`/teams/${teamId}/edit`} className="button-link secondary">
        팀 정보 수정
      </Link>
      <p className="hint">
        {memberCount === 1
          ? '팀원이 들어오면 위임할 수 있어요. 그만두려면 팀을 삭제하세요.'
          : '팀장은 위임해야 나갈 수 있어요.'}
      </p>
      <button type="button" className="danger" onClick={() => setConfirm('delete')}>
        팀 삭제
      </button>
    </section>
  )
}
