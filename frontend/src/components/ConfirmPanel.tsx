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
  /** 설명 아래 회색 상자에 보이는 확인할 내용(경기 일시·구장처럼 무엇에 대한 확인인지). */
  summary?: ReactNode
  children?: ReactNode
}

/**
 * 되돌리기 어려운 동작 앞의 확인. 화면 가운데에 뜨는 팝업이고 뒤 화면은 어두워진다.
 * 실수로 확인하지 않도록 처음 초점은 취소 버튼에 두고, Esc나 바깥을 눌러도 취소한다(요청 중에는 바깥을 눌러도 닫지 않는다).
 */
export function ConfirmPanel({
  title,
  confirmLabel,
  busy,
  error,
  onConfirm,
  onCancel,
  tone = 'danger',
  summary,
  children,
}: Props) {
  const id = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    cancelRef.current?.focus()
  }, [])

  return (
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel()
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        className="sheet sheet-center confirm-dialog"
        aria-labelledby={`${id}-title`}
        aria-describedby={children ? `${id}-body` : undefined}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onCancel()
        }}
      >
        <p id={`${id}-title`} className="confirm-title">
          {title}
        </p>
        {children && (
          <p id={`${id}-body`} className="confirm-body">
            {children}
          </p>
        )}
        {summary && <div className="confirm-summary">{summary}</div>}
        {error && (
          <p role="alert" className="alert">
            {error.message}
          </p>
        )}
        <div className="confirm-actions">
          <button type="button" className="secondary" ref={cancelRef} onClick={onCancel}>
            취소
          </button>
          <button
            type="button"
            className={tone === 'primary' ? 'primary' : tone === 'neutral' ? 'neutral' : 'danger'}
            disabled={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
