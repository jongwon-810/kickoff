import type { MyTeam } from '../api/team'

/**
 * 팀이 둘 이상일 때 한 팀의 것만 골라 보는 드롭다운. 팀이 하나면 아무것도 그리지 않는다.
 * `value`가 빈 문자열이면 모든 팀이다.
 */
export function TeamFilter({
  teams,
  value,
  onChange,
}: {
  teams: MyTeam[]
  value: string
  onChange: (teamId: string) => void
}) {
  if (teams.length < 2) return null
  return (
    <div className="team-filter">
      <label className="pill-select" data-active={value ? 'true' : undefined}>
        <span className="sr-only">팀 선택</span>
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">전체 팀</option>
          {teams.map((team) => (
            <option key={team.id} value={String(team.id)}>
              {team.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
