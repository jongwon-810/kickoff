import { useState } from 'react'
import { Link } from 'react-router'
import { GAME_PAGE_SIZE, useTeamsGames } from '../api/game'
import { useMyTeams, type MyTeam } from '../api/team'
import { GameCard } from '../components/GameCard'
import { LoadError } from '../components/LoadError'
import { PageHeader } from '../components/PageHeader'
import { Skeleton, StateCard } from '../components/StateCard'
import { TeamRecords } from '../components/TeamRecords'
import { TeamFilter } from '../components/TeamFilter'
import { mergeGames, splitActive, type MineGame } from './gameRules'
import { monthLabel } from './postRules'
import { narrowToTeam } from './teamFilter'

/** 지난 경기는 처음에 이만큼만 보이고 "더 보기"로 늘린다. */
const PAST_STEP = 10

/**
 * 우리 팀의 경기. 팀원이면 역할과 관계없이 보고, 팀이 여러 개면 처음에는 한 목록에 섞어 보이고 드롭다운으로 한 팀만 고를 수 있다.
 * 결과를 입력해야 하는 경기는 예정 경기보다 위에 모은다.
 */
export function GamesPage() {
  const myTeams = useMyTeams()

  let body
  if (myTeams.isError) {
    body = <LoadError error={myTeams.error} onRetry={() => myTeams.refetch()} />
  } else if (!myTeams.data) {
    body = <Skeleton label="경기를 불러오는 중" />
  } else if (myTeams.data.length === 0) {
    body = (
      <StateCard
        title="아직 팀이 없어요"
        picture
        action={
          <Link to="/teams/new" className="button-link primary">
            팀 만들기
          </Link>
        }
      >
        팀을 만들면 다른 팀과 경기를 잡을 수 있어요.
      </StateCard>
    )
  } else {
    body = <TeamsGames teams={myTeams.data} />
  }

  return (
    <>
      <PageHeader title="경기" />
      <div className="page-body games-page">{body}</div>
    </>
  )
}

type Tab = 'active' | 'past'
type GamesQuery = ReturnType<typeof useTeamsGames>[number]

/** 팀별 조회를 한 상태로 합친다. 한 팀이 실패해도 나머지 팀의 경기는 그대로 보인다. */
function summarize(teams: MyTeam[], queries: GamesQuery[]) {
  const failed = queries.flatMap((query, index) => (query.isError ? [{ team: teams[index], query }] : []))
  const loaded = queries.filter((query) => query.data)
  const pending = queries.length > loaded.length + failed.length
  const truncated = loaded.some((query) => query.data!.totalElements > GAME_PAGE_SIZE)
  return { failed, pending, truncated }
}

function TeamsGames({ teams }: { teams: MyTeam[] }) {
  const ids = teams.map((team) => team.id)
  const active = useTeamsGames(ids, 'ACTIVE')
  const past = useTeamsGames(ids, 'PAST')
  const [tab, setTab] = useState<Tab>('active')
  // 화면을 연 시각을 기준으로 예정·결과 대기를 나눈다. 렌더마다 바뀌지 않게 처음 한 번만 얻는다.
  const [now] = useState(() => new Date())
  // 팀이 여러 개면 한 팀의 경기만 골라 볼 수 있다. 빈 값은 모든 팀.
  const [teamId, setTeamId] = useState('')
  // 탭 이름에 붙는 숫자는 결과를 입력하거나 확인해야 하는 경기다. 고른 팀과 관계없이 모든 팀 몫을 센다.
  const waiting = splitActive(mergeGames(teams, active, 'asc'), now).awaiting.length
  // 고른 팀의 경기만 보이고, 필터 줄과 시트의 버튼은 지금 보이는 경기 수를 말한다.
  const shown = narrowToTeam(teams, tab === 'active' ? active : past, teamId)
  const shownCount = shown.queries.some((query) => query.data) ? mergeGames(shown.teams, shown.queries, 'asc').length : undefined

  return (
    <>
      <div className="post-tabs" role="tablist" aria-label="경기 종류">
        <button
          type="button"
          role="tab"
          id="tab-active"
          aria-label={waiting > 0 ? `진행 중, 결과 대기 ${waiting}건` : undefined}
          aria-selected={tab === 'active'}
          aria-controls="panel-games"
          onClick={() => setTab('active')}
        >
          진행 중
          {waiting > 0 && <span className="count-badge">{waiting}</span>}
        </button>
        <button
          type="button"
          role="tab"
          id="tab-past"
          aria-selected={tab === 'past'}
          aria-controls="panel-games"
          onClick={() => setTab('past')}
        >
          지난 경기
        </button>
      </div>
      <TeamFilter teams={teams} value={teamId} onChange={setTeamId} noun="경기" count={shownCount} />
      <div role="tabpanel" id="panel-games" aria-labelledby={`tab-${tab}`} className="game-panel">
        {tab === 'active' ? <ActiveList {...shown} now={now} /> : <PastList {...shown} now={now} />}
      </div>
    </>
  )
}

