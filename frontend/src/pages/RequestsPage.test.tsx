import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import type { MyTeam } from '../api/team'
import { makeGameDetail } from '../test/gameFixtures'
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

const received = (teamId: number, items: object[], totalElements?: number) =>
  http.get(`*/api/v1/teams/${teamId}/requests/received`, () => HttpResponse.json(paged(items, totalElements)))
const sent = (teamId: number, items: object[], totalElements?: number) =>
  http.get(`*/api/v1/teams/${teamId}/requests`, () => HttpResponse.json(paged(items, totalElements)))

/** 우리 팀(새벽FC, 20)이 주최한 글. 신청 팀은 따로 정한다. */
const ourPost = (overrides: Parameters<typeof makePost>[0] = {}) =>
  makePost({ host: { ...makePost().host, id: 20, name: '새벽FC' }, ...overrides })

const applicant = (id: number, name: string) => ({ ...makeRequest().applicant, id, name })

beforeEach(() => {
  server.use(
    http.get('*/api/v1/posts', () => HttpResponse.json(paged([]))),
    // 받은 신청과 보낸 신청은 기본으로 없다. 필요한 테스트가 다시 정한다.
    received(20, []),
    sent(20, []),
  )
})

describe('신청 화면', () => {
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

  it('받은 신청이 없으면 없다고 알려 준다', async () => {
    loginAs([makeMyTeam()])

    renderRoute('/requests')

    expect(await screen.findByText('아직 받은 신청이 없어요.')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '받은 신청' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('받은 신청', () => {
  it('같은 경기에 온 신청을 한 묶음으로 보여 주고, 받은 팀을 나란히 비교하게 한다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      received(20, [
        makeRequest({ id: 1, post: ourPost(), applicant: applicant(30, '천둥FC'), message: '한 판 붙어요' }),
        makeRequest({ id: 2, post: ourPost(), applicant: applicant(31, '야간FC') }),
        makeRequest({
          id: 3,
          post: ourPost({ id: 2, matchAt: '2026-12-12T05:00:00Z' }),
          applicant: applicant(32, '새싹FC'),
        }),
      ]),
    )

    renderRoute('/requests')

    const first = await screen.findByRole('region', { name: '12/6 일 06:00 – 08:00' })
    expect(within(first).getByText('손기정체육공원 · 신청 2팀')).toBeInTheDocument()
    expect(within(first).getByRole('link', { name: '천둥FC' })).toHaveAttribute('href', '/teams/30')
    expect(within(first).getByRole('link', { name: '야간FC' })).toBeInTheDocument()
    expect(within(first).getByText('한 판 붙어요')).toBeInTheDocument()
    expect(within(first).getAllByText('매너 4.2 · 노쇼 0')).toHaveLength(2)
    expect(within(first).queryByText('새싹FC')).not.toBeInTheDocument()

    const second = screen.getByRole('region', { name: '12/12 토 14:00 – 16:00' })
    expect(within(second).getByText('손기정체육공원 · 신청 1팀')).toBeInTheDocument()
    expect(within(second).getByRole('link', { name: '새싹FC' })).toBeInTheDocument()
    // 묶음 머리글을 누르면 그 글로 간다.
    expect(within(first).getByRole('link', { name: /12\/6 일 06:00 – 08:00/ })).toHaveAttribute('href', '/posts/1')
  })

  it('탭 이름에 답하지 않은 신청의 수를 붙인다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      received(20, [
        makeRequest({ id: 1, post: ourPost(), applicant: applicant(30, '천둥FC') }),
        makeRequest({ id: 2, post: ourPost(), applicant: applicant(31, '야간FC') }),
        makeRequest({ id: 3, post: ourPost(), applicant: applicant(32, '거절FC'), status: 'REJECTED' }),
      ]),
    )

    renderRoute('/requests')

    expect(await screen.findByRole('tab', { name: '받은 신청, 답하지 않은 신청 2건' })).toHaveTextContent('2')
  })

  it('수락을 누르면 확인 패널이 나오고, 확인하면 수락하고 경기 화면으로 이동한다', async () => {
    loginAs([makeMyTeam()])
    const items = [makeRequest({ post: ourPost(), applicant: applicant(30, '천둥FC') })]
    let accepted = false
    server.use(
      http.get('*/api/v1/teams/20/requests/received', () => HttpResponse.json(paged(items))),
      http.post('*/api/v1/requests/500/accept', () => {
        accepted = true
        return HttpResponse.json({ gameId: 9, matchAt: '2026-12-05T21:00:00Z', endAt: '2026-12-05T23:00:00Z' })
      }),
      http.get('*/api/v1/games/9', () => HttpResponse.json(makeGameDetail({ id: 9 }))),
    )
    const { router } = renderRoute('/requests')

    await userEvent.click(await screen.findByRole('button', { name: '수락' }))
    const sheet = screen.getByRole('alertdialog', { name: '천둥FC의 신청을 수락할까요?' })
    expect(sheet).toHaveAccessibleDescription('경기가 확정되고 다른 신청은 거절돼요.')
    await userEvent.click(within(sheet).getByRole('button', { name: '수락' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/games/9'))
    expect(accepted).toBe(true)
    expect(await screen.findByRole('heading', { level: 1, name: '번개FC vs 새벽FC' })).toBeInTheDocument()
  })

  it('수락 확인에서 취소하면 아무것도 보내지 않고, Escape로도 닫힌다', async () => {
    loginAs([makeMyTeam()])
    server.use(received(20, [makeRequest({ post: ourPost(), applicant: applicant(30, '천둥FC') })]))
    let asked = false
    server.use(http.post('*/api/v1/requests/500/accept', () => ((asked = true), HttpResponse.json({}))))
    renderRoute('/requests')

    await userEvent.click(await screen.findByRole('button', { name: '수락' }))
    expect(screen.getByRole('button', { name: '취소' })).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '수락' }))
    await userEvent.keyboard('{Escape}')

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(asked).toBe(false)
  })

  it('수락할 수 없으면 확인 패널 안에 이유를 보여 준다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      received(20, [makeRequest({ post: ourPost(), applicant: applicant(30, '천둥FC') })]),
      http.post('*/api/v1/requests/500/accept', () =>
        HttpResponse.json(
          { code: 'APPLICANT_TIME_CONFLICT', message: '신청 팀에 같은 시간대의 확정 경기가 있습니다.' },
          { status: 409 },
        ),
      ),
    )
    renderRoute('/requests')

    await userEvent.click(await screen.findByRole('button', { name: '수락' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '수락' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('신청 팀에 같은 시간대의 확정 경기가 있습니다.')
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })

  it('팀장은 확인한 뒤 거절한다', async () => {
    loginAs([makeMyTeam()])
    let items = [makeRequest({ post: ourPost(), applicant: applicant(30, '천둥FC') })]
    server.use(
      http.get('*/api/v1/teams/20/requests/received', () => HttpResponse.json(paged(items))),
      http.post('*/api/v1/requests/500/reject', () => {
        items = [makeRequest({ status: 'REJECTED', post: ourPost(), applicant: applicant(30, '천둥FC') })]
        return HttpResponse.json(items[0])
      }),
    )
    renderRoute('/requests')

    await userEvent.click(await screen.findByRole('button', { name: '거절' }))
    const panel = screen.getByRole('alertdialog', { name: '천둥FC의 신청을 거절할까요?' })
    await userEvent.click(within(panel).getByRole('button', { name: '거절' }))

    expect(await screen.findByText('거절됨')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '수락' })).not.toBeInTheDocument()
  })

  it('운영진은 보기만 하고 수락·거절은 팀장만 할 수 있다고 알려 준다', async () => {
    loginAs([makeMyTeam({ role: 'MANAGER' })])
    server.use(received(20, [makeRequest({ post: ourPost(), applicant: applicant(30, '천둥FC') })]))

    renderRoute('/requests')

    expect(await screen.findByText('천둥FC')).toBeInTheDocument()
    expect(screen.getByText('수락과 거절은 팀장만 할 수 있어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '수락' })).not.toBeInTheDocument()
  })

  it('마감된 글의 신청에는 수락·거절이 없다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      received(20, [
        makeRequest({
          status: 'ACCEPTED',
          post: ourPost({ status: 'CLOSED' }),
          applicant: applicant(30, '천둥FC'),
        }),
        makeRequest({
          id: 501,
          status: 'REJECTED',
          post: ourPost({ status: 'CLOSED' }),
          applicant: applicant(31, '야간FC'),
        }),
      ]),
    )

    renderRoute('/requests')

    expect(await screen.findByText('수락됨')).toBeInTheDocument()
    expect(screen.getByText(/수락된 신청이에요/)).toBeInTheDocument()
    expect(screen.getByText('거절됨')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '수락' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '거절' })).not.toBeInTheDocument()
  })

  it('불러오지 못하면 안내하고 다시 시도할 수 있다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      http.get('*/api/v1/teams/20/requests/received', () => HttpResponse.error(), { once: true }),
      received(20, [makeRequest({ post: ourPost(), applicant: applicant(30, '천둥FC') })]),
    )
    renderRoute('/requests')

    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.')
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByText('천둥FC')).toBeInTheDocument()
  })

  it('한 번에 받는 건수를 넘으면 최근 건만 보인다고 알려 준다', async () => {
    loginAs([makeMyTeam()])
    server.use(received(20, [makeRequest({ post: ourPost(), applicant: applicant(30, '천둥FC') })], 51))

    renderRoute('/requests')

    expect(await screen.findByText('최근 50건만 보여요.')).toBeInTheDocument()
  })
})

