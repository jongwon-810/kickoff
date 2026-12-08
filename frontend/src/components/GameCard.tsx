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
import { waGwa } from '../pages/josa'
import { formatMatchParts, formatMatchRange, formatMatchTime } from '../pages/postRules'

type Props = {
  game: MineGame
  now: Date
  /** 팀이 둘 이상일 때만 우리 팀 이름을 카드에 보인다. */
  showTeam: boolean
}

/**
 * 경기 한 건. 결과 대기(해야 할 일을 문장으로 쓴 카드), 예정(한 줄 목록), 지난 경기(승무패와 스코어) 세 모양이다.
 * 결과 대기와 예정은 왼쪽에 날짜·시각 열이 있고, 어느 쪽이든 카드 전체가 경기 상세로 링크된다.
 */
export function GameCard({ game, now, showTeam }: Props) {
  const kind = game.status !== 'SCHEDULED' ? 'past' : isAwaitingResult(game, now) ? 'awaiting' : 'upcoming'
  if (kind === 'past') return <PastCard game={game} showTeam={showTeam} />
  return kind === 'awaiting' ? (
    <AwaitingCard game={game} now={now} showTeam={showTeam} />
  ) : (
    <UpcomingRow game={game} now={now} showTeam={showTeam} />
  )
}

/** 왼쪽 날짜·시각 열. 눈에만 보이는 장식이라, 읽는 글은 카드 안에 따로 둔다(시각 포함 한 줄). */
function When({ matchAt }: { matchAt: string }) {
  const { date, time } = formatMatchParts(matchAt)
  return (
    <span className="game-when" aria-hidden="true">
      <span>{date}</span>
      <strong>{time}</strong>
    </span>
  )
}

/** 상대와 스코어 제안 상태에 따른 결과 대기 카드의 문장 제목. */
function awaitingTitle(game: MineGame, opponent: string) {
  switch (game.resultStatus) {
    case 'PROPOSED':
      return `${opponent}전 스코어가 제안됐어요`
    case 'DISPUTED':
      return `${opponent}전 스코어에 이의가 제기됐어요`
    default:
      return `${opponent}전 결과를 알려 주세요`
  }
}

/** 끝났지만 결과가 확정되지 않은 경기. 위에 상태, 문장 제목, 구장, 아래에 내가 할 일 버튼이 있다. */
function AwaitingCard({ game, now, showTeam }: Props) {
  const { mine, opponent } = sides(game, game.myTeam.id)
  const { note, cta } = awaitingNote(game, now)
  const warn = game.resultStatus !== 'PROPOSED'

  return (
    <li className="game-row">
      <When matchAt={game.matchAt} />
      <Link to={`/games/${game.id}`} className="game-sentence">
        <span className="game-sentence-body">
          {showTeam && <span className="game-team">{mine.name}</span>}
          <span className={warn ? 'game-note warn' : 'game-note'}>{note}</span>
          <strong className="game-sentence-title">
            <span className="sr-only">{formatMatchRange(game.matchAt, durationMin(game))} </span>
            {awaitingTitle(game, opponent.name)}
          </strong>
          <span className="game-meta">{game.stadium.name}</span>
        </span>
        <span className={game.resultStatus === 'DISPUTED' ? 'game-sentence-cta outline' : 'game-sentence-cta'}>
          {cta}
        </span>
      </Link>
    </li>
  )
}

/** 아직 끝나지 않은 경기. 한 줄로 날짜·시각, 상대 문장, 구장, D-day가 보인다. 가까운 경기(7일 안)는 D-day가 노랗다. */
function UpcomingRow({ game, now, showTeam }: Props) {
  const { mine, opponent } = sides(game, game.myTeam.id)
  const badge = upcomingBadge(game, now)
  const days = /^D-(\d+)$/.exec(badge)
  const soon = !days || Number(days[1]) <= 7

  return (
    <li>
      <Link to={`/games/${game.id}`} className="game-flat-link">
        <When matchAt={game.matchAt} />
        <span className="game-flat-info">
          {showTeam && <span className="game-team">{mine.name}</span>}
          <strong className="game-flat-title">
            <span className="sr-only">{formatMatchRange(game.matchAt, durationMin(game))} </span>
            {`${opponent.name}${waGwa(opponent.name)} 경기가 있어요`}
          </strong>
          <span className="game-meta">{game.stadium.name}</span>
        </span>
        <span className={soon ? 'game-dday soon' : 'game-dday'}>{badge}</span>
      </Link>
    </li>
  )
}

/** 끝났거나 취소된 경기. 우리 팀 기준 승무패와 스코어를 보인다. */
function PastCard({ game, showTeam }: { game: MineGame; showTeam: boolean }) {
  const { mine, opponent } = sides(game, game.myTeam.id)
  const outcome = outcomeOf(game, game.myTeam.id)

  return (
    <li className="game-card">
      <Link to={`/games/${game.id}`} className="game-card-link">
        <div className="game-card-main">
          <span className={`game-outcome outcome-${outcome.toLowerCase()}`}>{OUTCOME_LABELS[outcome]}</span>
          <span className="game-card-info">
            {showTeam && <span className="req-card-me game-card-mine">{mine.name}</span>}
            <strong className="game-card-title">vs {opponent.name}</strong>
            <span className="game-card-meta">{formatMatchTime(game.matchAt)}</span>
            <span className="game-card-meta">{game.stadium.name}</span>
          </span>
          <span className="game-card-score">{myScoreText(game, game.myTeam.id) ?? '—'}</span>
          <span className="game-card-arrow" aria-hidden="true">
            ›
          </span>
        </div>
      </Link>
    </li>
  )
}
