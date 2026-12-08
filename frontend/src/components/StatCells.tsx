import type { ReactNode } from 'react'

export type StatCell = {
  label: string
  value: ReactNode
  /** dark는 강조 칸, warn은 값을 경고 색으로, muted는 값이 숫자가 아닌 안내 문구일 때. */
  tone?: 'dark' | 'warn' | 'muted'
}

/** 라벨 위, 숫자 아래의 작은 칸 줄. 평판과 전적처럼 숫자 몇 개를 한눈에 보여 준다. */
export function StatCells({ cells, columns = cells.length }: { cells: StatCell[]; columns?: number }) {
  return (
    <div className="stat-cells" data-count={columns} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {cells.map((cell) => (
        <div key={cell.label} className="stat-cell" data-tone={cell.tone}>
          <span className="stat-cell-label">{cell.label}</span>
          <span className="stat-cell-value">{cell.value}</span>
        </div>
      ))}
    </div>
  )
}
