import { useEffect, useId, useRef, type ReactNode } from 'react'

type Props = {
  title: string
  confirmLabel: string
  busy: boolean
  error?: Error | null
  onConfirm: () => void
  onCancel: () => void
  /** 확인 버튼의 모양. 되돌릴 수 없는 동작은 danger(기본), 앞으로 나아가는 동작은 primary(노랑), 되돌려도 되는 동작은 neutral(진한 색). */
  tone?: 'danger' | 'primary' | 'neutral'
  children?: ReactNode
}

/**
 * 되돌리기 어려운 동작 앞의 확인. 화면 안에 끼워 넣는 패널이다.
 * 실수로 확인하지 않도록 처음 초점은 취소 버튼에 둔다.
 */
export function ConfirmPanel({
  title,
  confirmLabel,
  busy,
  error,
  onConfirm,
  onCancel,
  tone = 'danger',
  children,
}: Props) {
  const id = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    cancelRef.current?.focus()
  }, [])

  return (
    <div
      role="alertdialog"
      className="confirm-panel"
      aria-labelledby={`${id}-title`}
      aria-describedby={children ? `${id}-body` : undefined}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel()
      }}
    >
      <p id={`${id}-title`} className="confirm-title">
        {title}
      </p>
      {children && <p id={`${id}-body`}>{children}</p>}
      {error && (
        <p role="alert" className="alert">
          {error.message}
        </p>
      )}
      <div className="confirm-actions">
        <button type="button" className="secondary" ref={cancelRef} onClick={onCancel}>
          취소
        </button>
        <button type="button" className={tone === 'primary' ? 'primary' : tone === 'neutral' ? 'neutral' : 'danger'} disabled={busy} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </div>
  )
}
