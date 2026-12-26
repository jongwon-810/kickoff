import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { makePost, makeTeamPost, pagedPosts } from '../test/postFixtures'
import { makeMyTeam } from '../test/requestFixtures'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { fakeToken } from '../test/token'

const MY_TEAMS = '*/api/v1/members/me/teams'

function paged<T>(items: T[]) {
  return { items, page: 0, size: 50, totalElements: items.length }
}

function loginWith(teams: ReturnType<typeof makeMyTeam>[]) {
  server.use(
    http.post('*/api/v1/auth/reissue', () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })),
    http.get(MY_TEAMS, () => HttpResponse.json(teams)),
    http.get('*/api/v1/posts', () => HttpResponse.json(pagedPosts([]))),
  )
}

function teamPosts(teamId: number, items: ReturnType<typeof makeTeamPost>[]) {
  server.use(http.get(`*/api/v1/teams/${teamId}/posts`, () => HttpResponse.json(paged(items))))
}

beforeEach(() => {
  server.use(http.post('*/api/v1/auth/reissue', () => new HttpResponse(null, { status: 401 })))
})

describe('우리 팀 글', () => {
  it('로그인하지 않았으면 로그인 화면으로 보낸다', async () => {
    const { router } = renderRoute('/posts/mine')

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  })

  it('모집 중과 마감으로 묶어 보여 주고, 윗부분은 글 상세로 간다', async () => {
    loginWith([makeMyTeam({ id: 10, name: '번개FC' })])
    teamPosts(10, [
      makeTeamPost({ id: 1, requestCount: 3, pendingCount: 2 }),
      makeTeamPost({ id: 2, status: 'CLOSED', requestCount: 1 }),
    ])

    renderRoute('/posts/mine')

    const heads = await screen.findAllByRole('heading', { level: 2 })
    expect(heads.map((head) => head.textContent)).toEqual(['모집 중1개', '마감1개'])
    await userEvent.click(screen.getByRole('button', { name: /마감/ }))
    const cards = screen.getAllByRole('article')
    expect(within(cards[0]).getByRole('link', { name: /번개FC/ })).toHaveAttribute('href', '/posts/1')
    expect(within(cards[1]).getByRole('link', { name: /번개FC/ })).toHaveAttribute('href', '/posts/2')
  })

  it('마감 묶음은 처음에는 접혀 있고, 머리를 누르면 펼쳐지고 다시 누르면 접힌다', async () => {
    loginWith([makeMyTeam({ id: 10, name: '번개FC' })])
    teamPosts(10, [makeTeamPost({ id: 1 }), makeTeamPost({ id: 2, status: 'CLOSED', requestCount: 1 })])

    renderRoute('/posts/mine')

    const toggle = await screen.findByRole('button', { name: /마감/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getAllByRole('article')).toHaveLength(1)

    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getAllByRole('article')).toHaveLength(2)

    await userEvent.click(toggle)
    expect(screen.getAllByRole('article')).toHaveLength(1)
  })

  it('받은 신청 줄은 신청 탭의 그 글로 가고, 답하지 않은 신청이 있으면 그 수를 먼저 보여 준다', async () => {
    loginWith([makeMyTeam({ id: 10, name: '번개FC' })])
    teamPosts(10, [
      makeTeamPost({ id: 1, requestCount: 3, pendingCount: 2 }),
      makeTeamPost({ id: 3, requestCount: 0 }),
      makeTeamPost({ id: 2, status: 'CLOSED', requestCount: 1 }),
    ])

    renderRoute('/posts/mine')

    await userEvent.click(await screen.findByRole('button', { name: /마감/ }))
    const waiting = await screen.findByRole('link', { name: /^답하지 않은 신청 2건/ })
    expect(waiting).toHaveAttribute('href', '/requests?post=1')
    expect(waiting).toHaveTextContent('총 3건')
    expect(screen.getByRole('link', { name: /받은 신청 1건/ })).toHaveTextContent('경기 확정')
    // 신청이 없는 글은 갈 곳이 없어 링크가 아니라 안내만 있다.
    expect(screen.getByText('아직 받은 신청이 없어요')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /아직 받은 신청이 없어요/ })).not.toBeInTheDocument()
  })

  it('카드는 시간, 팀, 구장만 보여 주고 비용과 모집 상태 칩은 없다', async () => {
    loginWith([makeMyTeam({ id: 10, name: '번개FC' })])
    teamPosts(10, [makeTeamPost({ id: 1, requestCount: 0 })])

    renderRoute('/posts/mine')

    const card = await screen.findByRole('article')
    expect(card).toHaveTextContent('번개FC')
    expect(card).toHaveTextContent('손기정체육공원')
    expect(card).not.toHaveTextContent('반반')
    expect(card).not.toHaveTextContent('모집 중')
  })

  it('여러 팀의 글을 시작이 이른 순으로 합친다', async () => {
    loginWith([makeMyTeam({ id: 10, name: '번개FC' }), makeMyTeam({ id: 11, name: '별FC', role: 'MANAGER' })])
    teamPosts(10, [makeTeamPost({ id: 1, matchAt: '2026-12-12T03:00:00Z' })])
    teamPosts(11, [
      makeTeamPost({
        id: 2,
        matchAt: '2026-12-10T03:00:00Z',
        host: { ...makePost().host, id: 11, name: '별FC' },
      }),
    ])

    renderRoute('/posts/mine')

    await screen.findAllByRole('article')
    const links = screen.getAllByRole('link', { name: /FC/ }).filter((link) => link.getAttribute('href')?.startsWith('/posts/'))
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/posts/2', '/posts/1'])
  })

  it('글이 없으면 안내하고 글쓰기로 보낸다', async () => {
    loginWith([makeMyTeam({ id: 10 })])
    teamPosts(10, [])

    renderRoute('/posts/mine')

    expect(await screen.findByText('올린 글이 없어요')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '글쓰기' }).at(-1)).toHaveAttribute('href', '/posts/new')
  })

  it('팀이 없으면 팀 만들기를, 팀원뿐이면 팀장과 운영진이 올린다고 안내한다', async () => {
    loginWith([])
    const first = renderRoute('/posts/mine')
    expect(await screen.findByText('팀을 만들면 글을 올릴 수 있어요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '팀 만들기' })).toHaveAttribute('href', '/teams/new')
    first.unmount()

    loginWith([makeMyTeam({ role: 'MEMBER' })])
    renderRoute('/posts/mine')
    expect(await screen.findByText('글은 팀장과 운영진이 올려요')).toBeInTheDocument()
  })

  it('한 팀을 불러오지 못해도 다른 팀의 글은 보이고, 그 팀만 다시 시도할 수 있다', async () => {
    loginWith([makeMyTeam({ id: 10, name: '번개FC' }), makeMyTeam({ id: 11, name: '별FC' })])
    teamPosts(10, [makeTeamPost({ id: 1 })])
    let failing = true
    server.use(
      http.get('*/api/v1/teams/11/posts', () =>
        failing ? HttpResponse.error() : HttpResponse.json(paged([makeTeamPost({ id: 2, host: { ...makePost().host, id: 11, name: '별FC' } })])),
      ),
    )

    renderRoute('/posts/mine')

    expect(await screen.findByRole('alert')).toHaveTextContent('별FC의 글을 불러오지 못했어요')
    expect(screen.getByRole('link', { name: /번개FC/ })).toBeInTheDocument()

    failing = false
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByRole('link', { name: /별FC/ })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('위쪽 탭에서 전체 목록으로 돌아갈 수 있고, 우리 팀 글에는 답하지 않은 신청 수가 붙는다', async () => {
    loginWith([makeMyTeam({ id: 10 })])
    teamPosts(10, [makeTeamPost({ id: 1, requestCount: 3, pendingCount: 2 }), makeTeamPost({ id: 4, pendingCount: 1 })])

    renderRoute('/posts/mine')

    const mine = await screen.findByRole('link', { name: '우리 팀 글, 답하지 않은 신청 3건' })
    expect(mine).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: '모집 중' })).toHaveAttribute('href', '/')
  })
})
