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
import { formatDuration, formatMatchDate, teamInitial } from '../pages/postRules'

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

function Team({ team, mine, tag }: { team: PostHost; mine: boolean; tag: string }) {
  return (
    <div className="board-team">
      <span className={mine ? 'board-avatar mine' : 'board-avatar'} aria-hidden="true">
        {teamInitial(team.name)}
      </span>
      <strong className="board-team-name">{team.name}</strong>
      <span className={mine ? 'board-tag mine' : 'board-tag'}>{tag}</span>
    </div>
  )
}

/**
 * 경기 상세의 맨 위 카드. 우리 팀을 왼쪽에 두고 상태·일시·스코어(우리 팀 점수가 앞)를 보여 준다.
 * 제안되거나 이의가 걸린 스코어는 흐리게 두고 "확정 전"을 붙인다. 스코어가 없으면 VS. 뒤에 축구장 선이 옅게 깔린다(장식이라 읽어 주지 않는다).
 */
export function GameScoreboard({ game, now }: { game: GameDetail; now: Date }) {
  const { mine, opponent, mineIsHome } = sides(game, game.viewer.teamId)
  const pill = pillOf(game, now)
  const score = myScoreText(game, game.viewer.teamId)
  const pending = game.status === 'SCHEDULED'
  // 이의가 걸렸다는 말은 바로 아래 안내가 하므로, 배지는 화면 낭독기에만 남긴다.
  const pillHidden = pending && game.resultStatus === 'DISPUTED' && !isNoShowPending(game)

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
        <p role="status" className={pillHidden ? 'sr-only' : `board-pill pill-${pill.tone}`}>
          {pill.text}
        </p>
        <span>{formatMatchDate(game.matchAt)}</span>
        <strong>{formatDuration(game.matchAt, durationMin(game))}</strong>
      </div>
      <div className="board-teams">
        <Team team={mine} mine tag={`우리 팀 · ${mineIsHome ? '홈' : '원정'}`} />
        <div className="board-center">
          {score ? (
            <>
              <span className={pending ? 'board-score is-pending' : 'board-score'}>{score}</span>
              <span className="board-tag">{pending ? '확정 전' : '확정'}</span>
            </>
          ) : (
            <span className="board-vs">VS</span>
          )}
        </div>
        <Team team={opponent} mine={false} tag={mineIsHome ? '원정' : '홈'} />
      </div>
    </section>
  )
}
