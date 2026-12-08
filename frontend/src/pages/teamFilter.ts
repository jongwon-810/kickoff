import type { MyTeam } from '../api/team'

/** 고른 팀의 위치. 고르지 않았거나 고른 팀이 더는 내 팀이 아니면 -1(전체). */
export function selectedTeamIndex(teams: MyTeam[], value: string) {
  return value ? teams.findIndex((team) => String(team.id) === value) : -1
}

/** 팀 배열과 같은 순서의 조회 결과를 고른 팀 하나로 줄인다. 전체면 그대로 돌려준다. */
export function narrowToTeam<T>(teams: MyTeam[], queries: T[], value: string) {
  const index = selectedTeamIndex(teams, value)
  if (index < 0) return { teams, queries }
  return { teams: [teams[index]], queries: [queries[index]] }
}
