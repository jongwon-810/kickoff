import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useDeletePost, type Post } from '../api/post'
import { ConfirmPanel } from './ConfirmPanel'

/** 주최 팀의 팀장·운영진이 쓰는 `⋯` 메뉴. 글 수정으로 가거나, 확인한 뒤 글을 지운다. */
export function PostManageMenu({ post }: { post: Post }) {
  const navigate = useNavigate()
  const remove = useDeletePost(post.id)
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    function close(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menuOpen])

  return (
    <div className="manage-menu" ref={root} onKeyDown={(event) => event.key === 'Escape' && setMenuOpen(false)}>
      <button
        type="button"
        className="manage-menu-button"
        aria-label="글 관리 메뉴"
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
          <Link to={`/posts/${post.id}/edit`} role="menuitem">
            글 수정
          </Link>
          <button
            type="button"
            role="menuitem"
            className="manage-menu-danger"
            onClick={() => {
              setMenuOpen(false)
              setConfirming(true)
            }}
          >
            글 삭제
          </button>
        </div>
      )}
      {confirming && (
        <div className="sheet-backdrop">
          <div className="sheet sheet-center">
            <ConfirmPanel
              title="모집글을 삭제할까요?"
              confirmLabel="삭제"
              busy={remove.isPending}
              error={remove.error}
              onConfirm={() => remove.mutate(undefined, { onSuccess: () => navigate('/') })}
              onCancel={() => setConfirming(false)}
            >
              삭제하면 목록에서 사라져요. 대기 중인 신청은 모두 거절돼요.
            </ConfirmPanel>
          </div>
        </div>
      )}
    </div>
  )
}
