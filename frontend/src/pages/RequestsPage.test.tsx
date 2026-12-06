import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import type { MyTeam } from '../api/team'
import { makePost } from '../test/postFixtures'
import { makeMyTeam, makeRequest } from '../test/requestFixtures'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { fakeToken } from '../test/token'

const paged = (items: object[], totalElements = items.length) => ({ items, page: 0, size: 50, totalElements })

function loginAs(teams: MyTeam[]) {
  server.use(
    http.post('*/api/v1/auth/reissue', () => HttpResponse.json({ accessToken: fakeToken('2'), expiresIn: 1800 })),
    http.get('*/api/v1/members/me/teams', () => HttpResponse.json(teams)),
  )
}

beforeEach(() => {
  server.use(http.get('*/api/v1/posts', () => HttpResponse.json(paged([]))))
})

describe('보낸 신청', () => {
  it('팀이 없으면 팀 만들기를 안내한다', async () => {
    loginAs([])

    renderRoute('/requests')

    expect(await screen.findByText('팀을 만들면 다른 팀의 모집글에 신청할 수 있어요.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '팀 만들기' })).toHaveAttribute('href', '/teams/new')
  })

  it('멤버뿐이면 팀장이나 운영진만 보낼 수 있다고 알려 준다', async () => {
    loginAs([makeMyTeam({ role: 'MEMBER' })])

    renderRoute('/requests')

    expect(await screen.findByText('팀장이나 운영진만 신청을 보낼 수 있어요.')).toBeInTheDocument()
  })

  it('팀이 보낸 신청을 상태와 함께 보여 주고, 글로 갈 수 있다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      http.get('*/api/v1/teams/20/requests', () =>
        HttpResponse.json(
          paged([
            makeRequest({ message: '잘 부탁드려요' }),
            makeRequest({
              id: 501,
              status: 'ACCEPTED',
              post: makePost({ id: 2, host: { ...makePost().host, id: 11, name: '천둥FC' }, status: 'CLOSED' }),
            }),
            makeRequest({ id: 502, status: 'REJECTED', post: makePost({ id: 3 }) }),
          ]),
        ),
      ),
    )

    renderRoute('/requests')

    expect(await screen.findByRole('link', { name: '천둥FC' })).toHaveAttribute('href', '/posts/2')
    expect(screen.getByRole('heading', { level: 2, name: '새벽FC' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '번개FC' })[0]).toHaveAttribute('href', '/posts/1')
    expect(screen.getByText('대기 중')).toBeInTheDocument()
    expect(screen.getByText('수락됨')).toBeInTheDocument()
    expect(screen.getByText('거절됨')).toBeInTheDocument()
    expect(screen.getByText('잘 부탁드려요')).toBeInTheDocument()
    expect(screen.getByText('경기가 확정됐어요.')).toBeInTheDocument()
    expect(screen.getAllByText('12/6 일 06:00 – 08:00')).toHaveLength(3)
    expect(screen.getAllByText('손기정체육공원')).toHaveLength(3)
    // 대기 중인 신청만 취소할 수 있다.
    expect(screen.getAllByRole('button', { name: '신청 취소' })).toHaveLength(1)
  })

  it('팀이 여러 개면 팀장·운영진인 팀만 팀별로 보여 준다', async () => {
    loginAs([
      makeMyTeam(),
      makeMyTeam({ id: 21, name: '야간FC', role: 'MANAGER' }),
      makeMyTeam({ id: 22, name: '멤버FC', role: 'MEMBER' }),
    ])
    server.use(
      http.get('*/api/v1/teams/20/requests', () => HttpResponse.json(paged([makeRequest()]))),
      http.get('*/api/v1/teams/21/requests', () => HttpResponse.json(paged([]))),
    )

    renderRoute('/requests')

    expect(await screen.findByRole('heading', { level: 2, name: '새벽FC' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: '야간FC' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2, name: '멤버FC' })).not.toBeInTheDocument()
    expect(await screen.findByText(/보낸 신청이 없어요/)).toBeInTheDocument()
  })

  it('대기 중인 신청은 확인한 뒤 취소하고 목록을 다시 불러온다', async () => {
    loginAs([makeMyTeam()])
    let status: 'PENDING' | 'CANCELED' = 'PENDING'
    server.use(
      http.get('*/api/v1/teams/20/requests', () => HttpResponse.json(paged([makeRequest({ status })]))),
      http.delete('*/api/v1/requests/500', () => {
        status = 'CANCELED'
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderRoute('/requests')

    await userEvent.click(await screen.findByRole('button', { name: '신청 취소' }))
    const panel = screen.getByRole('alertdialog', { name: '번개FC에 보낸 신청을 취소할까요?' })
    await userEvent.click(within(panel).getByRole('button', { name: '신청 취소' }))

    expect(await screen.findByText('취소함')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '신청 취소' })).not.toBeInTheDocument()
  })

  it('취소할 수 없으면 이유를 알려 준다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      http.get('*/api/v1/teams/20/requests', () => HttpResponse.json(paged([makeRequest()]))),
      http.delete('*/api/v1/requests/500', () =>
        HttpResponse.json({ code: 'REQUEST_NOT_PENDING', message: '대기 중인 신청이 아닙니다.' }, { status: 409 }),
      ),
    )
    renderRoute('/requests')

    await userEvent.click(await screen.findByRole('button', { name: '신청 취소' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '신청 취소' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('대기 중인 신청이 아닙니다.')
  })

  it('불러오지 못하면 안내하고 다시 시도할 수 있다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      http.get('*/api/v1/teams/20/requests', () => HttpResponse.error(), { once: true }),
      http.get('*/api/v1/teams/20/requests', () => HttpResponse.json(paged([makeRequest()]))),
    )
    renderRoute('/requests')

    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.')
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByText('대기 중')).toBeInTheDocument()
  })

  it('한 번에 받는 건수를 넘으면 최근 건만 보인다고 알려 준다', async () => {
    loginAs([makeMyTeam()])
    server.use(http.get('*/api/v1/teams/20/requests', () => HttpResponse.json(paged([makeRequest()], 51))))

    renderRoute('/requests')

    expect(await screen.findByText('최근 50건만 보여요.')).toBeInTheDocument()
  })
})
