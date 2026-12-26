import type { ReactNode } from 'react'
import { Link } from 'react-router'
import {
  awaitingNote,
  durationMin,
  isAwaitingResult,
  myScoreText,
  OUTCOME_LABELS,
  outcomeOf,
  sides,
  type MineGame,
} from '../pages/gameRules'
import { formatDuration, formatMatchDate } from '../pages/postRules'
import { AgendaDate } from './AgendaDate'

type Props = {
  game: MineGame
  now: Date
  /** 팀이 둘 이상일 때만 우리 팀 이름을 보인다. */
  showTeam: boolean
}

/**
 * 경기 한 건. 왼쪽은 날짜, 오른쪽은 시각·상대·구장이고 한 줄 전체가 경기 상세로 링크된다.
 * 결과 대기는 아래에 지금 상태와 할 일이, 지난 경기는 오른쪽에 스코어와 승무패가 붙는다.
 */
export function GameCard({ game, now, showTeam }: Props) {
  if (game.status !== 'SCHEDULED') return <PastRow game={game} now={now} showTeam={showTeam} />
  if (isAwaitingResult(game, now)) return <AwaitingRow game={game} now={now} showTeam={showTeam} />
  return <UpcomingRow game={game} now={now} showTeam={showTeam} />
}

type RowProps = { game: MineGame; now: Date; hideMonth?: boolean; children: ReactNode }

function Row({ game, now, hideMonth, children }: RowProps) {
  return (
    <li className="agenda-day">
      <div className="agenda-head">
        <AgendaDate matchAt={game.matchAt} now={now} hideMonth={hideMonth} />
      </div>
      <Link to={`/games/${game.id}`} className="post-row">
        <span className="sr-only">{formatMatchDate(game.matchAt)}</span>
        {children}
      </Link>
    </li>
  )
}

/** "새벽이슬FC vs 노원불도저". 우리 팀이 앞이고, 굵은 쪽이 상대다. */
function Teams({ game, showTeam }: Pick<Props, 'game' | 'showTeam'>) {
  const { mine, opponent } = sides(game, game.myTeam.id)
  return (
    <span className="post-row-team">
      {showTeam && <span>{mine.name}</span>}
      {/* 이름이 길어도 "vs"만 앞줄에 남지 않게 줄바꿈 없는 빈칸으로 잇는다. */}
      <span className="post-row-name">{`vs\u00a0${opponent.name}`}</span>
    </span>
  )
}

/** 끝났지만 결과가 확정되지 않은 경기. */
function AwaitingRow({ game, now, showTeam }: Props) {
  const { note, cta } = awaitingNote(game, now)
  return (
    <Row game={game} now={now}>
      <span className="post-row-top">
        <strong>{formatDuration(game.matchAt, durationMin(game))}</strong>
      </span>
      <Teams game={game} showTeam={showTeam} />
      <span>{game.stadium.name}</span>
      <span className="game-todo">
        <span className={game.resultStatus === 'DISPUTED' ? 'game-note warn' : 'game-note'}>{note}</span>
        <span className="game-cta">{cta}</span>
      </span>
    </Row>
  )
}

/** 아직 끝나지 않은 경기. 뛰고 있는 시간이면 표시를 붙인다. */
function UpcomingRow({ game, now, showTeam }: Props) {
  const playing = Date.parse(game.matchAt) <= now.getTime()
  return (
    <Row game={game} now={now}>
      <span className="post-row-top">
        <strong>{formatDuration(game.matchAt, durationMin(game))}</strong>
        {playing && <span className="game-outcome outcome-win">경기 중</span>}
      </span>
      <Teams game={game} showTeam={showTeam} />
      <span>{game.stadium.name}</span>
    </Row>
  )
}

/** 끝났거나 취소된 경기. 월별 제목 아래에 놓인다. 스코어는 우리 팀이 앞이다. 점수가 없으면 결과 글자만 둔다. */
function PastRow({ game, now, showTeam }: Props) {
  const outcome = outcomeOf(game, game.myTeam.id)
  const score = outcome === 'CANCELED' ? null : myScoreText(game, game.myTeam.id)
  return (
    <Row game={game} now={now} hideMonth>
      <span className="game-past">
        <span className="game-past-info">
          <Teams game={game} showTeam={showTeam} />
          <span>{game.stadium.name}</span>
        </span>
        <span className="game-result">
          {score && <strong>{score}</strong>}
          <span className={`game-outcome outcome-${outcome.toLowerCase()}`}>{OUTCOME_LABELS[outcome]}</span>
        </span>
      </span>
    </Row>
  )
}
