import { useEffect, useRef, useState } from 'react'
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

/** 내 팀 화면 오른쪽 위의 `⋯` 메뉴. 팀장은 정보 고치기와 팀 삭제, 그 밖의 팀원은 팀 나가기를 한다. */
export function TeamManageMenu({ teamId, role, memberCount }: Props) {
  const navigate = useNavigate()
  const myId = useSessionUserId()
  const deleteTeam = useDeleteTeam(teamId)
  const leave = useLeaveTeam(teamId)
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirm, setConfirm] = useState<'delete' | 'leave'>()
  const root = useRef<HTMLDivElement>(null)
  const goToMe = { onSuccess: () => navigate('/me', { replace: true }) }

  useEffect(() => {
    if (!menuOpen) return
    function close(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menuOpen])

  function ask(kind: 'delete' | 'leave') {
    setMenuOpen(false)
    setConfirm(kind)
  }

  return (
    <div className="manage-menu" ref={root} onKeyDown={(event) => event.key === 'Escape' && setMenuOpen(false)}>
      <button
        type="button"
        className="manage-menu-button"
        aria-label="팀 관리 메뉴"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(!menuOpen)}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.75" />
          <circle cx="12" cy="12" r="1.75" />
          <circle cx="19" cy="12" r="1.75" />
        </svg>
      </button>
      {menuOpen && (
        <div className="manage-menu-list" role="menu">
          {role === 'LEADER' ? (
            <>
              <Link to={`/teams/${teamId}/edit`} role="menuitem">
                팀 정보 수정
              </Link>
              <button type="button" role="menuitem" className="manage-menu-danger" onClick={() => ask('delete')}>
                팀 삭제
              </button>
            </>
          ) : (
            <button type="button" role="menuitem" className="manage-menu-danger" onClick={() => ask('leave')}>
              팀 나가기
            </button>
          )}
        </div>
      )}
      {confirm && (
        <div className="sheet-backdrop">
          <div className="sheet sheet-center">
            {confirm === 'delete' ? (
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
            ) : (
              <ConfirmPanel
                title="팀에서 나갈까요?"
                confirmLabel="나가기"
                busy={leave.isPending}
                error={leave.error}
                onConfirm={() => leave.mutate({ memberId: Number(myId) }, goToMe)}
                onCancel={() => setConfirm(undefined)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
