import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { routes } from './router'
import { LOGIN_HEADING, SIGNUP_HEADING } from './test/headings'
import { renderRoute } from './test/renderRoute'
import { server } from './test/server'
import { teamProfile } from './test/teamFixtures'
import { fakeToken } from './test/token'

describe('라우팅', () => {
  // 홈 화면은 모집글을, 모든 화면은 로그인 상태를 확인하므로 응답을 준비한다. 기본은 비로그인이다.
  beforeEach(() => {
    server.use(
      http.get('*/api/v1/posts', () => HttpResponse.json({ items: [], page: 0, size: 20, totalElements: 0 })),
      http.post('*/api/v1/auth/reissue', () => new HttpResponse(null, { status: 401 })),
      http.get('*/api/v1/members/me', () =>
        HttpResponse.json({ id: 1, email: 'kim@example.com', nickname: '골키퍼', phone: null }),
      ),
      http.get('*/api/v1/members/me/teams', () => HttpResponse.json([])),
    )
  })

  function logIn() {
    server.use(
      http.post('*/api/v1/auth/reissue', () =>
        HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 }),
      ),
    )
  }

  it.each([
    ['/', '모집글'],
    ['/login', LOGIN_HEADING],
    ['/signup', SIGNUP_HEADING],
  ])('%s 화면을 보여준다', async (path, title) => {
    renderRoute(path)

    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
  })

  it('로그인하지 않고 /requests로 가면 로그인 화면으로 보낸다', async () => {
    renderRoute('/requests')

    expect(await screen.findByRole('heading', { level: 1, name: LOGIN_HEADING })).toBeInTheDocument()
  })

  it('로그인하면 /requests 화면을 보여준다', async () => {
    server.use(
      http.post('*/api/v1/auth/reissue', () =>
        HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 }),
      ),
    )

    renderRoute('/requests')

    expect(await screen.findByRole('heading', { level: 1, name: '신청' })).toBeInTheDocument()
  })

  it('로그인하지 않고 /games로 가면 로그인 화면으로 보낸다', async () => {
    renderRoute('/games')

    expect(await screen.findByRole('heading', { level: 1, name: LOGIN_HEADING })).toBeInTheDocument()
  })

  it('로그인하면 /games 화면을 보여준다', async () => {
    logIn()

    renderRoute('/games')

    expect(await screen.findByRole('heading', { level: 1, name: '경기' })).toBeInTheDocument()
  })

  it('로그인하면 /me 화면을 보여준다', async () => {
    server.use(
      http.post('*/api/v1/auth/reissue', () =>
        HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 }),
      ),
    )

    renderRoute('/me')

    expect(await screen.findByRole('heading', { level: 1, name: '내 정보' })).toBeInTheDocument()
  })

  it('하단 메뉴로 화면을 이동한다', async () => {
    logIn()
    renderRoute('/')

    await userEvent.click(screen.getByRole('link', { name: '경기' }))

    expect(await screen.findByRole('heading', { level: 1, name: '경기' })).toBeInTheDocument()
  })

  it('하단 메뉴는 장식 아이콘과 글자로 보이고, 지금 화면을 표시한다', async () => {
    logIn()
    renderRoute('/games')
    const menu = await screen.findByRole('navigation', { name: '주 메뉴' })

    for (const name of ['모집', '신청', '경기', '팀', '내 정보']) {
      const link = within(menu).getByRole('link', { name })
      expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    }
    expect(within(menu).getByRole('link', { name: '경기' })).toHaveAttribute('aria-current', 'page')
    expect(within(menu).getByRole('link', { name: '모집' })).not.toHaveAttribute('aria-current')
  })

  it.each([
    ['/login', LOGIN_HEADING],
    ['/signup', SIGNUP_HEADING],
  ])('%s에는 하단 메뉴가 없고, 닫으면 홈으로 간다', async (path, title) => {
    renderRoute(path)
    await screen.findByRole('heading', { level: 1, name: title })
    expect(screen.queryByRole('navigation', { name: '주 메뉴' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('link', { name: '닫기' }))

    expect(await screen.findByRole('heading', { level: 1, name: '모집글' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: '주 메뉴' })).toBeInTheDocument()
  })

  it('로그인 상태를 확인하지 못해도 로그인 화면을 닫을 수 있다', async () => {
    server.use(http.post('*/api/v1/auth/reissue', () => HttpResponse.error()))

    renderRoute('/login')

    expect(await screen.findByRole('link', { name: '닫기' })).toHaveAttribute('href', '/')
  })

  it('없는 주소는 안내와 홈 링크를 보여준다', async () => {
    renderRoute('/nope')

    expect(
      await screen.findByRole('heading', { name: '페이지를 찾을 수 없습니다' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '홈으로' })).toHaveAttribute('href', '/')
  })

  it('화면 오류가 나면 내부 메시지 대신 안내를 보여준다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = () => {
      throw new Error('secret detail')
    }

    // 최상위 설정은 router.tsx의 것을 쓰고, 하위 화면만 오류를 내는 것으로 바꾼다.
    const [root] = routes
    renderRoute('/', [
      {
        path: root.path,
        element: root.element,
        errorElement: root.errorElement,
        children: [{ index: true, element: <Broken /> }],
      },
    ])

    expect(
      await screen.findByRole('heading', { name: '화면을 표시할 수 없습니다' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/secret detail/)).not.toBeInTheDocument()
  })
  it('팀 정보 수정 화면은 하단 메뉴 없이 열린다', async () => {
    const team = { id: 7, name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE' }
    server.use(
      http.post('*/api/v1/auth/reissue', () =>
        HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 }),
      ),
      http.get('*/api/v1/teams/7/profile', () => HttpResponse.json(teamProfile())),
      http.get('*/api/v1/members/me/teams', () => HttpResponse.json([{ ...team, role: 'LEADER' }])),
    )

    renderRoute('/teams/7/edit')

    expect(await screen.findByLabelText('팀 이름')).toHaveValue('FC 번개')
    expect(screen.queryByRole('navigation', { name: '주 메뉴' })).not.toBeInTheDocument()
  })
})
