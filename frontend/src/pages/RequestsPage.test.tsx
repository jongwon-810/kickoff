import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

    expect(await screen.findByRole('heading', { name: '팀을 만들면 신청할 수 있어요' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '팀 만들기' })).toHaveAttribute('href', '/teams/new')
  })

  it('팀원뿐이면 팀장과 운영진만 신청한다고 알리고 경기 탭으로 보낸다', async () => {
    loginAs([makeMyTeam({ role: 'MEMBER' })])

    renderRoute('/requests')

    expect(await screen.findByRole('heading', { name: '신청은 팀장과 운영진이 해요' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '경기 보러 가기' })).toHaveAttribute('href', '/games')
  })

  it('불러오는 동안 카드 모양 뼈대를 보여 준다', async () => {
    loginAs([makeMyTeam()])

    renderRoute('/requests')

    expect(await screen.findByRole('status', { name: '신청을 불러오는 중' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: '답할 신청이 없어요' })).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: '신청을 불러오는 중' })).not.toBeInTheDocument()
  })

  it('답할 신청이 없으면 없다고 알리고 경기 탭으로 안내한다', async () => {
    loginAs([makeMyTeam()])

    renderRoute('/requests')

    expect(await screen.findByRole('heading', { name: '답할 신청이 없어요' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '경기 탭 보기' })).toHaveAttribute('href', '/games')
    expect(screen.getByRole('tab', { name: '받은 신청' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('받은 신청', () => {
  it('같은 경기에 온 신청을 한 묶음에 모아 팀끼리 비교하게 한다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      received(20, [
        makeRequest({
          id: 1,
          post: ourPost(),
          applicant: { ...applicant(30, '천둥FC'), noShowCount: 2 },
          message: '한 판 붙어요',
        }),
        makeRequest({ id: 2, post: ourPost(), applicant: applicant(31, '야간FC') }),
        makeRequest({
          id: 3,
          post: ourPost({ id: 2, matchAt: '2026-12-12T05:00:00Z' }),
          applicant: applicant(32, '새싹FC'),
        }),
      ]),
    )

    renderRoute('/requests')

    const [first, second] = await screen.findAllByRole('region')
    expect(within(first).getByRole('heading', { name: '2팀이 경기를 신청했어요' })).toBeInTheDocument()
    expect(within(first).getByRole('button', { name: '천둥FC' })).toBeInTheDocument()
    expect(within(first).getByRole('button', { name: '야간FC' })).toBeInTheDocument()
    expect(within(first).getByText('한 판 붙어요')).toBeInTheDocument()
    expect(within(first).queryByText('새싹FC')).not.toBeInTheDocument()
    // 날짜는 한국 시간이다. 머리는 링크가 아니라서 모집글로 돌아가지 않는다.
    expect(first).toHaveTextContent(/12월 6일 일요일06:00 – 08:00.*손기정체육공원/)
    expect(within(first).queryByRole('link')).not.toBeInTheDocument()
    // 노쇼가 있는 팀은 숫자가 경고색이다.
    const noShows = first.querySelectorAll('.stat-danger')
    expect(noShows).toHaveLength(1)
    expect(noShows[0]).toHaveTextContent('노쇼 2회')

    expect(within(second).queryByText(/확정돼요/)).not.toBeInTheDocument()
    expect(within(second).getByRole('button', { name: '새싹FC' })).toBeInTheDocument()
    expect(within(second).getByRole('button', { name: '수락' })).toBeInTheDocument()
  })

  it('한 팀만 신청하면 묶음 이름에 팀 이름을 쓰고, 이름 끝 받침에 맞게 조사를 붙인다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      received(20, [
        makeRequest({ id: 1, post: ourPost({ id: 1 }), applicant: applicant(30, '천둥'), message: '한 판 붙어요' }),
        makeRequest({ id: 2, post: ourPost({ id: 2, matchAt: '2026-12-12T05:00:00Z' }), applicant: applicant(31, '야간FC') }),
      ]),
    )

    renderRoute('/requests')

    const [first, second] = await screen.findAllByRole('region')
    expect(within(first).getByRole('heading')).toHaveTextContent('천둥이 경기를 신청했어요')
    expect(within(second).getByRole('heading')).toHaveTextContent('야간FC가 경기를 신청했어요')
    // 경기 정보는 위에 한 번, 신청한 팀과 메시지는 줄로 보인다.
    expect(first).toHaveTextContent(/12월 6일 일요일06:00 – 08:00.*손기정체육공원/)
    expect(first).toHaveTextContent('상급 · 매너 4.2')
    expect(first).not.toHaveTextContent('노쇼')
    expect(within(first).getByText('한 판 붙어요')).toBeInTheDocument()
    expect(within(first).getByRole('button', { name: '수락' })).toBeInTheDocument()
    expect(within(first).getByRole('button', { name: '거절' })).toBeInTheDocument()
  })

  it('평가가 없는 팀은 평가 없음으로 보인다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      received(20, [
        makeRequest({
          post: ourPost(),
          applicant: { ...applicant(30, '천둥FC'), mannerScore: null, reviewCount: 0 },
        }),
      ]),
    )

    renderRoute('/requests')

    expect(await screen.findByText('평가 없음')).toBeInTheDocument()
  })

  it('답할 신청이 있는 경기만 보이고 확정·거절된 신청은 보이지 않는다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      received(20, [
        makeRequest({
          id: 1,
          status: 'REJECTED',
          post: ourPost({ id: 11, matchAt: '2026-12-08T05:00:00Z' }),
          applicant: applicant(30, '거절FC'),
        }),
        makeRequest({
          id: 2,
          status: 'ACCEPTED',
          gameId: 70,
          post: ourPost({ id: 12, status: 'CLOSED', matchAt: '2026-12-09T05:00:00Z' }),
          applicant: applicant(31, '확정FC'),
        }),
        makeRequest({
          id: 3,
          post: ourPost({ id: 13, matchAt: '2026-12-20T05:00:00Z' }),
          applicant: applicant(32, '대기FC'),
        }),
      ]),
    )

    renderRoute('/requests')

    await screen.findByRole('region')
    expect(screen.getAllByRole('region')).toHaveLength(1)
    expect(screen.getByText('대기FC')).toBeInTheDocument()
    expect(screen.queryByText('확정FC')).not.toBeInTheDocument()
    expect(screen.queryByText('거절FC')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /이 경기 보기/ })).not.toBeInTheDocument()
  })

  it('확정·거절뿐이면 답할 신청이 없다고 알린다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      received(20, [
        makeRequest({ id: 1, status: 'ACCEPTED', gameId: 700, post: ourPost({ status: 'CLOSED' }), applicant: applicant(30, '천둥FC') }),
        makeRequest({ id: 2, status: 'REJECTED', post: ourPost({ id: 2 }), applicant: applicant(31, '야간FC') }),
      ]),
    )

    renderRoute('/requests')

    expect(await screen.findByRole('heading', { name: '답할 신청이 없어요' })).toBeInTheDocument()
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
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
    // 어떤 경기에 대한 수락인지 일시와 구장을 한 번 더 보여 준다.
    expect(sheet).toHaveTextContent('12월 6일 (일) 06:00 – 08:00')
    expect(sheet).toHaveTextContent('손기정체육공원')
    await userEvent.click(within(sheet).getByRole('button', { name: '수락' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/games/9'))
    expect(accepted).toBe(true)
    expect(await screen.findByRole('heading', { level: 1, name: '경기 상세' })).toBeInTheDocument()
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

  it('팀장은 확인한 뒤 거절하고, 다른 신청이 없으면 카드가 사라진다', async () => {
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
    expect(panel).toHaveAccessibleDescription('거절한 팀은 이 글에 다시 신청할 수 없어요.')
    await userEvent.click(within(panel).getByRole('button', { name: '거절' }))

    expect(await screen.findByRole('heading', { name: '답할 신청이 없어요' })).toBeInTheDocument()
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
  })

  it('운영진은 신청을 보기만 하고 수락·거절은 팀장이 한다고 알려 준다', async () => {
    loginAs([makeMyTeam({ role: 'MANAGER' })])
    server.use(received(20, [makeRequest({ post: ourPost(), applicant: applicant(30, '천둥FC') })]))

    renderRoute('/requests')

    expect(await screen.findByText('천둥FC')).toBeInTheDocument()
    expect(screen.getByText('운영진은 신청을 볼 수만 있어요. 수락과 거절은 팀장이 해요.')).toBeInTheDocument()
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

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('신청을 불러오지 못했어요')
    expect(alert).toHaveTextContent('서버에 연결할 수 없습니다.')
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

  it('보낸 신청은 답 기다리는 중과 답이 온 신청으로 나눠 보여 준다', async () => {
    loginAs([makeMyTeam()])
    server.use(
      sent(20, [
        makeRequest({ id: 502, status: 'REJECTED', post: makePost({ id: 3 }) }),
        makeRequest({
          id: 501,
          status: 'ACCEPTED',
          gameId: 9,
          post: makePost({ id: 2, host: { ...makePost().host, id: 11, name: '천둥FC' }, status: 'CLOSED' }),
        }),
        makeRequest({ message: '잘 부탁드려요' }),
      ]),
    )
    renderRoute('/requests')

    await openSent()

    // 대기 중 하나, 그 아래 수락됨·거절됨 순이다.
    const cards = await screen.findAllByRole('region')
    expect(cards).toHaveLength(1)
    const pending = cards[0]
    expect(within(pending).getByRole('heading')).toHaveTextContent('번개FC의 답을 기다리고 있어요')
    expect(within(pending).getByText('잘 부탁드려요')).toBeInTheDocument()
    expect(within(pending).getByRole('button', { name: '번개FC' })).toBeInTheDocument()
    expect(within(pending).getByText('새벽FC')).toBeInTheDocument()
    const accepted = screen.getByRole('link', { name: /수락했어요/ })
    expect(accepted).toHaveAttribute('href', '/games/9')
    expect(accepted).toHaveTextContent('천둥FC가 수락했어요')
    expect(accepted).toHaveTextContent('경기 확정')
    expect(screen.getByRole('heading', { name: '답 기다리는 중 1' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '답이 온 신청 2' })).toBeInTheDocument()
    const rejected = screen.getByRole('link', { name: /거절됐어요/ })
    expect(rejected).toHaveAttribute('href', '/posts/3')
    expect(accepted.compareDocumentPosition(rejected) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // 대기 중인 신청만 취소할 수 있다.
    expect(screen.getAllByRole('button', { name: '신청 취소' })).toHaveLength(1)
  })

  it('보낸 신청이 없으면 안내하고 모집글 보러 가기로 보낸다', async () => {
    loginAs([makeMyTeam()])
    renderRoute('/requests')

    await openSent()

    expect(await screen.findByRole('heading', { name: '아직 보낸 신청이 없어요' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '모집글 보러 가기' })).toHaveAttribute('href', '/')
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
    expect(panel).toHaveAccessibleDescription('취소해도 이 글에 다시 신청할 수 있어요.')
    await userEvent.click(within(panel).getByRole('button', { name: '신청 취소' }))

    expect(await screen.findByRole('heading', { name: '아직 보낸 신청이 없어요' })).toBeInTheDocument()
    expect(screen.queryByText('취소함')).not.toBeInTheDocument()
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

    expect(await screen.findByRole('link', { name: /거절됐어요/ })).toHaveTextContent('천둥FC에서 거절됐어요')
    expect(screen.getAllByRole('link', { name: /거절됐어요|수락했어요/ })).toHaveLength(1)
    expect(screen.queryByText('취소함')).not.toBeInTheDocument()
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

    expect(await screen.findByRole('alert')).toHaveTextContent('신청을 불러오지 못했어요')
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByRole('heading', { name: /번개FC\s?의 답을 기다리고 있어요/ })).toBeInTheDocument()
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
  const twoTeams = () =>
    loginAs([
      makeMyTeam(),
      makeMyTeam({ id: 21, name: '야간FC', role: 'MANAGER' }),
      makeMyTeam({ id: 22, name: '멤버FC', role: 'MEMBER' }),
    ])
  const nightPost = () => makePost({ id: 5, host: { ...makePost().host, id: 21, name: '야간FC' } })

  it('칩 없이 팀장·운영진인 팀의 신청을 한 목록에 모아 보여 준다', async () => {
    twoTeams()
    server.use(
      received(20, [makeRequest({ post: ourPost(), applicant: applicant(30, '천둥FC') })]),
      received(21, [makeRequest({ id: 600, post: nightPost(), applicant: applicant(40, '새싹FC') })]),
    )
    renderRoute('/requests')

    expect(await screen.findByText('천둥FC')).toBeInTheDocument()
    expect(await screen.findByText('새싹FC')).toBeInTheDocument()
    expect(screen.getAllByRole('region')).toHaveLength(2)
    expect(screen.queryByRole('group', { name: '팀 선택' })).not.toBeInTheDocument()
    // 운영진 팀의 카드에는 안내만 있고 버튼이 없다. 팀장 팀의 카드에는 수락이 있다.
    expect(screen.getAllByRole('button', { name: '수락' })).toHaveLength(1)
    // 탭의 숫자는 모든 팀의 합계이다.
    expect(screen.getByRole('tab', { name: '받은 신청, 답하지 않은 신청 2건' })).toBeInTheDocument()
  })

  it('필터 시트로 한 팀의 신청만 골라 볼 수 있고 보낸 신청 탭에도 이어진다', async () => {
    twoTeams()
    server.use(
      received(20, [makeRequest({ post: ourPost(), applicant: applicant(30, '천둥FC') })]),
      received(21, [makeRequest({ id: 600, post: nightPost(), applicant: applicant(40, '새싹FC') })]),
      sent(20, [makeRequest({ id: 700 })]),
      // 취소한 신청은 목록에 없으므로 개수에도 넣지 않는다.
      sent(21, [
        makeRequest({ id: 701, applicant: applicant(21, '야간FC') }),
        makeRequest({ id: 702, applicant: applicant(21, '야간FC'), status: 'CANCELED' }),
      ]),
    )
    renderRoute('/requests')
    await screen.findByText('천둥FC')
    await screen.findByText('새싹FC')

    await userEvent.click(screen.getByRole('button', { name: /필터/ }))
    await userEvent.click(screen.getByRole('radio', { name: /야간FC/ }))
    await userEvent.click(screen.getByRole('button', { name: /신청 1건 보기/ }))

    expect(screen.getByText('야간FC · 신청 1건')).toBeInTheDocument()
    expect(screen.queryByText('천둥FC')).not.toBeInTheDocument()
    expect(screen.getByText('새싹FC')).toBeInTheDocument()
    // 탭의 숫자는 고른 팀과 관계없이 모든 팀의 합계이다.
    expect(screen.getByRole('tab', { name: '받은 신청, 답하지 않은 신청 2건' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: '보낸 신청' }))
    expect(await screen.findAllByRole('heading', { name: /의 답을 기다리고 있어요/ })).toHaveLength(1)
    expect(within(screen.getByRole('tabpanel')).getByText('야간FC')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /필터/ }))
    await userEvent.click(screen.getByRole('button', { name: '초기화' }))
    expect(await screen.findAllByRole('heading', { name: /의 답을 기다리고 있어요/ })).toHaveLength(2)
  })

  it('한 팀의 신청을 불러오지 못해도 다른 팀의 카드는 보인다', async () => {
    twoTeams()
    server.use(
      received(20, [makeRequest({ post: ourPost(), applicant: applicant(30, '천둥FC') })]),
      http.get('*/api/v1/teams/21/requests/received', () => HttpResponse.error()),
    )
    renderRoute('/requests')

    expect(await screen.findByText('천둥FC')).toBeInTheDocument()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('야간FC의 신청을 불러오지 못했어요')
    expect(within(alert).getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '답할 신청이 없어요' })).not.toBeInTheDocument()
  })

  it('팀이 하나면 필터가 없다', async () => {
    loginAs([makeMyTeam()])

    renderRoute('/requests')

    await screen.findByRole('heading', { name: '답할 신청이 없어요' })
    expect(screen.queryByRole('button', { name: /필터/ })).not.toBeInTheDocument()
  })
})

describe('신청 화면 - 우리 팀 글에서 바로 오기', () => {
  const scrollIntoView = vi.fn()

  beforeEach(() => {
    scrollIntoView.mockReset()
    Element.prototype.scrollIntoView = scrollIntoView
  })

  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  })

  const pendingFor = (postId: number) =>
    makeRequest({ id: postId * 10, post: ourPost({ id: postId }), applicant: applicant(30 + postId, `상대${postId}FC`) })

  it('?post=로 열면 받은 신청 탭에서 그 글의 카드로 스크롤한다', async () => {
    loginAs([makeMyTeam()])
    server.use(received(20, [pendingFor(6), pendingFor(7)]))

    renderRoute('/requests?post=7')

    expect(await screen.findByRole('tab', { name: /받은 신청/ })).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1))
    const target = scrollIntoView.mock.contexts[0] as HTMLElement
    expect(target.id).toBe('req-post-7')
    expect(within(target).getByRole('button', { name: '상대7FC' })).toBeInTheDocument()
  })

  it('답할 신청이 없는 글이면 아무 일도 하지 않는다', async () => {
    loginAs([makeMyTeam()])
    server.use(received(20, [pendingFor(6)]))

    renderRoute('/requests?post=99')

    expect(await screen.findByRole('button', { name: '상대6FC' })).toBeInTheDocument()
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('?post= 없이 열면 스크롤하지 않는다', async () => {
    loginAs([makeMyTeam()])
    server.use(received(20, [pendingFor(6)]))

    renderRoute('/requests')

    expect(await screen.findByRole('button', { name: '상대6FC' })).toBeInTheDocument()
    expect(scrollIntoView).not.toHaveBeenCalled()
  })
})
