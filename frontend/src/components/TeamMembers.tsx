import type { UseQueryResult } from '@tanstack/react-query'
import { useState } from 'react'
import { useChangeRole, useDelegateLeader, useKickMember, type TeamMember } from '../api/team'
import { ROLE_LABELS } from '../pages/teamRules'
import { ConfirmPanel } from './ConfirmPanel'
import { LoadError } from './LoadError'

type Props = {
  teamId: number
  members: UseQueryResult<TeamMember[]>
  /** 로그인한 회원의 id. 내 줄에는 관리 버튼을 두지 않는다. */
  myId: string | null
  isLeader: boolean
}

/** 팀원 명단. 팀장에게는 다른 팀원마다 관리 버튼이 있다. */
export function TeamMembers({ teamId, members, myId, isLeader }: Props) {
  // 한 번에 한 명의 관리 패널만 연다.
  const [openId, setOpenId] = useState<number>()

  if (members.isError) {
    return (
      <section className="team-section" aria-label="팀원">
        <LoadError error={members.error} onRetry={() => members.refetch()} />
      </section>
    )
  }
  if (!members.data) {
    return null
  }
  return (
    <section className="team-section team-members" aria-labelledby="members-title">
      <h2 id="members-title" className="agenda-title">
        팀원 <span>{members.data.length}</span>
      </h2>
      <ul className="member-list">
        {members.data.map((member) => {
          const canManage = isLeader && String(member.memberId) !== myId
          const open = openId === member.memberId
          return (
            <li key={member.memberId}>
              <div className="member-row">
                <span>{member.nickname}</span>
                <span className="member-role">
                  {ROLE_LABELS[member.role]}
                  {String(member.memberId) === myId && ' · 나'}
                </span>
                {canManage && (
                  <button
                    type="button"
                    className="req-decline small"
                    aria-label={`${member.nickname} 관리`}
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? undefined : member.memberId)}
                  >
                    관리
                  </button>
                )}
              </div>
              {canManage && open && (
                <MemberPanel teamId={teamId} member={member} onDone={() => setOpenId(undefined)} />
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** 한 팀원에 대한 동작. 역할 변경은 바로, 위임과 내보내기는 확인을 거친다. */
function MemberPanel({
  teamId,
  member,
  onDone,
}: {
  teamId: number
  member: TeamMember
  onDone: () => void
}) {
  const changeRole = useChangeRole(teamId)
  const delegate = useDelegateLeader(teamId)
  const kick = useKickMember(teamId)
  const [confirm, setConfirm] = useState<'delegate' | 'kick'>()
  const target = { memberId: member.memberId }

  if (confirm === 'delegate') {
    return (
      <ConfirmPanel
        title={`${member.nickname}님에게 팀장을 넘길까요?`}
        confirmLabel="위임"
        busy={delegate.isPending}
        error={delegate.error}
        onConfirm={() => delegate.mutate(target, { onSuccess: onDone })}
        onCancel={() => setConfirm(undefined)}
      >
        나는 운영진이 돼요.
      </ConfirmPanel>
    )
  }
  if (confirm === 'kick') {
    return (
      <ConfirmPanel
        title={`${member.nickname}님을 내보낼까요?`}
        confirmLabel="내보내기"
        busy={kick.isPending}
        error={kick.error}
        onConfirm={() => kick.mutate(target, { onSuccess: onDone })}
        onCancel={() => setConfirm(undefined)}
      >
        초대 코드가 바뀌어요.
      </ConfirmPanel>
    )
  }
  const nextRole = member.role === 'MANAGER' ? 'MEMBER' : 'MANAGER'
  return (
    <div className="manage-panel">
      <button
        type="button"
        className="secondary"
        disabled={changeRole.isPending}
        onClick={() => changeRole.mutate({ ...target, role: nextRole }, { onSuccess: onDone })}
      >
        {nextRole === 'MANAGER' ? '운영진으로 올리기' : '멤버로 내리기'}
      </button>
      <button type="button" className="secondary" onClick={() => setConfirm('delegate')}>
        팀장 위임
      </button>
      <button type="button" className="danger" onClick={() => setConfirm('kick')}>
        내보내기
      </button>
      {changeRole.isError && (
        <p role="alert" className="alert">
          {changeRole.error.message}
        </p>
      )}
    </div>
  )
}
