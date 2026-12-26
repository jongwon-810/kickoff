import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makePost, makeTeamPost, pagedPosts } from '../test/postFixtures'
import { formatMatchDate, kstDays, relativeDayLabel } from './postRules'
import { makeMyTeam } from '../test/requestFixtures'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { fakeToken } from '../test/token'

const POSTS = '*/api/v1/posts'

let requests: URL[]

function postApi(respond: (url: URL) => object) {
  server.use(
    http.get(POSTS, ({ request }) => {
      const url = new URL(request.url)
      requests.push(url)
      return HttpResponse.json(respond(url))
    }),
  )
}

function mockGeolocation(getCurrentPosition: (ok: PositionCallback, fail: PositionErrorCallback) => void) {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: vi.fn(getCurrentPosition) },
  })
}

beforeEach(() => {
  requests = []
  // 모든 화면은 로그인 상태를 확인한다.
  server.use(http.post('*/api/v1/auth/reissue', () => new HttpResponse(null, { status: 401 })))
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'geolocation')
})

describe('홈 화면 - 모집글 목록', () => {
  it('모집 중인 글을 서울시청 기준 시간순으로 보여 준다', async () => {
    postApi(() => pagedPosts([makePost({ id: 1, distanceMeters: 1530 }), makePost({ id: 2 })]))

    renderRoute('/')

    expect(await screen.findByRole('heading', { level: 1, name: '모집글' })).toBeInTheDocument()
    expect(await screen.findAllByRole('link', { name: /번개FC/ })).toHaveLength(2)
    expect(Object.fromEntries(requests[0].searchParams)).toEqual({
      sort: 'TIME',
      lat: '37.5663',
      lng: '126.9779',
      page: '0',
      size: '10',
    })
  })

  it('글 수와 지금의 정렬을 한 줄로 알려 준다', async () => {
    postApi(() => pagedPosts([makePost()], 1))

    renderRoute('/')

    expect(await screen.findByText('1개 · 시간순')).toBeInTheDocument()
  })

  it('글이 없으면 안내한다', async () => {
    postApi(() => pagedPosts([]))

    renderRoute('/')

    expect(await screen.findByText('모집 중인 글이 없어요')).toBeInTheDocument()
  })

  const pageOf = (url: URL, total: number) => {
    const page = Number(url.searchParams.get('page'))
    const count = Math.min(10, total - page * 10)
    const items = Array.from({ length: count }, (_, index) => makePost({ id: page * 10 + index + 1 }))
    return { items, page, size: 10, totalElements: total }
  }

  it('열 개가 넘으면 더 보기로 다음 글을 이어 붙이고, 다 보이면 버튼이 사라진다', async () => {
    postApi((url) => pageOf(url, 13))
    renderRoute('/')

    expect(await screen.findAllByRole('link', { name: /번개FC/ })).toHaveLength(10)
    expect(screen.getByText('13개 · 시간순')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '더 보기' }))

    await waitFor(() => expect(screen.getAllByRole('link', { name: /번개FC/ })).toHaveLength(13))
    expect(requests.map((url) => url.searchParams.get('page'))).toEqual(['0', '1'])
    // 같은 날의 글은 다음 쪽에서 와도 한 묶음에 들어간다.
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
  })

  it('글이 열 개면 더 보기가 없다', async () => {
    postApi((url) => pageOf(url, 10))
    renderRoute('/')

    expect(await screen.findAllByRole('link', { name: /번개FC/ })).toHaveLength(10)
    expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
  })

  it('다음 글을 불러오지 못해도 보던 글은 남고 다시 누를 수 있다', async () => {
    let failing = true
    server.use(
      http.get(POSTS, ({ request }) => {
        const url = new URL(request.url)
        return url.searchParams.get('page') === '1' && failing ? HttpResponse.error() : HttpResponse.json(pageOf(url, 12))
      }),
    )
    renderRoute('/')
    await userEvent.click(await screen.findByRole('button', { name: '더 보기' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('글을 더 불러오지 못했어요')
    expect(screen.getAllByRole('link', { name: /번개FC/ })).toHaveLength(10)

    failing = false
    await userEvent.click(screen.getByRole('button', { name: '더 보기' }))
    await waitFor(() => expect(screen.getAllByRole('link', { name: /번개FC/ })).toHaveLength(12))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('불러오지 못하면 안내하고 다시 시도할 수 있다', async () => {
    server.use(
      http.get(POSTS, () => HttpResponse.error(), { once: true }),
      http.get(POSTS, () => HttpResponse.json(pagedPosts([makePost()]))),
    )

    renderRoute('/')
    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.')

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByRole('link', { name: /번개FC/ })).toBeInTheDocument()
  })

  it('글쓰기 링크가 작성 화면으로 이어진다', async () => {
    postApi(() => pagedPosts([]))
    renderRoute('/')

    expect(await screen.findByRole('link', { name: '글쓰기' })).toHaveAttribute('href', '/posts/new')
  })

  it('홈에는 구장 찾기 링크가 없다', async () => {
    postApi(() => pagedPosts([]))
    renderRoute('/')
    await screen.findByText('모집 중인 글이 없어요')

    expect(screen.queryByRole('link', { name: '구장 찾기' })).not.toBeInTheDocument()
  })
})

const filterButton = () => screen.getByRole('button', { name: /^필터/ })

async function openFilter() {
  await userEvent.click(filterButton())
}

describe('홈 화면 - 날짜 줄', () => {
  it('처음에는 모든 날짜이고, 오늘부터 14일을 고를 수 있다', async () => {
    postApi(() => pagedPosts([makePost()]))
    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })

    expect(screen.getByRole('button', { name: '모든 날짜' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('button', { name: /^\d+월 \d+일/ })).toHaveLength(14)
    expect(requests[0].searchParams.has('date')).toBe(false)
  })

  it('날짜를 누르면 그날의 글만 다시 찾고, 모든 날짜를 누르면 풀린다', async () => {
    postApi(() => pagedPosts([makePost()]))
    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })
    const third = kstDays(new Date(), 14)[2]

    const chip = screen.getByRole('button', { name: new RegExp(`^${third.month}월 ${third.day}일`) })
    await userEvent.click(chip)

    await waitFor(() => expect(requests.at(-1)!.searchParams.get('date')).toBe(third.date))
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '모든 날짜' })).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(screen.getByRole('button', { name: '모든 날짜' }))

    await waitFor(() => expect(requests.at(-1)!.searchParams.has('date')).toBe(false))
  })
})

