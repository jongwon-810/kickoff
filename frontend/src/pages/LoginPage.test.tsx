import { onlineManager } from '@tanstack/react-query'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { onTestFinished } from 'vitest'
import { gate } from '../test/gate'
import { LOGIN_HEADING } from '../test/headings'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { fakeToken } from '../test/token'

const REISSUE = '*/api/v1/auth/reissue'
const LOGIN = '*/api/v1/auth/login'

const issued = () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })
const noCookie = () => new HttpResponse(null, { status: 401 })

const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })
const button = () => screen.getByRole('button', { name: '로그인' })

async function fillAndSubmit() {
  await userEvent.type(await screen.findByLabelText('이메일'), 'kim@example.com')
  await userEvent.type(screen.getByLabelText('비밀번호'), 'test-password')
  await userEvent.click(button())
}

/** 로그인 요청 본문을 모은다. */
function loginApi(respond: () => Response | Promise<Response> = issued) {
  const bodies: unknown[] = []
  server.use(
    http.post(LOGIN, async ({ request }) => {
      bodies.push(await request.json())
      return respond()
    }),
  )
  return bodies
}

describe('로그인 화면', () => {
  beforeEach(() => {
    server.use(
      http.post(REISSUE, noCookie),
      http.get('*/api/v1/posts', () => HttpResponse.json({ items: [], page: 0, size: 20, totalElements: 0 })),
      http.get('*/api/v1/members/me', () =>
        HttpResponse.json({ id: 1, email: 'kim@example.com', nickname: '골키퍼', phone: null }),
      ),
    )
  })

  it('로그인하면_원래_가려던_화면으로', async () => {
    const bodies = loginApi()
    const { router } = renderRoute('/me')
    await heading(LOGIN_HEADING)

    await fillAndSubmit()

    expect(await heading('내 정보')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/me')
    expect(bodies).toEqual([{ email: 'kim@example.com', password: 'test-password' }])
  })

  it('이_기기가_푸시를_받던_중이면_로그인한_계정으로_구독을_옮긴다', async () => {
    // 앞 사람이 로그아웃 없이 세션만 끝났어도, 이제 로그인한 사람의 알림이 오게 한다(알림 설계 7.2).
    const endpoint = 'https://web.push.apple.com/abc'
    const subscription = {
      endpoint,
      toJSON: () => ({ endpoint, keys: { p256dh: 'pkey', auth: 'akey' } }),
      unsubscribe: vi.fn(),
    }
    const registration = { pushManager: { getSubscription: async () => subscription } }
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { ready: Promise.resolve(registration), getRegistration: async () => registration },
    })
    onTestFinished(() => {
      Reflect.deleteProperty(navigator, 'serviceWorker')
    })
    const saved: { body: unknown; auth: string | null }[] = []
    server.use(
      http.post('*/api/v1/push/subscriptions', async ({ request }) => {
        saved.push({ body: await request.json(), auth: request.headers.get('Authorization') })
        return new HttpResponse(null, { status: 204 })
      }),
    )
    loginApi()
    renderRoute('/login')
    await heading(LOGIN_HEADING)

    await fillAndSubmit()

    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]).toEqual({
      body: { endpoint, keys: { p256dh: 'pkey', auth: 'akey' } },
      auth: `Bearer ${fakeToken('1')}`,
    })
    expect(subscription.unsubscribe).not.toHaveBeenCalled()
  })

  it.each(['//evil.example', '/\\evil.example', '/\t/evil.example', 'https://evil.example'])(
    '외부_주소로는_이동하지_않는다: %j',
    async (from) => {
      loginApi()
      const { router } = renderRoute('/login')
      await heading(LOGIN_HEADING)
      await act(() => router.navigate('/login', { state: { from } }))

      await fillAndSubmit()

      expect(await heading('모집글')).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/')
    },
  )

  it('로그인_실패_메시지를_보여준다', async () => {
    let reissues = 0
    server.use(
      http.post(REISSUE, () => {
        reissues += 1
        return noCookie()
      }),
    )
    loginApi(() =>
      HttpResponse.json(
        { code: 'LOGIN_FAILED', message: '이메일 또는 비밀번호가 올바르지 않습니다.' },
        { status: 401 },
      ),
    )
    const { router } = renderRoute('/login')

    await fillAndSubmit()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '이메일 또는 비밀번호가 올바르지 않습니다.',
    )
    expect(router.state.location.pathname).toBe('/login')
    expect(screen.getByLabelText('이메일')).toHaveValue('kim@example.com')
    expect(reissues).toBe(1)
  })

  it('빈_값은_보내지_않는다', async () => {
    const bodies = loginApi()
    renderRoute('/login')
    await heading(LOGIN_HEADING)

    await userEvent.click(button())

    expect(screen.getByLabelText('이메일')).toHaveAccessibleDescription('이메일을 입력해 주세요.')
    expect(screen.getByLabelText('비밀번호')).toHaveAccessibleDescription(
      '비밀번호는 8자 이상이어야 합니다.',
    )
    expect(screen.getByLabelText('이메일')).toHaveAttribute('aria-invalid', 'true')
    expect(bodies).toHaveLength(0)
  })

  it('제출_중에는_다시_보낼_수_없다', async () => {
    const reply = gate()
    const bodies = loginApi(async () => {
      await reply.opened
      return issued()
    })
    renderRoute('/login')

    await fillAndSubmit()
    await waitFor(() => expect(button()).toBeDisabled())
    await userEvent.click(button())
    reply.open()

    expect(await heading('모집글')).toBeInTheDocument()
    expect(bodies).toHaveLength(1)
  })

  it('로그인_상태를_확인하지_못해도_로그인할_수_있다', async () => {
    server.use(http.post(REISSUE, () => HttpResponse.error()))
    loginApi()
    renderRoute('/login')

    await fillAndSubmit()

    expect(await heading('모집글')).toBeInTheDocument()
  })

  it('기기가_오프라인이어도_실패를_알린다', async () => {
    onlineManager.setOnline(false)
    onTestFinished(() => onlineManager.setOnline(true))
    loginApi(() => HttpResponse.error())
    renderRoute('/login')

    await fillAndSubmit()

    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.')
  })
})