function FailedTeams({ teams, failed }: { teams: MyTeam[]; failed: { team: MyTeam; query: GamesQuery }[] }) {
  return (
    <>
      {failed.map(({ team, query }) => (
        <div key={team.id} role="alert" className="req-error">
          <p className="req-error-title">
            {teams.length > 1 ? `${team.name}의 경기를 불러오지 못했어요` : '경기를 불러오지 못했어요'}
          </p>
          <p className="hint">{query.error?.message}</p>
          <button type="button" className="secondary small" onClick={() => query.refetch()}>
            다시 시도
          </button>
        </div>
      ))}
    </>
  )
}

function ActiveList({ teams, queries, now }: { teams: MyTeam[]; queries: GamesQuery[]; now: Date }) {
  const { failed, pending, truncated } = summarize(teams, queries)
  const games = mergeGames(teams, queries, 'asc')
  const { awaiting, upcoming } = splitActive(games, now)

  if (pending && games.length === 0 && failed.length === 0) {
    return <Skeleton label="경기를 불러오는 중" />
  }
  return (
    <>
      <FailedTeams teams={teams} failed={failed} />
      {games.length === 0 && !pending && failed.length === 0 && (
        <StateCard
          title="예정된 경기가 없어요"
          picture
          action={
            <Link to="/" className="button-link primary">
              모집글 보러 가기
            </Link>
          }
        >
          모집글에서 상대 팀을 찾아 신청해 보세요.
        </StateCard>
      )}
      {awaiting.length > 0 && (
        <section className="game-group" aria-labelledby="games-awaiting">
          <div className="game-group-head">
            <div className="game-group-title">
              <h2 id="games-awaiting">결과 대기</h2>
              <span className="game-group-count">{awaiting.length}</span>
            </div>
            <span>먼저 처리해 주세요</span>
          </div>
          <ul className="agenda">
            {awaiting.map((game) => (
              <GameCard key={game.id} game={game} now={now} showTeam={teams.length > 1} />
            ))}
          </ul>
        </section>
      )}
      {upcoming.length > 0 && (
        <section className="game-group" aria-labelledby="games-upcoming">
          <div className="game-group-head">
            <div className="game-group-title">
              <h2 id="games-upcoming">예정</h2>
              <span className="game-group-count">{upcoming.length}</span>
            </div>
          </div>
          <ul className="agenda">
            {upcoming.map((game) => (
              <GameCard key={game.id} game={game} now={now} showTeam={teams.length > 1} />
            ))}
          </ul>
        </section>
      )}
      {truncated && <p className="hint">팀마다 최근 {GAME_PAGE_SIZE}건만 보여요.</p>}
    </>
  )
}

/** 시간순으로 놓인 경기를 달마다 묶는다. */
function groupByMonth(games: MineGame[], now: Date) {
  const groups: { month: string; games: MineGame[] }[] = []
  for (const game of games) {
    const month = monthLabel(game.matchAt, now)
    const last = groups.at(-1)
    if (last?.month === month) last.games.push(game)
    else groups.push({ month, games: [game] })
  }
  return groups
}

function PastList({ teams, queries, now }: { teams: MyTeam[]; queries: GamesQuery[]; now: Date }) {
  const { failed, pending, truncated } = summarize(teams, queries)
  const games = mergeGames(teams, queries, 'desc')
  const [shown, setShown] = useState(PAST_STEP)

  if (pending && games.length === 0 && failed.length === 0) {
    return <Skeleton label="경기를 불러오는 중" />
  }
  return (
    <>
      <FailedTeams teams={teams} failed={failed} />
      <TeamRecords teams={teams} />
      {games.length === 0 && !pending && failed.length === 0 && (
        <StateCard title="지난 경기가 없어요" picture>
          경기가 끝나면 여기에 쌓여요.
        </StateCard>
      )}
      {games.length > 0 && (
        <section className="game-group" aria-labelledby="games-past">
          <div className="game-group-head">
            <div className="game-group-title">
              <h2 id="games-past">지난 경기</h2>
              <span className="game-group-count">{games.length}</span>
            </div>
          </div>
          {groupByMonth(games.slice(0, shown), now).map(({ month, games }) => (
            <div key={month} className="game-month">
              <h3>{month}</h3>
              <ul className="agenda">
                {games.map((game) => (
                  <GameCard key={game.id} game={game} now={now} showTeam={teams.length > 1} />
                ))}
              </ul>
            </div>
          ))}
          {shown < games.length && (
            <button type="button" className="secondary" onClick={() => setShown(shown + PAST_STEP)}>
              더 보기
            </button>
          )}
        </section>
      )}
      {truncated && <p className="hint">팀마다 최근 {GAME_PAGE_SIZE}건만 보여요.</p>}
    </>
  )
}
