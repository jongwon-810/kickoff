import { useState } from 'react'
import { Link } from 'react-router'
import { useTeamGames } from '../api/game'
import { useMyTeams, type MyTeam } from '../api/team'
import { GameCard } from '../components/GameCard'
import { LoadError } from '../components/LoadError'
import { PageHeader } from '../components/PageHeader'
import { splitActive } from './gameRules'

/**
 * 우리 팀의 경기. 팀원이면 역할과 관계없이 보고, 팀이 여러 개면 위의 칩으로 팀을 고른다.
 * 결과를 입력해야 하는 경기는 예정 경기보다 위에 모은다.
 */
export function GamesPage() {
  const myTeams = useMyTeams()
  const [selectedId, setSelectedId] = useState<number | null>(null)

  let body
  if (myTeams.isError) {
    body = <LoadError error={myTeams.error} onRetry={() => myTeams.refetch()} />
  } else if (!myTeams.data) {
    body = <p>불러오는 중…</p>
  } else if (myTeams.data.length === 0) {
    body = (
      <>
        <p>팀을 만들면 다른 팀과 경기를 잡을 수 있어요.</p>
        <Link to="/teams/new" className="button-link">
          팀 만들기
        </Link>
      </>
    )
  } else {
    const teams = myTeams.data
    const team = teams.find((candidate) => candidate.id === selectedId) ?? teams[0]
    body = (
      <>
        {teams.length > 1 && (
          <div className="team-chips" role="group" aria-label="팀 선택">
            {teams.map((candidate) => (
              <button
                key={candidate.id}
                type="button"
                className="chip"
                aria-pressed={candidate.id === team.id}
                onClick={() => setSelectedId(candidate.id)}
              >
                {candidate.name}
              </button>
            ))}
          </div>
        )}
        <TeamGames key={team.id} team={team} />
      </>
    )
  }

  return (
    <>
      <PageHeader title="경기" />
      <div className="page-body games-page">{body}</div>
    </>
  )
}

type Tab = 'active' | 'past'

function TeamGames({ team }: { team: MyTeam }) {
  const active = useTeamGames(team.id, 'ACTIVE')
  const past = useTeamGames(team.id, 'PAST')
  const [tab, setTab] = useState<Tab>('active')
  // 화면을 연 시각을 기준으로 예정·결과 대기를 나눈다. 렌더마다 바뀌지 않게 처음 한 번만 얻는다.
  const [now] = useState(() => new Date())
  // 탭 이름에 붙는 숫자는 결과를 입력하거나 확인해야 하는 경기다.
  const waiting = active.data ? splitActive(active.data.items, now).awaiting.length : 0

  return (
    <>
      <div className="segmented" role="tablist" aria-label="경기 종류">
        <button
          type="button"
          role="tab"
          id="tab-active"
          aria-label={waiting > 0 ? `예정·결과 대기, 결과 대기 ${waiting}건` : undefined}
          aria-selected={tab === 'active'}
          aria-controls="panel-games"
          onClick={() => setTab('active')}
        >
          예정·결과 대기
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
      <div role="tabpanel" id="panel-games" aria-labelledby={`tab-${tab}`} className="game-panel">
        {tab === 'active' ? <ActiveList team={team} query={active} now={now} /> : <PastList team={team} query={past} now={now} />}
      </div>
    </>
  )
}

function ActiveList({ team, query, now }: { team: MyTeam; query: ReturnType<typeof useTeamGames>; now: Date }) {
  if (query.isError) {
    return <LoadError error={query.error} onRetry={() => query.refetch()} />
  }
  if (!query.data) {
    return <p>불러오는 중…</p>
  }
  if (query.data.items.length === 0) {
    return <p>예정된 경기가 없어요.</p>
  }
  const { awaiting, upcoming } = splitActive(query.data.items, now)
  return (
    <>
      {awaiting.length > 0 && (
        <section className="game-group" aria-labelledby="games-awaiting">
          <h2 id="games-awaiting">결과 대기</h2>
          <ul className="game-list">
            {awaiting.map((game) => (
              <GameCard key={game.id} game={game} teamId={team.id} now={now} />
            ))}
          </ul>
        </section>
      )}
      {upcoming.length > 0 && (
        <section className="game-group" aria-labelledby="games-upcoming">
          <h2 id="games-upcoming">예정</h2>
          <ul className="game-list">
            {upcoming.map((game) => (
              <GameCard key={game.id} game={game} teamId={team.id} now={now} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function PastList({ team, query, now }: { team: MyTeam; query: ReturnType<typeof useTeamGames>; now: Date }) {
  if (query.isError) {
    return <LoadError error={query.error} onRetry={() => query.refetch()} />
  }
  if (!query.data) {
    return <p>불러오는 중…</p>
  }
  if (query.data.items.length === 0) {
    return <p>지난 경기가 없어요.</p>
  }
  return (
    <ul className="game-list">
      {query.data.items.map((game) => (
        <GameCard key={game.id} game={game} teamId={team.id} now={now} />
      ))}
    </ul>
  )
}
