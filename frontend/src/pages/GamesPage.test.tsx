import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Game } from '../api/game'
import type { MyTeam } from '../api/team'
import { makeGame } from '../test/gameFixtures'
import { renderRoute } from '../test/renderRoute'
import { makeMyTeam } from '../test/requestFixtures'
import { server } from '../test/server'
import { fakeToken } from '../test/token'

const paged = (items: object[]) => ({ items, page: 0, size: 50, totalElements: items.length })

function loginAs(teams: MyTeam[]) {
  server.use(
    http.post('*/api/v1/auth/reissue', () => HttpResponse.json({ accessToken: fakeToken('2'), expiresIn: 1800 })),
    http.get('*/api/v1/members/me/teams', () => HttpResponse.json(teams)),
    http.get('*/api/v1/posts', () => HttpResponse.json(paged([]))),
  )
}

function teamGames(teamId: number, active: Game[], past: Game[] = []) {
  return http.get(`*/api/v1/teams/${teamId}/games`, ({ request }) => {
    const scope = new URL(request.url).searchParams.get('scope')
    return HttpResponse.json(paged(scope === 'PAST' ? past : active))
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-08T00:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('경기 화면', () => {
  it('팀이 없으면 팀 만들기를 안내한다', async () => {
    loginAs([])

    renderRoute('/games')

    expect(await screen.findByText('팀을 만들면 다른 팀과 경기를 잡을 수 있어요.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '팀 만들기' })).toHaveAttribute('href', '/teams/new')
  })

  it('예정 경기가 없으면 없다고 알려 준다', async () => {
    loginAs([makeMyTeam()])
    server.use(teamGames(20, []))

    renderRoute('/games')

    expect(await screen.findByText('예정된 경기가 없어요.')).toBeInTheDocument()
  })

  it('카드는 상대 팀 이름 일시 구장 상태를 보여 주고 상세로 링크한다', async () => {
    loginAs([makeMyTeam()])
    server.use(teamGames(20, [makeGame({ id: 701 })]))

    renderRoute('/games')

    const link = await screen.findByRole('link', { name: /번개FC/ })
    expect(link).toHaveAttribute('href', '/games/701')
    expect(within(link).getByText(/12\/10 목 10:00/)).toBeInTheDocument()
    expect(within(link).getByText(/손기정체육공원/)).toBeInTheDocument()
    expect(within(link).getByText('예정')).toBeInTheDocument()
    // 내 팀이 원정이므로 상대는 홈 팀이다.
    expect(within(link).queryByText('새벽FC')).not.toBeInTheDocument()
  })

  it('끝났지만 결과가 없는 경기는 결과 대기로 위에 모으고 탭에 수를 붙인다', async () => {
    vi.setSystemTime(new Date('2026-12-10T05:00:00Z'))
    loginAs([makeMyTeam()])
    const waiting = makeGame({ id: 702 })
    const upcoming = makeGame({ id: 703, matchAt: '2026-12-20T01:00:00Z', endAt: '2026-12-20T03:00:00Z' })
    server.use(teamGames(20, [waiting, upcoming]))

    renderRoute('/games')

    const awaitingSection = await screen.findByRole('region', { name: '결과 대기' })
    expect(within(awaitingSection).getByRole('link', { name: /스코어 입력 대기/ })).toHaveAttribute(
      'href',
      '/games/702',
    )
    const upcomingSection = screen.getByRole('region', { name: '예정' })
    expect(within(upcomingSection).getByRole('link')).toHaveAttribute('href', '/games/703')
    expect(screen.getByRole('tab', { name: /예정·결과 대기/ })).toHaveTextContent('1')
  })

  it('지난 경기 탭은 취소됨과 확정 스코어를 보여 준다', async () => {
    loginAs([makeMyTeam()])
    const finished = makeGame({
      id: 704,
      status: 'FINISHED',
      resultStatus: 'CONFIRMED',
      homeScore: 2,
      awayScore: 1,
    })
    const canceled = makeGame({ id: 705, status: 'CANCELED' })
    server.use(teamGames(20, [], [finished, canceled]))

    renderRoute('/games')
    await userEvent.click(await screen.findByRole('tab', { name: '지난 경기' }))

    expect(await screen.findByText('2 : 1')).toBeInTheDocument()
    expect(screen.getByText('취소됨')).toBeInTheDocument()
    expect(screen.getByText('종료')).toBeInTheDocument()
  })

  it('팀이 둘 이상이면 칩으로 팀을 고른다', async () => {
    loginAs([makeMyTeam(), makeMyTeam({ id: 30, name: '노을FC', role: 'MEMBER' })])
    server.use(
      teamGames(20, [makeGame({ id: 706 })]),
      teamGames(30, [makeGame({ id: 707, home: { ...makeGame().home, id: 30, name: '노을FC' } })]),
    )

    renderRoute('/games')
    expect(await screen.findByRole('link', { name: /번개FC/ })).toHaveAttribute('href', '/games/706')
    await userEvent.click(screen.getByRole('button', { name: '노을FC' }))

    // 노을FC가 홈이므로 상대는 원정 팀(새벽FC)이다.
    expect(await screen.findByRole('link', { name: /새벽FC/ })).toHaveAttribute('href', '/games/707')
  })
})
