import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { gate } from '../test/gate'
import { SIGNUP_HEADING } from '../test/headings'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { fakeToken } from '../test/token'

const SIGNUP = '*/api/v1/auth/signup'
const LOGIN = '*/api/v1/auth/login'

const VALID = {
  이메일: 'kim@example.com',
  비밀번호: 'test-password',
  닉네임: '골키퍼',
  '전화번호 (선택)': '010-1234-5678',
}

const issued = () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })
const created = () =>
  HttpResponse.json(
    { id: 1, email: 'kim@example.com', nickname: '골키퍼', phone: '01012345678' },
    { status: 201 },
  )

const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })
const button = () => screen.getByRole('button', { name: '가입하기' })

async function fill(values: Record<string, string>) {
  await heading(SIGNUP_HEADING)
  for (const [label, value] of Object.entries(values)) {
    await userEvent.type(screen.getByLabelText(label), value)
  }
}

/** 요청 본문을 모은다. */
function api(url: string, respond: () => Response | Promise<Response>) {
  const bodies: unknown[] = []
  server.use(
    http.post(url, async ({ request }) => {
      bodies.push(await request.json())
      return respond()
    }),
  )
  return bodies
}

describe('가입 화면', () => {
  beforeEach(() => {
    server.use(
      http.post('*/api/v1/auth/reissue', () => new HttpResponse(null, { status: 401 })),
      http.get('*/api/v1/posts', () => HttpResponse.json({ items: [], page: 0, size: 20, totalElements: 0 })),
    )
  })

  it('로그인_화면에서_회원가입으로_간다', async () => {
    renderRoute('/login')

    await userEvent.click(await screen.findByRole('link', { name: '회원가입' }))

    expect(await heading(SIGNUP_HEADING)).toBeInTheDocument()
  })

  it('가입하면_로그인되어_홈으로', async () => {
    const signups = api(SIGNUP, created)
    const logins = api(LOGIN, issued)
    const { router } = renderRoute('/signup')

    await fill(VALID)
    await userEvent.click(button())

    expect(await heading('모집글')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(signups).toEqual([
      {
        email: 'kim@example.com',
        password: 'test-password',
        nickname: '골키퍼',
        phone: '010-1234-5678',
      },
    ])
    expect(logins).toEqual([{ email: 'kim@example.com', password: 'test-password' }])
  })

  it('제출_중에는_다시_보낼_수_없다', async () => {
    const reply = gate()
    const signups = api(SIGNUP, async () => {
      await reply.opened
      return created()
    })
    api(LOGIN, issued)
    renderRoute('/signup')

    await fill(VALID)
    await userEvent.click(button())
    await waitFor(() => expect(button()).toBeDisabled())
    await userEvent.click(button())
    reply.open()

    expect(await heading('모집글')).toBeInTheDocument()
    expect(signups).toHaveLength(1)
  })

  it('이미_가입된_이메일', async () => {
    api(SIGNUP, () =>
      HttpResponse.json(
        { code: 'EMAIL_ALREADY_USED', message: '이미 가입된 이메일입니다.' },
        { status: 409 },
      ),
    )
    const logins = api(LOGIN, issued)
    renderRoute('/signup')

    await fill(VALID)
    await userEvent.click(button())

    expect(await screen.findByRole('alert')).toHaveTextContent('이미 가입된 이메일입니다.')
    for (const [label, value] of Object.entries(VALID)) {
      expect(screen.getByLabelText(label)).toHaveValue(value)
    }
    expect(logins).toHaveLength(0)
  })

  it.each([
    ['비밀번호', '1234567', '비밀번호는 8자 이상이어야 합니다.'],
    ['비밀번호', '가'.repeat(25), '비밀번호가 너무 깁니다.'],
    ['닉네임', '김', '닉네임은 2~20자로 입력해 주세요.'],
    ['전화번호 (선택)', '02-123-4567', '휴대전화 번호를 확인해 주세요.'],
    ['전화번호 (선택)', '-', '휴대전화 번호를 확인해 주세요.'],
  ])('규칙에_맞지_않으면_보내지_않는다: %s %s', async (label, value, message) => {
    const signups = api(SIGNUP, created)
    renderRoute('/signup')

    await fill({ ...VALID, [label]: value })
    await userEvent.click(button())

    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message)
    expect(signups).toHaveLength(0)
  })

  it('가입_후_로그인_실패는_로그인_화면에서_안내', async () => {
    api(SIGNUP, created)
    api(LOGIN, () => HttpResponse.error())
    const { router } = renderRoute('/signup')

    await fill(VALID)
    await userEvent.click(button())

    expect(await screen.findByText('가입했습니다. 로그인해 주세요.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })
})
