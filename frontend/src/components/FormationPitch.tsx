import { formationRows } from '../pages/teamRules'

const WIDTH = 326
const HEIGHT = 186

/**
 * 포메이션을 가로 경기장에 점으로 그린다. 왼쪽 골대가 우리 쪽이고, 골키퍼는 흰 점, 나머지는 노란 점이다.
 * 점의 자리는 줄 수와 줄마다의 인원으로만 정한다.
 */
export function FormationPitch({ formation, height = HEIGHT }: { formation: string; height?: number }) {
  const rows = formationRows(formation)
  const columnX = (index: number) => Math.round(WIDTH * (0.09 + (0.82 * index) / (rows.length - 1)))
  const mid = height / 2
  return (
    <svg
      className="pitch"
      viewBox={`0 0 ${WIDTH} ${height}`}
      role="img"
      aria-label={`${formation} 포메이션`}
    >
      <g className="pitch-lines">
        <rect x="1" y="1" width={WIDTH - 2} height={height - 2} rx="6" />
        <path d={`M${WIDTH / 2} 1V${height - 1}`} />
        <circle cx={WIDTH / 2} cy={mid} r="26" />
        <rect x="1" y={mid - 44} width="46" height="88" />
        <rect x="1" y={mid - 20} width="18" height="40" />
        <rect x={WIDTH - 47} y={mid - 44} width="46" height="88" />
        <rect x={WIDTH - 19} y={mid - 20} width="18" height="40" />
      </g>
      {rows.map((count, column) =>
        Array.from({ length: count }, (_, row) => (
          <circle
            key={`${column}-${row}`}
            className={column === 0 ? 'pitch-dot is-keeper' : 'pitch-dot'}
            cx={columnX(column)}
            cy={Math.round((height * (row + 1)) / (count + 1))}
            r="11"
          />
        )),
      )}
    </svg>
  )
}
