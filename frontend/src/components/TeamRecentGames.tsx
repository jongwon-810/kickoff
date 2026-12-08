import type { TeamProfile } from '../api/team'
import { formatShortDate, RESULT_LABELS } from '../pages/teamRules'

/** 최근에 끝난 경기 세 건. 결과는 이 팀 기준이다. 없으면 한 줄 안내만 둔다. */
export function TeamRecentGames({ games }: { games: TeamProfile['recentGames'] }) {
  return (
    <section className="card team-recent" aria-labelledby="team-recent-title">
      <div className="team-recent-head">
        <h2 id="team-recent-title">최근 경기</h2>
        {games.length > 0 && <span>최근 {games.length}경기</span>}
      </div>
      {games.length === 0 ? (
        <p className="team-note">치른 경기가 아직 없어요.</p>
      ) : (
        <ul>
          {games.map((game) => (
            <li key={game.gameId}>
              <span className="team-recent-date">{formatShortDate(game.matchAt)}</span>
              <span className="team-recent-vs">vs {game.opponentName}</span>
              <span className="team-recent-result" data-result={game.result}>
                {RESULT_LABELS[game.result]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
