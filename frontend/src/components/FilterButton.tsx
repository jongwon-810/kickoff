import type { Ref } from 'react'

type Props = {
  /** 걸어 둔 조건의 수. 0이면 숫자를 붙이지 않는다. */
  count: number
  open: boolean
  /** 여는 시트의 id. */
  controls: string
  onClick: () => void
  ref?: Ref<HTMLButtonElement>
}

/** 목록 위 오른쪽의 필터 버튼. 누르면 필터 시트가 열린다. */
export function FilterButton({ count, open, controls, onClick, ref }: Props) {
  return (
    <button
      ref={ref}
      type="button"
      className="filter-button"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onClick}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
        <circle cx="16" cy="7" r="2" />
        <circle cx="8" cy="17" r="2" />
      </svg>
      필터
      {count > 0 && (
        <>
          {' '}
          <span className="filter-count">{count}</span>
        </>
      )}
    </button>
  )
}