describe('보낸 신청', () => {
  async function openSent() {
    await userEvent.click(await screen.findByRole('tab', { name: '보낸 신청' }))
  }

  it('보낸 신청을 상태와 함께 보여 주고, 글로 갈 수 있다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      sent(20, [
        makeRequest({ message: '잘 부탁드려요' }),
        makeRequest({
          id: 501,
          status: 'ACCEPTED',
          post: makePost({ id: 2, host: { ...makePost().host, id: 11, name: '천둥FC' }, status: 'CLOSED' }),
        }),
        makeRequest({ id: 502, status: 'REJECTED', post: makePost({ id: 3 }) }),
      ]),
    )
    renderRoute('/requests')

    await openSent()

    expect(await screen.findByRole('link', { name: '천둥FC' })).toHaveAttribute('href', '/posts/2')
    expect(screen.getAllByRole('link', { name: '번개FC' })[0]).toHaveAttribute('href', '/posts/1')
    expect(screen.getByText('대기 중')).toBeInTheDocument()
    expect(screen.getByText('수락됨')).toBeInTheDocument()
    expect(screen.getByText('거절됨')).toBeInTheDocument()
    expect(screen.getByText('잘 부탁드려요')).toBeInTheDocument()
    expect(screen.getByText(/수락된 신청이에요/)).toBeInTheDocument()
    expect(screen.getAllByText('12/6 일 06:00 – 08:00')).toHaveLength(3)
    // 대기 중인 신청만 취소할 수 있다.
    expect(screen.getAllByRole('button', { name: '신청 취소' })).toHaveLength(1)
  })

  it('보낸 신청이 없으면 안내한다', async () => {
    loginAs([makeMyTeam()])
    renderRoute('/requests')

    await openSent()

    expect(await screen.findByText(/보낸 신청이 없어요/)).toBeInTheDocument()
  })

  it('대기 중인 신청은 확인한 뒤 취소하고, 취소하면 목록에서 사라진다', async () => {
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
    await openSent()

    await userEvent.click(await screen.findByRole('button', { name: '신청 취소' }))
    const panel = screen.getByRole('alertdialog', { name: '번개FC에 보낸 신청을 취소할까요?' })
    await userEvent.click(within(panel).getByRole('button', { name: '신청 취소' }))

    expect(await screen.findByText(/보낸 신청이 없어요/)).toBeInTheDocument()
    expect(screen.queryByText('취소함')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '번개FC' })).not.toBeInTheDocument()
  })

  it('이미 취소한 신청은 보낸 신청에 나오지 않는다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      sent(20, [
        makeRequest({ status: 'CANCELED' }),
        makeRequest({
          id: 501,
          status: 'REJECTED',
          post: makePost({ id: 2, host: { ...makePost().host, name: '천둥FC' } }),
        }),
      ]),
    )
    renderRoute('/requests')
    await openSent()

    expect(await screen.findByRole('link', { name: '천둥FC' })).toBeInTheDocument()
    expect(screen.queryByText('취소함')).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })

  it('취소할 수 없으면 이유를 알려 준다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      sent(20, [makeRequest()]),
      http.delete('*/api/v1/requests/500', () =>
        HttpResponse.json({ code: 'REQUEST_NOT_PENDING', message: '대기 중인 신청이 아닙니다.' }, { status: 409 }),
      ),
    )
    renderRoute('/requests')
    await openSent()

    await userEvent.click(await screen.findByRole('button', { name: '신청 취소' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '신청 취소' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('대기 중인 신청이 아닙니다.')
  })

  it('불러오지 못하면 안내하고 다시 시도할 수 있다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      http.get('*/api/v1/teams/20/requests', () => HttpResponse.error(), { once: true }),
      sent(20, [makeRequest()]),
    )
    renderRoute('/requests')
    await openSent()

    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.')
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByText('대기 중')).toBeInTheDocument()
  })

  it('한 번에 받는 건수를 넘으면 최근 건만 보인다고 알려 준다', async () => {
    loginAs([makeMyTeam()])
    server.use(sent(20, [makeRequest()], 51))
    renderRoute('/requests')
    await openSent()

    expect(await screen.findByText('최근 50건만 보여요.')).toBeInTheDocument()
  })
})

