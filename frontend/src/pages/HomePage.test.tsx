import { onlineManager } from '@tanstack/react-query'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { onTestFinished } from 'vitest'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'

const HELLO = '*/api/v1/hello'

describe('홈 화면', () => {
  // 모든 화면은 로그인 상태를 확인한다.
  beforeEach(() => {
    server.use(http.post('*/api/v1/auth/reissue', () => new HttpResponse(null, { status: 401 })))
  })

  it('서버에 연결되면 알려준다', async () => {
    server.use(http.get(HELLO, () => HttpResponse.json({ message: 'hello' })))

    renderRoute('/')

    expect(screen.getByText('서버 확인 중…')).toBeInTheDocument()
    expect(await screen.findByText('서버에 연결됐습니다.')).toBeInTheDocument()
  })

  it('구장 찾기 화면으로 갈 수 있다', async () => {
    server.use(
      http.get(HELLO, () => HttpResponse.json({ message: 'hello' })),
      http.get('*/api/v1/stadiums', () => HttpResponse.json({ items: [], page: 0, size: 50, totalElements: 0 })),
    )
    renderRoute('/')

    await userEvent.click(screen.getByRole('link', { name: '구장 찾기' }))

    expect(await screen.findByRole('heading', { level: 1, name: '구장 찾기' })).toBeInTheDocument()
  })

  it('연결에 실패하면 안내하고 다시 시도할 수 있다', async () => {
    server.use(
      http.get(HELLO, () => HttpResponse.error(), { once: true }),
      http.get(HELLO, () => HttpResponse.json({ message: 'hello' })),
    )

    renderRoute('/')
    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.')

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByText('서버에 연결됐습니다.')).toBeInTheDocument()
  })

  it('기기가 오프라인이어도 확인 중에 멈추지 않고 안내한다', async () => {
    onlineManager.setOnline(false)
    onTestFinished(() => onlineManager.setOnline(true))
    server.use(http.get(HELLO, () => HttpResponse.error()))

    renderRoute('/')

    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.')
  })
})
