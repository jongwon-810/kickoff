import { useState } from 'react'
import type { TeamProfile } from '../api/team'
import { formatMatchDate } from '../pages/postRules'
import { RESULT_LABELS } from '../pages/teamRules'
import { AgendaDate } from './AgendaDate'

/** 최근에 끝난 경기 세 건. 결과는 이 팀 기준이다. 없으면 한 줄 안내만 둔다. */
export function TeamRecentGames({ games }: { games: TeamProfile['recentGames'] }) {
  const [now] = useState(() => new Date())
  return (
    <section aria-labelledby="team-recent-title">
      <h2 id="team-recent-title" className="agenda-title">
        최근 경기
      </h2>
      {games.length === 0 ? (
        <p className="team-note team-row">치른 경기가 아직 없어요.</p>
      ) : (
        <ul className="agenda">
          {games.map((game) => (
            <li key={game.gameId} className="agenda-day">
              <div className="agenda-head">
                <AgendaDate matchAt={game.matchAt} now={now} />
              </div>
              <div className="game-past">
                <span className="sr-only">{formatMatchDate(game.matchAt)}</span>
                <span className="game-past-info post-row-name">{`vs\u00a0${game.opponentName}`}</span>
                <span className={`game-outcome outcome-${game.result.toLowerCase()}`}>{RESULT_LABELS[game.result]}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
