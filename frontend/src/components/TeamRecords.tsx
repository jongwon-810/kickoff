import { useTeamReputation, type MyTeam } from '../api/team'

/** 지난 경기 맨 위의 팀별 전적. 팀이 여럿이어도 합치지 않고 팀마다 한 줄씩 보인다. */
export function TeamRecords({ teams }: { teams: MyTeam[] }) {
  return (
    <section className="team-records" aria-labelledby="team-records-title">
      <h2 id="team-records-title">팀별 전적</h2>
      <ul>
        {teams.map((team) => (
          <TeamRecordRow key={team.id} team={team} />
        ))}
      </ul>
    </section>
  )
}

/** 전적은 팀 평판 조회의 승·무·패다. 불러오는 중이거나 실패하면 숫자 자리를 비워 두고 목록은 그대로 둔다. */
function TeamRecordRow({ team }: { team: MyTeam }) {
  const { data } = useTeamReputation(team.id)
  const played = data ? data.wins + data.draws + data.losses : 0
  const percent = (count: number) => `${(count / played) * 100}%`

  return (
    <li>
      <div className="team-record-head">
        <span>
          <span className="req-card-me team-record-name">{team.name}</span>
          {played > 0 && <span className="team-record-games"> {played}경기</span>}
        </span>
        <span className="team-record-text">
          {!data ? '—' : played === 0 ? '아직 경기가 없어요' : `${data.wins}승 ${data.draws}무 ${data.losses}패`}
        </span>
      </div>
      {data && played > 0 && (
        <div className="team-record-bar" aria-hidden="true">
          <span className="bar-win" style={{ width: percent(data.wins) }} />
          <span className="bar-draw" style={{ width: percent(data.draws) }} />
        </div>
      )}
    </li>
  )
}