describe('팀이 여러 개일 때', () => {
  it('팀장·운영진인 팀만 칩으로 고르고, 고른 팀의 신청만 보여 준다', async () => {
    loginAs([
      makeMyTeam(),
      makeMyTeam({ id: 21, name: '야간FC', role: 'MANAGER' }),
      makeMyTeam({ id: 22, name: '멤버FC', role: 'MEMBER' }),
    ])
    server.use(
      received(20, [makeRequest({ post: ourPost(), applicant: applicant(30, '천둥FC') })]),
      received(21, [
        makeRequest({
          id: 600,
          post: makePost({ host: { ...makePost().host, id: 21, name: '야간FC' } }),
          applicant: applicant(40, '새싹FC'),
        }),
      ]),
    )
    renderRoute('/requests')

    const group = await screen.findByRole('group', { name: '팀 선택' })
    expect(within(group).getByRole('button', { name: '새벽FC' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(group).queryByRole('button', { name: '멤버FC' })).not.toBeInTheDocument()
    expect(await screen.findByText('천둥FC')).toBeInTheDocument()
    expect(screen.queryByText('새싹FC')).not.toBeInTheDocument()

    await userEvent.click(within(group).getByRole('button', { name: '야간FC' }))

    expect(await screen.findByText('새싹FC')).toBeInTheDocument()
    expect(screen.queryByText('천둥FC')).not.toBeInTheDocument()
    expect(within(group).getByRole('button', { name: '야간FC' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('팀이 하나면 팀 칩을 그리지 않는다', async () => {
    loginAs([makeMyTeam()])

    renderRoute('/requests')

    await screen.findByText('아직 받은 신청이 없어요.')
    expect(screen.queryByRole('group', { name: '팀 선택' })).not.toBeInTheDocument()
  })
})
