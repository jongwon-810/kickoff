import { screen, waitFor, within } from '@testing-library/react'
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

function reputation(teamId: number, wins: number, draws: number, losses: number) {
  return http.get(`*/api/v1/teams/${teamId}/reputation`, () =>
    HttpResponse.json({ mannerScore: 4.5, reviewCount: 21, noShowCount: 0, lateCancelCount: 0, wins, draws, losses }),
  )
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

  it('예정 경기가 없으면 없다고 알려 주고 모집글로 안내한다', async () => {
    loginAs([makeMyTeam()])
    server.use(teamGames(20, []))

    renderRoute('/games')

    expect(await screen.findByText('예정된 경기가 없어요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '모집글 보러 가기' })).toHaveAttribute('href', '/')
  })

  it('예정 경기는 날짜 시각 상대 구장을 보여 주고 상세로 링크한다', async () => {
    loginAs([makeMyTeam()])
    server.use(teamGames(20, [makeGame({ id: 701 })]))

    renderRoute('/games')

    // 날짜 칸은 눈에만 보이고, 링크가 날짜를 읽어 준다.
    const link = await screen.findByRole('link', { name: /12월 10일 목요일.*10:00 – 12:00/ })
    expect(link).toHaveAttribute('href', '/games/701')
    expect(within(link).getByText('vs 번개FC')).toBeInTheDocument()
    expect(within(link).getByText('손기정체육공원')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: '예정' })).getByText('모레')).toBeInTheDocument()
    // 내 팀이 원정이므로 상대는 홈 팀이다. 팀이 하나뿐이면 우리 팀 이름은 따로 보이지 않는다.
    expect(within(link).queryByText('새벽FC')).not.toBeInTheDocument()
  })

  it('경기 시간 중이면 경기 중 표시를 붙이고, 아직이면 붙이지 않는다', async () => {
    vi.setSystemTime(new Date('2026-12-10T01:30:00Z'))
    loginAs([makeMyTeam()])
    server.use(
      teamGames(20, [
        makeGame({ id: 701 }),
        makeGame({ id: 702, matchAt: '2026-12-10T10:00:00Z', endAt: '2026-12-10T12:00:00Z' }),
      ]),
    )

    renderRoute('/games')

    expect((await screen.findByText('경기 중')).closest('a')).toHaveAttribute('href', '/games/701')
    expect(screen.getAllByText('오늘')).toHaveLength(2)
  })

  it('끝났지만 결과가 없는 경기는 결과 대기로 위에 모으고 탭에 수를 붙인다', async () => {
    vi.setSystemTime(new Date('2026-12-10T05:00:00Z'))
    loginAs([makeMyTeam()])
    const waiting = makeGame({ id: 702 })
    const upcoming = makeGame({ id: 703, matchAt: '2026-12-20T01:00:00Z', endAt: '2026-12-20T03:00:00Z' })
    server.use(teamGames(20, [waiting, upcoming]))

    renderRoute('/games')

    const awaitingSection = await screen.findByRole('region', { name: '결과 대기' })
    const waitingLink = within(awaitingSection).getByRole('link', { name: /스코어 입력/ })
    expect(waitingLink).toHaveAttribute('href', '/games/702')
    expect(within(waitingLink).getByText('경기가 끝난 지 2시간 지났어요')).toBeInTheDocument()
    expect(within(waitingLink).getByText('스코어 입력')).toBeInTheDocument()
    const upcomingSection = screen.getByRole('region', { name: '예정' })
    expect(within(upcomingSection).getByRole('link')).toHaveAttribute('href', '/games/703')
    expect(screen.getByRole('tab', { name: '진행 중, 결과 대기 1건' })).toHaveTextContent('1')
  })

  it('스코어 제안 상태에 따라 안내와 버튼이 다르고, 이의가 제기된 경기만 경고색이다', async () => {
    vi.setSystemTime(new Date('2026-12-10T05:00:00Z'))
    loginAs([makeMyTeam()])
    server.use(
      teamGames(20, [
        makeGame({ id: 704, resultStatus: 'PROPOSED' }),
        makeGame({ id: 705, resultStatus: 'DISPUTED', matchAt: '2026-12-10T01:30:00Z' }),
      ]),
    )

    renderRoute('/games')

    expect(await screen.findByText('스코어 확인')).toBeInTheDocument()
    expect(screen.getByText('답이 없으면 72시간 뒤 자동 확정돼요')).not.toHaveClass('warn')
    expect(screen.getByText('새 스코어 제안')).toBeInTheDocument()
    expect(screen.getByText('스코어에 이의가 제기됐어요')).toHaveClass('warn')
  })

  it('지난 경기 탭은 우리 팀 기준 승무패와 스코어를 보여 주고 취소된 경기도 보인다', async () => {
    loginAs([makeMyTeam()])
    // 번개FC(홈) 2 : 1 새벽FC(원정). 우리는 새벽FC라서 1 : 2로 졌다.
    const finished = makeGame({ id: 706, status: 'FINISHED', resultStatus: 'CONFIRMED', homeScore: 2, awayScore: 1 })
    const canceled = makeGame({ id: 707, status: 'CANCELED' })
    server.use(teamGames(20, [], [finished, canceled]), reputation(20, 7, 3, 2))

    renderRoute('/games')
    await userEvent.click(await screen.findByRole('tab', { name: '지난 경기' }))

    const list = await screen.findByRole('region', { name: '지난 경기' })
    const lost = within(list).getByRole('link', { name: /1 : 2/ })
    expect(lost).toHaveAttribute('href', '/games/706')
    expect(within(lost).getByText('패')).toBeInTheDocument()
    expect(within(list).getByText('취소').closest('a')).not.toHaveTextContent(' : ')
  })

  it('지난 경기를 달마다 묶고, 올해가 아니면 해도 붙인다', async () => {
    loginAs([makeMyTeam()])
    // 2025-12-31T16:00Z는 한국 시간으로 2026년 1월 1일이다.
    const at = (id: number, matchAt: string) => makeGame({ id, status: 'CANCELED', matchAt })
    server.use(
      teamGames(20, [], [
        at(1, '2026-12-05T01:00:00Z'),
        at(2, '2026-12-01T01:00:00Z'),
        at(3, '2025-12-31T16:00:00Z'),
        at(4, '2025-12-30T01:00:00Z'),
      ]),
      reputation(20, 0, 0, 0),
    )

    renderRoute('/games')
    await userEvent.click(await screen.findByRole('tab', { name: '지난 경기' }))

    const list = await screen.findByRole('region', { name: '지난 경기' })
    expect(within(list).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      '12월',
      '1월',
      '2025년 12월',
    ])
    expect(within(list).getAllByRole('link')).toHaveLength(4)
  })

  it('지난 경기 맨 위에 팀별 전적을 보여 준다', async () => {
    loginAs([makeMyTeam(), makeMyTeam({ id: 30, name: '노을FC' })])
    server.use(teamGames(20, []), teamGames(30, []), reputation(20, 7, 3, 2), reputation(30, 5, 1, 2))

    renderRoute('/games')
    await userEvent.click(await screen.findByRole('tab', { name: '지난 경기' }))

    const records = await screen.findByRole('region', { name: '팀별 전적' })
    expect(await within(records).findByText('7승 3무 2패')).toBeInTheDocument()
    expect(within(records).getByText('12경기')).toBeInTheDocument()
    expect(within(records).getByText('5승 1무 2패')).toBeInTheDocument()
    expect(within(records).getByText('새벽FC')).toBeInTheDocument()
    expect(within(records).getByText('노을FC')).toBeInTheDocument()
    expect(screen.getByText('지난 경기가 없어요')).toBeInTheDocument()
  })

  it('경기가 열 건을 넘으면 더 보기로 늘린다', async () => {
    loginAs([makeMyTeam()])
    const past = Array.from({ length: 12 }, (_, index) =>
      makeGame({ id: 800 + index, status: 'FINISHED', homeScore: 1, awayScore: 0, matchAt: `2026-11-${10 + index}T01:00:00Z` }),
    )
    server.use(teamGames(20, [], past), reputation(20, 1, 0, 11))

    renderRoute('/games')
    await userEvent.click(await screen.findByRole('tab', { name: '지난 경기' }))

    const list = await screen.findByRole('region', { name: '지난 경기' })
    expect(within(list).getAllByRole('link')).toHaveLength(10)
    await userEvent.click(within(list).getByRole('button', { name: '더 보기' }))
    expect(within(list).getAllByRole('link')).toHaveLength(12)
    expect(within(list).queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
  })

  it('팀이 둘 이상이어도 고르지 않고 한 목록에 시작이 빠른 순으로 섞어 보인다', async () => {
    loginAs([makeMyTeam(), makeMyTeam({ id: 30, name: '노을FC', role: 'MEMBER' })])
    server.use(
      teamGames(20, [makeGame({ id: 706 })]),
      teamGames(30, [
        makeGame({ id: 707, matchAt: '2026-12-09T01:00:00Z', endAt: '2026-12-09T03:00:00Z', home: { ...makeGame().home, id: 30, name: '노을FC' } }),
      ]),
    )

    renderRoute('/games')

    const section = await screen.findByRole('region', { name: '예정' })
    const links = within(section).getAllByRole('link')
    // 노을FC의 경기가 하루 빠르다. 노을FC가 홈이므로 상대는 원정 팀(새벽FC)이다.
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/games/707', '/games/706'])
    expect(within(links[0]).getByText('vs 새벽FC')).toBeInTheDocument()
    // 팀이 둘 이상이면 카드에 우리 팀 이름이 붙는다.
    expect(within(links[0]).getByText('노을FC')).toBeInTheDocument()
    expect(within(links[1]).getByText('새벽FC')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '노을FC' })).not.toBeInTheDocument()
  })

  it('필터 시트로 한 팀의 경기만 골라 볼 수 있다', async () => {
    loginAs([makeMyTeam(), makeMyTeam({ id: 30, name: '노을FC', role: 'MEMBER' })])
    server.use(
      teamGames(20, [makeGame({ id: 706 })]),
      teamGames(30, [
        makeGame({ id: 707, matchAt: '2026-12-09T01:00:00Z', endAt: '2026-12-09T03:00:00Z', home: { ...makeGame().home, id: 30, name: '노을FC' } }),
      ]),
    )

    renderRoute('/games')
    const section = await screen.findByRole('region', { name: '예정' })
    await waitFor(() => expect(within(section).getAllByRole('link')).toHaveLength(2))

    expect(screen.getByText('전체 팀 · 경기 2건')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /필터/ }))
    await userEvent.click(screen.getByRole('radio', { name: /노을FC/ }))
    // 바꾸면 바로 뒤의 목록과 줄의 요약에 반영되고, 아래 버튼은 지금 조건의 경기 수를 말한다.
    expect(screen.getByRole('button', { name: '경기 1건 보기' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '경기 1건 보기' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('노을FC · 경기 1건')).toBeInTheDocument()

    const links = within(await screen.findByRole('region', { name: '예정' })).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/games/707'])
    // 한 팀만 보면 카드에 팀 이름 표시는 필요 없다.
    expect(within(links[0]).queryByText('노을FC')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /필터/ }))
    await userEvent.click(screen.getByRole('button', { name: '초기화' }))
    expect(within(await screen.findByRole('region', { name: '예정' })).getAllByRole('link')).toHaveLength(2)
  })

  it('팀이 하나면 필터가 없다', async () => {
    loginAs([makeMyTeam()])
    server.use(teamGames(20, [makeGame({ id: 706 })]))

    renderRoute('/games')

    await screen.findByRole('region', { name: '예정' })
    expect(screen.queryByRole('button', { name: /필터/ })).not.toBeInTheDocument()
  })

  it('한 팀의 경기를 불러오지 못해도 나머지 팀의 경기는 보이고 다시 시도할 수 있다', async () => {
    loginAs([makeMyTeam(), makeMyTeam({ id: 30, name: '노을FC' })])
    server.use(
      teamGames(20, [makeGame({ id: 706 })]),
      http.get('*/api/v1/teams/30/games', () => HttpResponse.json({ message: '잠시 문제가 생겼어요' }, { status: 500 })),
    )

    renderRoute('/games')

    expect(await screen.findByRole('link', { name: /번개FC/ })).toHaveAttribute('href', '/games/706')
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('노을FC의 경기를 불러오지 못했어요')).toBeInTheDocument()
    expect(within(alert).getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
  })
})
