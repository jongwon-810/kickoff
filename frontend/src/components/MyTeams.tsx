import { Link } from 'react-router'
import type { useMyTeams } from '../api/team'
import { ROLE_LABELS } from '../pages/teamRules'

/** 내 정보의 내 팀 목록. 팀이 없으면 팀 시작 화면으로 안내한다. */
export function MyTeams({ query }: { query: ReturnType<typeof useMyTeams> }) {
  const { data, isError, error, refetch } = query

  if (isError) {
    return (
      <section className="my-teams">
        <p role="alert" className="alert">
          {error.message}
        </p>
        <button type="button" className="secondary" onClick={() => refetch()}>
          다시 시도
        </button>
      </section>
    )
  }
  if (!data) {
    return null
  }
  if (data.length === 0) {
    return (
      <section className="notice-card">
        <p>아직 팀이 없어요.</p>
        <Link to="/teams/join" className="button-link">
          팀 시작하기
        </Link>
      </section>
    )
  }
  return (
    <section className="my-teams" aria-labelledby="my-teams-title">
      <div className="section-title">
        <h2 id="my-teams-title">내 팀</h2>
        <Link to="/teams/join" className="pill-link">
          팀 추가
        </Link>
      </div>
      <ul className="team-cards">
        {data.map((team) => (
          <li key={team.id}>
            <Link to={`/teams/${team.id}`} className="team-card">
              <strong>{team.name}</strong>
              <span>
                {ROLE_LABELS[team.role]} · {team.region}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
