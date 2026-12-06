import { Link } from 'react-router'
import type { Game } from '../api/game'
import { durationMin, scoreText, statusText } from '../pages/gameRules'
import { formatMannerScore, formatMatchRange } from '../pages/postRules'

/** 경기 한 건. 내 팀의 상대를 앞에 보이고 상세로 링크한다. */
export function GameCard({ game, teamId, now }: { game: Game; teamId: number; now: Date }) {
  const opponent = game.home.id === teamId ? game.away : game.home
  const score = scoreText(game)

  return (
    <li className="game-card">
      <Link to={`/games/${game.id}`} className="game-card-link">
        <div className="request-head">
          <strong>{opponent.name}</strong>
          <span className={`request-status status-${game.status.toLowerCase()}`}>{statusText(game, now)}</span>
        </div>
        <p className="team-meta">{formatMatchRange(game.matchAt, durationMin(game))}</p>
        <p className="team-meta">{game.stadium.name}</p>
        <p className="team-meta">
          매너 {formatMannerScore(opponent.mannerScore)} · 노쇼 {opponent.noShowCount}
        </p>
        {score && <p className="game-score">{score}</p>}
      </Link>
    </li>
  )
}
