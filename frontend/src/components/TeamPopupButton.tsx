import { useRef, useState, type ReactNode } from 'react'
import type { PostHost } from '../api/post'
import { TeamInfoDialog } from './TeamInfoDialog'

type Props = {
  team: Pick<PostHost, 'id' | 'name' | 'region' | 'skillLevel'>
  className?: string
  children: ReactNode
}

/** 누르면 화면을 옮기지 않고 팀 정보 팝업을 여는 글자 버튼. 닫으면 눌렀던 버튼으로 초점이 돌아온다. */
export function TeamPopupButton({ team, className, children }: Props) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={className ? `team-link-button ${className}` : 'team-link-button'}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open && (
        <TeamInfoDialog
          host={team}
          onClose={() => {
            setOpen(false)
            trigger.current?.focus()
          }}
        />
      )}
    </>
  )
}
