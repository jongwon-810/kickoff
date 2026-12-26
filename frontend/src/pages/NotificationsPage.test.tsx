import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { fakeToken } from '../test/token'

const LIST = '*/api/v1/notifications'

const item = (id: number, message: string, read: boolean, link = '/games/3') => ({
  id,
  type: 'GAME_CONFIRMED',
  message,
  link,
  read,
  createdAt: new Date(Date.now() - id * 60_000).toISOString(),
})

const paged = (items: object[]) => ({ items, page: 0, size: 20, totalElements: items.length })

function login() {
  server.use(
    http.post('*/api/v1/auth/reissue', () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })),
    http.get('*/api/v1/members/me/teams', () => HttpResponse.json([])),
    http.get('*/api/v1/games/:id', () => HttpResponse.json({}, { status: 404 })),
  )
}

test('알림을 최신순으로 보이고 안읽은 것을 구분한다', async () => {
  login()
  server.use(http.get(LIST, () => HttpResponse.json(paged([item(1, '새 알림', false), item(2, '본 알림', true)]))))
  renderRoute('/notifications')

  const list = await screen.findByRole('list', { name: '알림 목록' })
  expect(within(list).getAllByRole('link').map((link) => link.textContent)).toEqual([
    expect.stringContaining('새 알림'),
    expect.stringContaining('본 알림'),
  ])
  expect(screen.getByRole('link', { name: /새 알림/ })).toHaveClass('unread')
  expect(screen.getByRole('link', { name: /본 알림/ })).not.toHaveClass('unread')
})

test('누르면 읽음 처리하고 링크로 이동한다', async () => {
  login()
  let readId: string | undefined
  server.use(
    http.get(LIST, () => HttpResponse.json(paged([item(5, '스코어를 확인해 주세요', false, '/games/3')]))),
    http.post('*/api/v1/notifications/:id/read', ({ params }) => {
      readId = String(params.id)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { router } = renderRoute('/notifications')

  await userEvent.click(await screen.findByRole('link', { name: /스코어를 확인해 주세요/ }))

  await waitFor(() => expect(readId).toBe('5'))
  expect(router.state.location.pathname).toBe('/games/3')
})

test('모두 읽음을 누르면 목록을 다시 읽는다', async () => {
  login()
  let allRead = false
  server.use(
    http.get(LIST, () => HttpResponse.json(paged([item(1, '새 알림', allRead)]))),
    http.post('*/api/v1/notifications/read-all', () => {
      allRead = true
      return new HttpResponse(null, { status: 204 })
    }),
  )
  renderRoute('/notifications')

  await userEvent.click(await screen.findByRole('button', { name: '모두 읽음' }))

  await waitFor(() => expect(screen.getByRole('link', { name: /새 알림/ })).not.toHaveClass('unread'))
  expect(screen.getByRole('button', { name: '모두 읽음' })).toBeDisabled()
})

test('알림이 없으면 안내를 보인다', async () => {
  login()
  server.use(http.get(LIST, () => HttpResponse.json(paged([]))))
  renderRoute('/notifications')

  expect(await screen.findByText('아직 알림이 없어요')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '모두 읽음' })).toBeDisabled()
})

test('목록 20건이 다 읽혔어도 그 뒤에 안읽은 알림이 있으면 모두 읽음을 누를 수 있다', async () => {
  login()
  server.use(
    http.get(LIST, () => HttpResponse.json({ ...paged([item(1, '본 알림', true)]), totalElements: 25 })),
    http.get('*/api/v1/notifications/unread-count', () => HttpResponse.json({ count: 5 })),
  )
  renderRoute('/notifications')

  await screen.findByRole('link', { name: /본 알림/ })
  await waitFor(() => expect(screen.getByRole('button', { name: '모두 읽음' })).toBeEnabled())
})

test('스코어 알림은 둘째 줄의 점수를 따로 보여 준다', async () => {
  login()
  const message = '노원불도저가 스코어를 입력했어요. 확인해 주세요\n새벽이슬FC 2 : 3 노원불도저'
  server.use(http.get(LIST, () => HttpResponse.json(paged([item(1, message, false), item(2, '한 줄 알림', false)]))))
  renderRoute('/notifications')

  expect(await screen.findByText('노원불도저가 스코어를 입력했어요. 확인해 주세요')).toBeInTheDocument()
  expect(screen.getByText('새벽이슬FC 2 : 3 노원불도저')).toHaveClass('notification-score')
  expect(document.querySelectorAll('.notification-score')).toHaveLength(1)
})
