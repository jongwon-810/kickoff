import { Link } from 'react-router'
import {
  awaitingNote,
  durationMin,
  isAwaitingResult,
  myScoreText,
  OUTCOME_LABELS,
  outcomeOf,
  sides,
  upcomingBadge,
  type MineGame,
} from '../pages/gameRules'
import { formatDuration, formatMannerScore, formatMatchTime } from '../pages/postRules'
import { MatchDateBlock } from './MatchDateBlock'

type Props = {
  game: MineGame
  now: Date
  /** 팀이 둘 이상일 때만 우리 팀 이름을 카드에 보인다. */
  showTeam: boolean
}

/**
 * 경기 한 건. 결과 대기(안내와 할 일 버튼), 예정(D-day 배지), 지난 경기(승무패와 스코어) 세 모양이다.
 * 우리 팀 이름은 노란 형광펜으로, 상대는 "vs 상대"로 보이고 카드 전체가 상세로 링크된다.
 */
export function GameCard({ game, now, showTeam }: Props) {
  const { mine, opponent } = sides(game, game.myTeam.id)
  const kind = game.status !== 'SCHEDULED' ? 'past' : isAwaitingResult(game, now) ? 'awaiting' : 'upcoming'
  const awaiting = kind === 'awaiting' ? awaitingNote(game, now) : null
  const outcome = kind === 'past' ? outcomeOf(game, game.myTeam.id) : null
  const duration = formatDuration(game.matchAt, durationMin(game))

  return (
    <li className={`game-card game-card-${kind}`}>
      <Link to={`/games/${game.id}`} className="game-card-link">
        {awaiting && <p className="game-card-note">{awaiting.note}</p>}
        <div className="game-card-main">
          {outcome ? (
            <span className={`game-outcome outcome-${outcome.toLowerCase()}`}>{OUTCOME_LABELS[outcome]}</span>
          ) : (
            <MatchDateBlock matchAt={game.matchAt} />
          )}
          <span className="game-card-info">
            {showTeam && <span className="req-card-me game-card-mine">{mine.name}</span>}
            <strong className="game-card-title">vs {opponent.name}</strong>
            {outcome ? (
              <span className="game-card-meta">{formatMatchTime(game.matchAt)}</span>
            ) : (
              <span className="game-card-time">
                <span className="game-card-meta">
                  <span className="sr-only">{formatMatchTime(game.matchAt)} </span>
                  {duration}
                </span>
                {kind === 'upcoming' && <span className="game-dday">{upcomingBadge(game, now)}</span>}
              </span>
            )}
            <span className="game-card-meta">{game.stadium.name}</span>
            {!outcome && (
              <span className="game-card-chips">
                <span className="game-chip">매너 {formatMannerScore(opponent.mannerScore)}</span>
                <span className="game-chip">노쇼 {opponent.noShowCount}</span>
              </span>
            )}
          </span>
          {outcome && <span className="game-card-score">{myScoreText(game, game.myTeam.id) ?? '—'}</span>}
          {outcome && (
            <span className="game-card-arrow" aria-hidden="true">
              ›
            </span>
          )}
        </div>
        {awaiting && (
          <span className="game-card-cta">
            <span>{awaiting.cta}</span>
            <span aria-hidden="true">›</span>
          </span>
        )}
      </Link>
    </li>
  )
}
