import type { ReactNode } from 'react'

type StatCell = {
  label: string
  value: ReactNode
  /** warn은 값을 경고 색으로, muted는 값이 숫자가 아닌 안내 문구일 때. */
  tone?: 'warn' | 'muted'
}

/** 숫자 몇 개를 위아래 가는 선 사이에 한 줄로 놓는다. 팀 상세, 팀 팝업, 모집글 상세의 평판에 쓴다. */
export function StatRow({ cells }: { cells: StatCell[] }) {
  return (
    <dl className="stat-row">
      {cells.map((cell) => (
        <div key={cell.label} data-tone={cell.tone}>
          <dt>{cell.label}</dt>
          <dd>{cell.value}</dd>
        </div>
      ))}
    </dl>
  )
}
