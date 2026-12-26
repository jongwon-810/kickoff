import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { NO_REPUTATION, teamProfile } from '../test/teamFixtures'
import { fakeToken } from '../test/token'

const LIST = '*/api/v1/teams'
const MY_TEAMS = '*/api/v1/members/me/teams'
const REISSUE = '*/api/v1/auth/reissue'

function item(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    name: `팀${id}`,
    region: '서울 마포구',
    skillLevel: 'INTERMEDIATE',
    memberCount: 12,
    wins: 5,
    draws: 1,
    losses: 2,
    mannerScore: 4.6,
    recruiting: false,
    mainFormation: null,
    ...overrides,
  }
}

function page(items: object[], overrides: Record<string, unknown> = {}) {
  return { items, page: 0, size: 20, totalElements: items.length, ...overrides }
}

/** 목록 요청의 쿼리를 모은다. */
function listApi(respond: (params: URLSearchParams) => object = () => page([item(1), item(2)])) {
  const queries: URLSearchParams[] = []
  server.use(
    http.get(LIST, ({ request }) => {
      const params = new URL(request.url).searchParams
      queries.push(params)
      return HttpResponse.json(respond(params))
    }),
  )
  return queries
}

function loggedInWith(teams: object[]) {
  server.use(
    http.post(REISSUE, () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })),
    http.get(MY_TEAMS, () => HttpResponse.json(teams)),
    http.get('*/api/v1/teams/:teamId/profile', ({ params }) =>
      HttpResponse.json(teamProfile({ id: Number(params.teamId), memberCount: 9, formationsEleven: ['4-3-3'] })),
    ),
    http.get('*/api/v1/teams/:teamId/reputation', () => HttpResponse.json(NO_REPUTATION)),
  )
}

describe('팀 탭 목록', () => {
  beforeEach(() => {
    server.use(http.post(REISSUE, () => new HttpResponse(null, { status: 401 })))
  })

  it('모든 팀을 개수와 함께 보여 주고 누르면 팝업 없이 팀 상세로 간다', async () => {
    listApi(() =>
      page([
        item(1, { name: '번개FC', recruiting: true, mainFormation: '4-3-3', wins: 8, draws: 2, losses: 1 }),
        item(2, { name: '천둥FC', mannerScore: null }),
      ]),
    )
    const { router } = renderRoute('/teams')

    expect(await screen.findByRole('heading', { level: 2, name: '모든 팀 2' })).toBeInTheDocument()
    expect(screen.getByText('매너 높은 순')).toBeInTheDocument()
    const lightning = screen.getByRole('link', { name: /번개FC/ })
    expect(lightning).toHaveAttribute('href', '/teams/1')
    expect(lightning).not.toHaveTextContent('모집 중')
    expect(lightning).not.toHaveTextContent('4-3-3')
    expect(lightning).toHaveTextContent('팀원 12명 · 8승 2무 1패')
    expect(lightning).toHaveTextContent('4.6')
    expect(screen.getByRole('link', { name: /천둥FC/ })).toHaveTextContent('평가 없음')

    await userEvent.click(lightning)

    expect(router.state.location.pathname).toBe('/teams/1')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('하단 메뉴에서 팀 탭이 지금 화면으로 표시된다', async () => {
    listApi()
    renderRoute('/teams')

    const menu = await screen.findByRole('navigation', { name: '주 메뉴' })
    expect(within(menu).getByRole('link', { name: '팀' })).toHaveAttribute('aria-current', 'page')
  })

  it('이름으로 찾고 조건을 걸어 다시 요청한다', async () => {
    const queries = listApi()
    renderRoute('/teams')
    await screen.findByRole('link', { name: /팀1/ })
    expect(queries[0].get('q')).toBeNull()
    expect(queries[0].get('size')).toBe('20')

    await userEvent.type(screen.getByRole('searchbox'), '번개')
    await userEvent.click(screen.getByRole('button', { name: /필터/ }))
    const sheet = screen.getByRole('dialog', { name: '필터' })
    await userEvent.selectOptions(within(sheet).getByLabelText('지역'), '서울 마포구')
    await userEvent.click(within(sheet).getByRole('button', { name: '상급' }))
    await userEvent.click(within(sheet).getByRole('button', { name: '4-3-3' }))

    await waitFor(() => {
      const last = queries[queries.length - 1]
      expect(last.get('q')).toBe('번개')
      expect(last.get('region')).toBe('서울 마포구')
      expect(last.get('skillLevel')).toBe('ADVANCED')
      expect(last.get('formation')).toBe('4-3-3')
    })
    expect(screen.queryByRole('button', { name: '모집 중' })).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 2, name: /찾은 팀/ })).toBeInTheDocument()
    // 지역·실력·포메이션 세 조건이 걸려 필터 버튼에 3이 붙는다. 이름 검색은 세지 않는다.
    expect(screen.getByRole('button', { name: /필터/ })).toHaveTextContent('3')

    // 이미 고른 포메이션을 다시 누르면 풀리고, 초기화는 이름 검색을 남기고 나머지를 푼다.
    await userEvent.click(within(sheet).getByRole('button', { name: '4-3-3' }))
    await waitFor(() => expect(queries[queries.length - 1].get('formation')).toBeNull())
    await userEvent.click(within(sheet).getByRole('button', { name: '초기화' }))
    await waitFor(() => {
      const last = queries[queries.length - 1]
      expect(last.get('q')).toBe('번개')
      expect(last.get('region')).toBeNull()
      expect(last.get('skillLevel')).toBeNull()
    })
  })

  it('조건에 맞는 팀이 없으면 안내한다', async () => {
    listApi(() => page([]))
    renderRoute('/teams')

    expect(await screen.findByText('조건에 맞는 팀이 없어요. 조건을 바꿔 보세요.')).toBeInTheDocument()
  })

  it('더 보기를 누르면 다음 쪽을 이어 붙인다', async () => {
    const queries = listApi((params) =>
      params.get('page') === '1'
        ? page([item(21)], { page: 1, totalElements: 21 })
        : page([item(1)], { totalElements: 21 }),
    )
    renderRoute('/teams')
    await screen.findByRole('link', { name: /팀1/ })

    await userEvent.click(screen.getByRole('button', { name: '더 보기' }))

    expect(await screen.findByRole('link', { name: /팀21/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /팀1/ })).toBeInTheDocument()
    expect(queries.map((query) => query.get('page'))).toEqual(['0', '1'])
    expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
  })

  it('불러오지 못하면 다시 시도할 수 있다', async () => {
    let calls = 0
    server.use(
      http.get(LIST, () => {
        calls += 1
        return calls === 1 ? new HttpResponse(null, { status: 500 }) : HttpResponse.json(page([item(1)]))
      }),
    )
    renderRoute('/teams')
    expect(await screen.findByRole('alert')).toHaveTextContent('서버 응답을 처리할 수 없습니다.')

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByRole('link', { name: /팀1/ })).toBeInTheDocument()
  })
})

