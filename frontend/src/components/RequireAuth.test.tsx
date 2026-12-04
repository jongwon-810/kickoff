import { act, configure, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { onTestFinished } from 'vitest'
import { session } from '../api/session'
import { gate } from '../test/gate'
import { LOGIN_HEADING } from '../test/headings'
import { makePost, pagedPosts } from '../test/postFixtures'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { fakeToken } from '../test/token'

const REISSUE = '*/api/v1/auth/reissue'
const POSTS = '*/api/v1/posts'

const noCookie = () =>
  HttpResponse.json({ code: 'INVALID_REFRESH_TOKEN', message: '다시 로그인해 주세요.' }, { status: 401 })
const issued = () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })
const posts = () => HttpResponse.json(pagedPosts([makePost()]))
const postShown = () => screen.findByRole('link', { name: /번개FC/ })

const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })

describe('보호 화면', () => {
  beforeEach(() => {
    server.use(
      http.get('*/api/v1/members/me', () =>
        HttpResponse.json({ id: 1, email: 'kim@example.com', nickname: '골키퍼', phone: null }),
      ),
    )
  })

  it('비로그인으로_내_정보에_가면_로그인_화면', async () => {
    server.use(http.post(REISSUE, noCookie))

    const { router } = renderRoute('/me')

    expect(await heading(LOGIN_HEADING)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.state).toEqual({ from: '/me' })
  })

  it('쿠키가_있으면_새로고침해도_내_정보', async () => {
    server.use(http.post(REISSUE, issued))

    const { router } = renderRoute('/me')

    expect(await heading('내 정보')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/me')
  })

  it('서버에_연결할_수_없으면_안내하고_다시_시도', async () => {
    server.use(
      http.post(REISSUE, () => HttpResponse.error(), { once: true }),
      http.post(REISSUE, issued),
    )

    const { router } = renderRoute('/me')
    expect(await screen.findByRole('alert')).toHaveTextContent('로그인 상태를 확인하지 못했습니다.')
    expect(router.state.location.pathname).toBe('/me')

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await heading('내 정보')).toBeInTheDocument()
  })

  it('확인_중에는_로그인으로_보내지_않는다', async () => {
    const reply = gate()
    server.use(
      http.post(REISSUE, async () => {
        await reply.opened
        return issued()
      }),
    )

    const { router } = renderRoute('/me')

    expect(await screen.findByText('로그인 확인 중…')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/me')
    reply.open()
    expect(await heading('내 정보')).toBeInTheDocument()
  })

  it('StrictMode에서도_재발급은_한_번', async () => {
    configure({ reactStrictMode: true })
    onTestFinished(() => configure({ reactStrictMode: false }))
    let calls = 0
    server.use(
      http.post(REISSUE, () => {
        calls += 1
        return issued()
      }),
    )

    renderRoute('/me')

    expect(await heading('내 정보')).toBeInTheDocument()
    expect(calls).toBe(1)
  })

  it.each(['/login', '/signup'])('로그인한_사람이_%s에_가면_홈', async (path) => {
    server.use(http.post(REISSUE, issued), http.get(POSTS, posts))

    const { router } = renderRoute(path)

    expect(await heading('모집글')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })
})

describe('세션에 따른 조회 캐시', () => {
  it('비로그인_첫_방문에도_홈_조회가_끝난다', async () => {
    const reply = gate()
    server.use(
      http.post(REISSUE, noCookie),
      http.get(POSTS, async () => {
        await reply.opened
        return posts()
      }),
    )

    renderRoute('/')
    await waitFor(() => expect(session.getStatus()).toBe('anonymous'))
    reply.open()

    expect(await postShown()).toBeInTheDocument()
  })

  /** 로그인한 상태로 홈을 연다. 홈의 모집글 조회 횟수를 센다. */
  async function openHomeSignedIn() {
    const counter = { posts: 0 }
    server.use(
      http.post(REISSUE, issued),
      http.get(POSTS, () => {
        counter.posts += 1
        return posts()
      }),
    )
    renderRoute('/')
    await waitFor(() => expect(session.getStatus()).toBe('authenticated'))
    await postShown()
    return counter
  }

  it.each([
    ['다른 회원', () => session.start(fakeToken('2'))],
    ['로그아웃', () => session.end()],
  ])('%s(으)로_바뀌면_조회를_다시_한다', async (_name, changeSession) => {
    const counter = await openHomeSignedIn()

    act(changeSession)

    await waitFor(() => expect(counter.posts).toBe(2))
    expect(await postShown()).toBeInTheDocument()
  })

  it('같은_회원의_새_토큰은_다시_조회하지_않는다', async () => {
    const counter = await openHomeSignedIn()

    act(() => session.start(fakeToken('1', 'renewed')))

    expect(screen.getByRole('link', { name: /번개FC/ })).toBeInTheDocument()
    expect(counter.posts).toBe(1)
  })
})
