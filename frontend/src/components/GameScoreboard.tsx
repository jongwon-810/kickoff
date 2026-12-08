import type { GameDetail } from '../api/game'
import type { PostHost } from '../api/post'
import {
  durationMin,
  isAwaitingResult,
  isNoShowPending,
  myScoreText,
  sides,
  statusText,
  upcomingBadge,
} from '../pages/gameRules'
import { formatMatchRange } from '../pages/postRules'

/** 상태 배지의 모양. 알려야 할 일이 있으면 노랑, 끝났거나 예정이면 흰색, 취소·노쇼는 붉은색이다. */
type Tone = 'accent' | 'plain' | 'danger'

function pillOf(game: GameDetail, now: Date): { text: string; tone: Tone } {
  if (isNoShowPending(game)) {
    return { text: '노쇼 신고 대기', tone: 'accent' }
  }
  if (game.status === 'CANCELED' || game.status === 'NO_SHOW') {
    return { text: statusText(game, now), tone: 'danger' }
  }
  if (game.status === 'FINISHED') {
    return { text: statusText(game, now), tone: 'plain' }
  }
  if (isAwaitingResult(game, now)) {
    return { text: statusText(game, now), tone: 'accent' }
  }
  // 아직 끝나지 않은 예정 경기. "예정"에 D-day를 붙인다.
  return { text: `${statusText(game, now)} · ${upcomingBadge(game, now)}`, tone: 'plain' }
}

/** 보드 아래 한 줄. 누가 제안한 스코어인지, 확정됐는지. */
function captionOf(game: GameDetail) {
  if (game.status === 'FINISHED') {
    return '스코어가 확정됐어요'
  }
  if (game.status === 'SCHEDULED' && game.resultStatus !== 'NONE' && game.resultProposedBy !== null) {
    const proposer = game.resultProposedBy === game.home.id ? game.home : game.away
    return `${proposer.name}의 제안 스코어`
  }
  return null
}

/** 팀 이름의 앞 두 글자. "FC"는 빼고 센다. */
function initials(name: string) {
  return name.replace(/^FC\s+|\s+FC$/, '').slice(0, 2)
}

function Team({ team, mine, tag }: { team: PostHost; mine: boolean; tag: string }) {
  return (
    <div className="board-team">
      <span className={mine ? 'board-avatar mine' : 'board-avatar'} aria-hidden="true">
        {initials(team.name)}
      </span>
      <strong className="board-team-name">{team.name}</strong>
      <span className={mine ? 'board-tag mine' : 'board-tag'}>{tag}</span>
    </div>
  )
}

/**
 * 경기 상세의 맨 위 카드. 우리 팀을 왼쪽에 두고 상태·일시·스코어(우리 팀 점수가 앞)를 보여 준다.
 * 스코어가 없으면 VS. 뒤에 축구장 선이 옅게 깔린다(장식이라 읽어 주지 않는다).
 */
export function GameScoreboard({ game, now }: { game: GameDetail; now: Date }) {
  const { mine, opponent, mineIsHome } = sides(game, game.viewer.teamId)
  const pill = pillOf(game, now)
  const score = myScoreText(game, game.viewer.teamId)
  const caption = captionOf(game)

  return (
    <section className="scoreboard" aria-label="경기 요약">
      <svg className="board-pitch" viewBox="0 0 350 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g className="board-stripes">
          <rect x="0" y="0" width="50" height="250" />
          <rect x="100" y="0" width="50" height="250" />
          <rect x="200" y="0" width="50" height="250" />
          <rect x="300" y="0" width="50" height="250" />
        </g>
        <g className="board-lines">
          <rect x="12" y="12" width="326" height="226" rx="2" />
          <path d="M175 12V238" />
          <circle cx="175" cy="125" r="38" />
          <rect x="12" y="68" width="62" height="114" />
          <rect x="12" y="98" width="24" height="54" />
          <rect x="276" y="68" width="62" height="114" />
          <rect x="314" y="98" width="24" height="54" />
          <path d="M74 97.3A38 38 0 0 1 74 152.7" />
          <path d="M276 97.3A38 38 0 0 0 276 152.7" />
        </g>
        <g className="board-dots">
          <circle cx="175" cy="125" r="2.5" />
          <circle cx="48" cy="125" r="2" />
          <circle cx="302" cy="125" r="2" />
        </g>
      </svg>
      <div className="board-head">
        <p role="status" className={`board-pill pill-${pill.tone}`}>
          {pill.text}
        </p>
        <span className="board-date">{formatMatchRange(game.matchAt, durationMin(game))}</span>
      </div>
      <div className="board-teams">
        <Team team={mine} mine tag={`우리 팀 · ${mineIsHome ? '홈' : '원정'}`} />
        <div className="board-center">
          {score ? <span className="board-score">{score}</span> : <span className="board-vs">VS</span>}
        </div>
        <Team team={opponent} mine={false} tag={mineIsHome ? '원정' : '홈'} />
      </div>
      {caption && <p className="board-caption">{caption}</p>}
    </section>
  )
}