describe('팀 탭의 내 팀', () => {
  it('로그인하면 내 팀을 맨 위에 두고 나머지는 내 팀을 빼고 센다', async () => {
    loggedInWith([{ id: 2, name: '팀2', region: '서울 마포구', skillLevel: 'INTERMEDIATE', role: 'LEADER' }])
    listApi(() => page([item(1), item(2), item(3)], { totalElements: 3 }))
    renderRoute('/teams')

    const mine = await screen.findByRole('region', { name: '내 팀 1' })
    const card = within(mine).getByRole('link', { name: /팀2/ })
    expect(card).toHaveAttribute('href', '/teams/2')
    await waitFor(() => expect(card).toHaveTextContent('팀원 9명'))
    expect(card).not.toHaveTextContent('4-3-3')
    const all = screen.getByRole('region', { name: '다른 팀 2' })
    expect(within(all).queryByRole('link', { name: /팀2/ })).not.toBeInTheDocument()
    expect(within(all).getAllByRole('link')).toHaveLength(2)
  })

  it('지역 조건을 걸면 내 팀도 결과에 섞어 같은 기준으로 보여 준다', async () => {
    loggedInWith([{ id: 2, name: '팀2', region: '서울 마포구', skillLevel: 'INTERMEDIATE', role: 'MEMBER' }])
    listApi(() => page([item(1), item(2)]))
    renderRoute('/teams')
    await screen.findByRole('region', { name: '내 팀 1' })

    await userEvent.click(screen.getByRole('button', { name: /필터/ }))
    await userEvent.selectOptions(screen.getByLabelText('지역'), '서울 마포구')
    await userEvent.click(screen.getByRole('button', { name: /팀 보기/ }))

    await waitFor(() => expect(screen.queryByRole('region', { name: /내 팀/ })).not.toBeInTheDocument())
    expect(screen.getByRole('link', { name: /팀2/ })).toBeInTheDocument()
  })

  it('비로그인은 내 팀을 요청하지 않는다', async () => {
    let calls = 0
    server.use(
      http.post(REISSUE, () => new HttpResponse(null, { status: 401 })),
      http.get(MY_TEAMS, () => {
        calls += 1
        return HttpResponse.json([])
      }),
    )
    listApi()
    renderRoute('/teams')

    await screen.findByRole('link', { name: /팀1/ })
    expect(screen.queryByRole('region', { name: /내 팀/ })).not.toBeInTheDocument()
    expect(calls).toBe(0)
  })
})