describe('홈 화면 - 필터', () => {
  it('처음에는 닫혀 있고, 누르면 아래에서 시트가 올라온다', async () => {
    postApi(() => pagedPosts([makePost()]))
    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })

    expect(filterButton()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('dialog', { name: '필터' })).not.toBeInTheDocument()

    await openFilter()

    const sheet = screen.getByRole('dialog', { name: '필터' })
    expect(filterButton()).toHaveAttribute('aria-expanded', 'true')
    expect(within(sheet).getByLabelText('지역')).toBeInTheDocument()
    expect(within(sheet).getByRole('group', { name: '실력' })).toBeInTheDocument()
    expect(within(sheet).getByRole('group', { name: '정렬' })).toBeInTheDocument()
    expect(within(sheet).getByText('서울시청 기준')).toBeInTheDocument()
  })

  it('닫기, Esc, 바깥, 글 보기 버튼으로 닫히고 초점은 필터 버튼으로 돌아간다', async () => {
    postApi(() => pagedPosts([makePost()], 7))
    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })

    await openFilter()
    await userEvent.click(screen.getByRole('button', { name: '닫기' }))
    expect(screen.queryByRole('dialog', { name: '필터' })).not.toBeInTheDocument()
    expect(filterButton()).toHaveFocus()

    await openFilter()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: '필터' })).not.toBeInTheDocument()

    await openFilter()
    await userEvent.click(screen.getByRole('dialog', { name: '필터' }).parentElement!)
    expect(screen.queryByRole('dialog', { name: '필터' })).not.toBeInTheDocument()

    await openFilter()
    await userEvent.click(screen.getByRole('button', { name: '7개 글 보기' }))
    expect(screen.queryByRole('dialog', { name: '필터' })).not.toBeInTheDocument()
    expect(filterButton()).toHaveFocus()
  })

  it('지역과 실력을 고르면 그 조건으로 다시 찾고, 고른 개수가 버튼에 보인다', async () => {
    postApi(() => pagedPosts([makePost()]))
    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })
    await openFilter()

    await userEvent.selectOptions(screen.getByLabelText('지역'), '서울 중구')
    await userEvent.click(screen.getByRole('button', { name: '상급' }))

    await waitFor(() =>
      expect(Object.fromEntries(requests.at(-1)!.searchParams)).toMatchObject({
        region: '서울 중구',
        skillLevel: 'ADVANCED',
      }),
    )
    expect(filterButton()).toHaveAccessibleName('필터 2')
    expect(screen.getByRole('button', { name: '상급' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('전체를 고르면 그 조건을 보내지 않는다', async () => {
    postApi(() => pagedPosts([makePost()]))
    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })
    await openFilter()
    await userEvent.selectOptions(screen.getByLabelText('지역'), '서울 중구')
    await userEvent.click(screen.getByRole('button', { name: '상급' }))

    await userEvent.selectOptions(screen.getByLabelText('지역'), '전체')
    await userEvent.click(within(screen.getByRole('group', { name: '실력' })).getByRole('button', { name: '전체' }))

    await waitFor(() => {
      expect(requests.at(-1)!.searchParams.has('region')).toBe(false)
      expect(requests.at(-1)!.searchParams.has('skillLevel')).toBe(false)
    })
    expect(filterButton()).toHaveAccessibleName('필터')
  })

  it('정렬을 바꾸면 그 순서로 다시 찾고, 글 수 줄에도 반영된다', async () => {
    postApi(() => pagedPosts([makePost()]))
    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })
    await openFilter()
    const sort = within(screen.getByRole('group', { name: '정렬' }))
    expect(sort.getByRole('button', { name: '시간순' })).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(sort.getByRole('button', { name: '매너 점수순' }))

    await waitFor(() => expect(requests.at(-1)!.searchParams.get('sort')).toBe('MANNER'))
    expect(sort.getByRole('button', { name: '매너 점수순' })).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByText('1개 · 매너 점수순')).toBeInTheDocument()

    await userEvent.click(sort.getByRole('button', { name: '거리순' }))

    await waitFor(() => expect(requests.at(-1)!.searchParams.get('sort')).toBe('DISTANCE'))
  })

  it('초기화하면 지역·실력·정렬이 처음으로 돌아간다(날짜는 그대로)', async () => {
    postApi(() => pagedPosts([makePost()]))
    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })
    const day = kstDays(new Date(), 14)[1]
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${day.month}월 ${day.day}일`) }))
    await openFilter()
    await userEvent.selectOptions(screen.getByLabelText('지역'), '서울 중구')
    await userEvent.click(screen.getByRole('button', { name: '거리순' }))

    await userEvent.click(screen.getByRole('button', { name: '초기화' }))

    await waitFor(() =>
      expect(Object.fromEntries(requests.at(-1)!.searchParams)).toMatchObject({ sort: 'TIME', date: day.date }),
    )
    expect(requests.at(-1)!.searchParams.has('region')).toBe(false)
    expect(filterButton()).toHaveAccessibleName('필터')
  })

  it('내 위치로 보기를 누르면 그 위치를 기준으로 다시 찾는다', async () => {
    mockGeolocation((ok) => ok({ coords: { latitude: 37.5, longitude: 127.1 } } as GeolocationPosition))
    postApi(() => pagedPosts([makePost()]))
    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })
    await openFilter()

    await userEvent.click(screen.getByRole('button', { name: '내 위치로 보기' }))

    expect(await screen.findByText('내 위치 기준')).toBeInTheDocument()
    await waitFor(() => expect(requests.at(-1)!.searchParams.get('lat')).toBe('37.5'))
    expect(requests.at(-1)!.searchParams.get('lng')).toBe('127.1')
  })

  it('위치 권한이 없으면 안내하고 지금 기준을 그대로 쓴다', async () => {
    mockGeolocation((_ok, fail) => fail({ code: 1 } as GeolocationPositionError))
    postApi(() => pagedPosts([makePost()]))
    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })
    await openFilter()

    await userEvent.click(screen.getByRole('button', { name: '내 위치로 보기' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('위치 권한이 없어서')
    expect(screen.getByText('서울시청 기준')).toBeInTheDocument()
  })
})

function daysFromNow(days: number) {
  const base = new Date()
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + days, 3)).toISOString()
}

describe('홈 화면 - 날짜 묶음', () => {
  it('시간순이면 날짜별로 묶어 머리를 보여 준다', async () => {
    const [soon, later] = [daysFromNow(1), daysFromNow(3)]
    postApi(() =>
      pagedPosts([
        makePost({ id: 1, matchAt: soon }),
        makePost({ id: 2, matchAt: soon }),
        makePost({ id: 3, matchAt: later }),
      ]),
    )

    renderRoute('/')

    const heads = await screen.findAllByRole('heading', { level: 2 })
    expect(heads).toHaveLength(2)
    expect(heads[0]).toHaveTextContent(formatMatchDate(soon))
    expect(heads[0]).toHaveTextContent(relativeDayLabel(soon, new Date()))
    expect(heads[0]).toHaveTextContent('2개')
    expect(heads[1]).toHaveTextContent(formatMatchDate(later))
    expect(heads[1]).toHaveTextContent('1개')
  })

  it('거리순이면 묶지 않고 글마다 날짜를 붙인다', async () => {
    postApi(() => pagedPosts([makePost({ id: 1 }), makePost({ id: 2 })]))
    renderRoute('/')
    await screen.findAllByRole('heading', { level: 2 })

    await openFilter()
    await userEvent.click(within(screen.getByRole('group', { name: '정렬' })).getByRole('button', { name: '거리순' }))
    await userEvent.click(screen.getByRole('button', { name: '닫기' }))

    await waitFor(() => expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0))
    expect(screen.getAllByRole('link', { name: /12\/6 일/ })).toHaveLength(2)
  })
})

function loginWithTeams(teamIds: number[], role: 'LEADER' | 'MEMBER' = 'LEADER') {
  const teamsRequested = vi.fn()
  server.use(
    http.get('*/api/v1/teams/:id/posts', () => HttpResponse.json({ items: [], page: 0, size: 50, totalElements: 0 })),
    http.post('*/api/v1/auth/reissue', () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })),
    http.get('*/api/v1/members/me/teams', () => {
      teamsRequested()
      return HttpResponse.json(teamIds.map((id) => makeMyTeam({ id, role })))
    }),
  )
  return teamsRequested
}

describe('홈 화면 - 우리 팀 표시', () => {
  it('내 팀이 올린 글에만 우리 팀 칩이 붙는다', async () => {
    loginWithTeams([10])
    postApi(() => pagedPosts([makePost({ id: 1 }), makePost({ id: 2, host: { ...makePost().host, id: 99, name: '다른FC' } })]))

    renderRoute('/')

    const mine = await screen.findByRole('link', { name: /번개FC/ })
    await waitFor(() => expect(mine).toHaveTextContent('우리 팀'))
    expect(screen.getByRole('link', { name: /다른FC/ })).not.toHaveTextContent('우리 팀')
  })

  it('로그아웃 상태에서는 내 팀을 묻지 않고 칩도 없다', async () => {
    const teamsRequested = vi.fn()
    server.use(
      http.get('*/api/v1/members/me/teams', () => {
        teamsRequested()
        return HttpResponse.json([])
      }),
    )
    postApi(() => pagedPosts([makePost()]))

    renderRoute('/')

    const card = await screen.findByRole('link', { name: /번개FC/ })
    expect(card).not.toHaveTextContent('우리 팀')
    expect(teamsRequested).not.toHaveBeenCalled()
    expect(requests[0].searchParams.has('excludeTeamIds')).toBe(false)

    await openFilter()
    expect(screen.queryByRole('switch', { name: '우리 팀 글 숨기기' })).not.toBeInTheDocument()
  })

  it('내 팀이 있으면 처음부터 그 팀들의 글을 빼고 찾는다(내 팀을 알기 전에는 찾지 않는다)', async () => {
    loginWithTeams([12, 10])
    postApi(() => pagedPosts([makePost()]))

    renderRoute('/')

    await screen.findByRole('link', { name: /번개FC/ })
    expect(requests.length).toBeGreaterThan(0)
    expect(requests.every((request) => request.searchParams.get('excludeTeamIds') === '10,12')).toBe(true)
    expect(filterButton()).toHaveAccessibleName('필터')
  })

  it('필터에서 우리 팀 글 숨기기를 끄면 우리 팀 글도 찾고, 초기화하면 다시 뺀다', async () => {
    loginWithTeams([10])
    postApi(() => pagedPosts([makePost()]))
    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })
    await openFilter()
    const hide = screen.getByRole('switch', { name: '우리 팀 글 숨기기' })
    expect(hide).toBeChecked()

    await userEvent.click(hide)

    await waitFor(() => expect(requests.at(-1)!.searchParams.has('excludeTeamIds')).toBe(false))
    expect(hide).not.toBeChecked()
    expect(filterButton()).toHaveAccessibleName('필터 1')

    await userEvent.click(screen.getByRole('button', { name: '초기화' }))

    await waitFor(() => expect(requests.at(-1)!.searchParams.get('excludeTeamIds')).toBe('10'))
    expect(screen.getByRole('switch', { name: '우리 팀 글 숨기기' })).toBeChecked()
    expect(filterButton()).toHaveAccessibleName('필터')
  })
})

describe('홈 화면 - 우리 팀 글 탭', () => {
  it('로그아웃 상태에서는 탭이 없다', async () => {
    postApi(() => pagedPosts([makePost()]))

    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })

    expect(screen.queryByRole('navigation', { name: '모집글 보기' })).not.toBeInTheDocument()
  })

  it('팀장·운영진이면 모집 중과 우리 팀 글 탭이 있고, 우리 팀 글은 /posts/mine으로 간다', async () => {
    loginWithTeams([10])
    postApi(() => pagedPosts([makePost()]))

    renderRoute('/')

    const mine = await screen.findByRole('link', { name: '우리 팀 글' })
    expect(mine).toHaveAttribute('href', '/posts/mine')
    expect(screen.getByRole('link', { name: '모집 중' })).toHaveAttribute('aria-current', 'page')
  })

  it('팀원뿐이면 탭이 없다', async () => {
    loginWithTeams([10], 'MEMBER')
    postApi(() => pagedPosts([makePost()]))

    renderRoute('/')
    await screen.findByRole('link', { name: /번개FC/ })

    expect(screen.queryByRole('navigation', { name: '모집글 보기' })).not.toBeInTheDocument()
  })

  it('우리 팀 글 옆에 답하지 않은 신청의 총 건수를 붙이고, 0이면 붙이지 않는다', async () => {
    loginWithTeams([10, 11])
    server.use(
      http.get('*/api/v1/teams/10/posts', () =>
        HttpResponse.json({ items: [makeTeamPost({ id: 1, pendingCount: 2 })], page: 0, size: 50, totalElements: 1 }),
      ),
      http.get('*/api/v1/teams/11/posts', () =>
        HttpResponse.json({ items: [makeTeamPost({ id: 2, pendingCount: 1 })], page: 0, size: 50, totalElements: 1 }),
      ),
    )
    postApi(() => pagedPosts([makePost()]))

    renderRoute('/')

    expect(await screen.findByRole('link', { name: '우리 팀 글, 답하지 않은 신청 3건' })).toBeInTheDocument()
  })

  it('답하지 않은 신청이 없으면 숫자 없이 우리 팀 글만 보인다', async () => {
    loginWithTeams([10])
    postApi(() => pagedPosts([makePost()]))

    renderRoute('/')

    const mine = await screen.findByRole('link', { name: '우리 팀 글' })
    expect(mine).not.toHaveTextContent(/d/)
  })
})
