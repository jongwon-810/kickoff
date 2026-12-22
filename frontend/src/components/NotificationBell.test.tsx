import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { createQueryClient } from '../api/queryClient'
import { session } from '../api/session'
import { server } from '../test/server'
import { fakeToken } from '../test/token'
import { NotificationBell } from './NotificationBell'

const UNREAD = '*/api/v1/notifications/unread-count'

function renderBell() {
  const router = createMemoryRouter([{ path: '/', element: <NotificationBell /> }])
  return render(
    <QueryClientProvider client={createQueryClient({ retry: false })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

function unread(count: number) {
  server.use(http.get(UNREAD, () => HttpResponse.json({ count })))
}

const login = () => act(() => session.start(fakeToken('1')))

test('로그인하면 안읽은 개수가 종 버튼에 보인다', async () => {
  unread(3)
  login()
  renderBell()
  const link = await screen.findByRole('link', { name: '알림 3개 안읽음' })
  expect(link).toHaveAttribute('href', '/notifications')
  expect(link).toHaveTextContent('3')
})

test('10개 이상이면 9+로 보인다', async () => {
  unread(12)
  login()
  renderBell()
  expect(await screen.findByRole('link', { name: '알림 12개 안읽음' })).toHaveTextContent('9+')
})

test('안읽은 알림이 없으면 배지가 없다', async () => {
  unread(0)
  login()
  renderBell()
  const link = await screen.findByRole('link', { name: '알림' })
  expect(link).not.toHaveTextContent(/\d/)
})

test('로그인하지 않으면 종 버튼이 없고 요청도 없다', async () => {
  let asked = 0
  server.use(
    http.get(UNREAD, () => {
      asked++
      return HttpResponse.json({ count: 1 })
    }),
  )
  act(() => session.end())
  renderBell()
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(screen.queryByRole('link', { name: /알림/ })).not.toBeInTheDocument()
  expect(asked).toBe(0)
})
