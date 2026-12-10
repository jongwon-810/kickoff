import { useEffect, useRef, type ReactNode } from 'react'

type SheetProps = {
  /** 여는 버튼의 `aria-controls`가 가리키는 id. */
  id: string
  /** 아래 버튼의 글. 지금 조건의 결과 수를 말하는 것이 좋다. */
  resultLabel: string
  onReset: () => void
  onClose: () => void
  children: ReactNode
}

/**
 * 모든 탭의 필터가 같이 쓰는 바텀시트. 제목·닫기·초기화·결과 버튼을 갖고, 조건 칸은 children이 채운다.
 * 조건을 바꾸면 바로 뒤의 목록에 반영되고, 아래 버튼은 시트를 닫는다. Esc나 바깥을 눌러도 닫힌다.
 */
export function FilterSheet({ id, resultLabel, onReset, onClose, children }: SheetProps) {
  const sheet = useRef<HTMLDivElement>(null)

  useEffect(() => {
    sheet.current?.focus()
  }, [])

  return (
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={sheet}
        id={id}
        className="sheet filter-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
        }}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <div className="filter-sheet-head">
          <h2 id={`${id}-title`} className="sheet-title">
            필터
          </h2>
          <button type="button" className="filter-sheet-close" aria-label="닫기" onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {children}

        <div className="sheet-actions">
          <button type="button" className="secondary" onClick={onReset}>
            초기화
          </button>
          <button type="button" className="primary" onClick={onClose}>
            {resultLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

/** 조건 한 칸. 이름표와 고르는 곳을 묶는다. */
export function FilterGroup({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="field">
      <span className="field-label" id={id}>
        {label}
      </span>
      <div className="filter-segments" role="group" aria-labelledby={id}>
        {children}
      </div>
    </div>
  )
}

/** 하나만 고르는 칸의 한 선택지. */
export function Segment({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" className="filter-segment" aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  )
}
