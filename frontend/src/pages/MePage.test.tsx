import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { session } from '../api/session'
import { gate } from '../test/gate'
import { LOGIN_HEADING } from '../test/headings'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { fakeToken } from '../test/token'

const REISSUE = '*/api/v1/auth/reissue'
const LOGIN = '*/api/v1/auth/login'
const LOGOUT = '*/api/v1/auth/logout'
const ME = '*/api/v1/members/me'
const MY_TEAMS = '*/api/v1/members/me/teams'

const LIGHTNING = {
  id: 7,
  name: 'FC 번개',
  region: '서울 마포구',
  skillLevel: 'INTERMEDIATE',
  role: 'LEADER',
}

const A = { id: 1, email: 'a@example.com', nickname: '에이', phone: '01011112222' }
const B = { id: 2, email: 'b@example.com', nickname: '비이', phone: null }

const issuedFor = (member: { id: number }) =>
  HttpResponse.json({ accessToken: fakeToken(String(member.id)), expiresIn: 1800 })

const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })
const field = (label: string) => screen.getByLabelText(label)
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }))

/** 토큰의 회원 정보를 돌려준다. B의 응답은 waitForB가 끝난 뒤에 보낸다. */
function meApi(waitForB: Promise<void> = Promise.resolve()) {
  server.use(
    http.get(ME, async ({ request }) => {
      if (request.headers.get('Authorization') === `Bearer ${fakeToken('2')}`) {
        await waitForB
        return HttpResponse.json(B)
      }
      return HttpResponse.json(A)
    }),
  )
}

/** 저장 요청 본문을 모은다. */
function updateApi(respond: () => Response | Promise<Response>) {
  const bodies: unknown[] = []
  server.use(
    http.patch(ME, async ({ request }) => {
      bodies.push(await request.json())
      return respond()
    }),
  )
  return bodies
}

/** A로 로그인한 상태에서 내 정보를 연다. */
async function openMyPage() {
  const view = renderRoute('/me')
  await screen.findByText('a@example.com')
  return view
}

/** 내 정보를 열고 수정을 눌러 입력 칸을 연다. */
async function openEdit() {
  const view = await openMyPage()
  await click('수정')
  return view
}

async function replace(label: string, value: string) {
  await userEvent.clear(field(label))
  if (value) {
    await userEvent.type(field(label), value)
  }
}

describe('내 정보 화면', () => {
  beforeEach(() => {
    server.use(
      http.post(REISSUE, () => issuedFor(A)),
      http.get('*/api/v1/posts', () => HttpResponse.json({ items: [], page: 0, size: 20, totalElements: 0 })),
      http.get(MY_TEAMS, () => HttpResponse.json([])),
    )
    meApi()
  })

  describe('내 팀', () => {
    it('내_팀을_보여준다', async () => {
      server.use(http.get(MY_TEAMS, () => HttpResponse.json([LIGHTNING])))
      await openMyPage()

      const team = await screen.findByRole('link', { name: /FC 번개/ })
      expect(team).toHaveAttribute('href', '/me/teams/7')
      expect(team).toHaveTextContent('팀장 · 서울 마포구')
      expect(screen.getByRole('link', { name: '팀 추가' })).toHaveAttribute('href', '/teams/join')
    })

    it('팀이_없으면_팀_시작하기', async () => {
      await openMyPage()

      expect(await screen.findByText('아직 팀이 없어요.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: '팀 시작하기' })).toHaveAttribute(
        'href',
        '/teams/join',
      )
    })

    it('팀장이면_전화번호_안내', async () => {
      server.use(http.get(MY_TEAMS, () => HttpResponse.json([LIGHTNING])))
      await openEdit()

      expect(await screen.findByText('팀장인 동안에는 지울 수 없어요')).toBeInTheDocument()
    })

    it('팀장이_아니면_전화번호_안내가_없다', async () => {
      server.use(http.get(MY_TEAMS, () => HttpResponse.json([{ ...LIGHTNING, role: 'MEMBER' }])))
      await openEdit()
      await screen.findByRole('link', { name: /FC 번개/ })

      expect(screen.queryByText('팀장인 동안에는 지울 수 없어요')).not.toBeInTheDocument()
    })

    it('내_팀_조회_실패는_다시_시도', async () => {
      server.use(http.get(MY_TEAMS, () => new HttpResponse(null, { status: 500 }), { once: true }))
      await openMyPage()
      expect(await screen.findByRole('alert')).toHaveTextContent('서버 응답을 처리할 수 없습니다.')

      await click('다시 시도')

      expect(await screen.findByText('아직 팀이 없어요.')).toBeInTheDocument()
    })

    it('다른_계정의_토큰으로_바뀌면_이전_팀이_없다', async () => {
      const replyForB = gate()
      server.use(
        http.get(MY_TEAMS, async ({ request }) => {
          if (request.headers.get('Authorization') === `Bearer ${fakeToken('2')}`) {
            await replyForB.opened
            return HttpResponse.json([{ ...LIGHTNING, id: 8, name: '비이 FC', role: 'MEMBER' }])
          }
          return HttpResponse.json([LIGHTNING])
        }),
      )
      await openMyPage()
      await screen.findByRole('link', { name: /FC 번개/ })

      act(() => session.start(fakeToken('2')))

      await waitFor(() => expect(screen.queryByText('FC 번개')).not.toBeInTheDocument())
      replyForB.open()
      expect(await screen.findByRole('link', { name: /비이 FC/ })).toBeInTheDocument()
    })
  })

  it('내_정보를_보여준다', async () => {
    await openMyPage()

    // 처음에는 글자만 보이고, 수정을 눌러야 입력 칸이 열린다.
    expect(screen.getByText('에이')).toBeInTheDocument()
    expect(screen.getByText('010-1111-2222')).toBeInTheDocument()
    expect(screen.queryByLabelText('닉네임')).not.toBeInTheDocument()
    await click('수정')

    expect(field('이메일')).toHaveValue('a@example.com')
    expect(field('이메일')).toHaveAttribute('readonly')
    expect(field('닉네임')).toHaveValue('에이')
    expect(field('전화번호 (선택)')).toHaveValue('01011112222')
  })

  it('취소하면_저장하지_않고_닫힌다', async () => {
    const bodies = updateApi(() => HttpResponse.json(A))
    await openEdit()
    await replace('닉네임', '바꾸다맘')

    await click('취소')

    expect(screen.getByText('에이')).toBeInTheDocument()
    expect(screen.queryByLabelText('닉네임')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '수정' })).toHaveFocus()
    expect(bodies).toHaveLength(0)
  })

  it('수정하면_저장하고_알려준다', async () => {
    const bodies = updateApi(() => HttpResponse.json({ ...A, nickname: '새이름', phone: null }))
    await openEdit()

    await replace('닉네임', '새이름')
    await replace('전화번호 (선택)', '')
    await click('저장')

    expect(await screen.findByText('저장했습니다.')).toBeInTheDocument()
    expect(screen.getByText('새이름')).toBeInTheDocument()
    expect(screen.queryByLabelText('닉네임')).not.toBeInTheDocument()
    expect(bodies).toEqual([{ nickname: '새이름', phone: '' }])
  })

  it('저장한_값은_다시_열어도_바로_보인다', async () => {
    updateApi(() => HttpResponse.json({ ...A, nickname: '새이름' }))
    const { router } = await openEdit()
    await replace('닉네임', '새이름')
    await click('저장')
    await screen.findByText('저장했습니다.')

    // 다시 조회한 응답은 오지 않게 해서, 화면의 값이 저장 결과에서 온 것을 확인한다.
    server.use(
      http.get(ME, async () => {
        await delay('infinite')
        return HttpResponse.json(A)
      }),
    )
    await act(() => router.navigate('/'))
    await act(() => router.navigate('/me'))

    expect(await screen.findByText('새이름')).toBeInTheDocument()
  })

  it('저장_중에는_다시_보낼_수_없다', async () => {
    const reply = gate()
    const bodies = updateApi(async () => {
      await reply.opened
      return HttpResponse.json(A)
    })
    await openEdit()

    await click('저장')
    await waitFor(() => expect(screen.getByRole('button', { name: '저장' })).toBeDisabled())
    await click('저장')
    reply.open()

    expect(await screen.findByText('저장했습니다.')).toBeInTheDocument()
    expect(bodies).toHaveLength(1)
  })

  it('저장_실패는_서버_메시지를_보여준다', async () => {
    updateApi(() =>
      HttpResponse.json(
        { code: 'INVALID_INPUT', message: '요청 값이 올바르지 않습니다.' },
        { status: 400 },
      ),
    )
    await openEdit()

    await click('저장')

    expect(await screen.findByRole('alert')).toHaveTextContent('요청 값이 올바르지 않습니다.')
    expect(screen.queryByText('저장했습니다.')).not.toBeInTheDocument()
  })

  it('규칙에_맞지_않으면_저장하지_않는다', async () => {
    const bodies = updateApi(() => HttpResponse.json(A))
    await openEdit()

    await replace('닉네임', '김')
    await replace('전화번호 (선택)', '-')
    await click('저장')

    expect(field('닉네임')).toHaveAccessibleDescription('닉네임은 2~20자로 입력해 주세요.')
    expect(field('전화번호 (선택)')).toHaveAccessibleDescription('휴대전화 번호를 확인해 주세요.')
    expect(bodies).toHaveLength(0)
  })

  it('조회_실패는_다시_시도', async () => {
    server.use(http.get(ME, () => new HttpResponse(null, { status: 500 }), { once: true }))
    renderRoute('/me')
    expect(await screen.findByRole('alert')).toHaveTextContent('서버 응답을 처리할 수 없습니다.')

    await click('다시 시도')

    expect(await screen.findByText('a@example.com')).toBeInTheDocument()
  })

  it('로그아웃하면_로그인_화면', async () => {
    let calls = 0
    server.use(
      http.post(LOGOUT, () => {
        calls += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    await openMyPage()

    await click('로그아웃')

    expect(await heading(LOGIN_HEADING)).toBeInTheDocument()
    expect(session.getStatus()).toBe('anonymous')
    expect(calls).toBe(1)
  })

  it('로그아웃하면_이_기기의_푸시_구독을_지운다', async () => {
    const endpoint = 'https://web.push.apple.com/abc'
    const unsubscribe = vi.fn().mockResolvedValue(true)
    const registration = { pushManager: { getSubscription: async () => ({ endpoint, unsubscribe }) } }
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { ready: Promise.resolve(registration), getRegistration: async () => registration },
    })
    let body: unknown
    server.use(
      http.post(LOGOUT, async ({ request }) => {
        body = await request.json()
        return new HttpResponse(null, { status: 204 })
      }),
    )
    try {
      await openMyPage()
      await click('로그아웃')

      expect(await heading(LOGIN_HEADING)).toBeInTheDocument()
      expect(body).toEqual({ pushEndpoint: endpoint })
      await waitFor(() => expect(unsubscribe).toHaveBeenCalled())
    } finally {
      Reflect.deleteProperty(navigator, 'serviceWorker')
    }
  })

  it('로그아웃_실패는_로그인_상태를_유지', async () => {
    server.use(http.post(LOGOUT, () => HttpResponse.error()))
    await openMyPage()

    await click('로그아웃')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '로그아웃하지 못했습니다. 다시 시도해 주세요.',
    )
    expect(session.getStatus()).toBe('authenticated')
    expect(screen.getByText('a@example.com')).toBeInTheDocument()
  })

  it('다른_계정으로_로그인하면_이전_정보가_없다', async () => {
    const replyForB = gate()
    meApi(replyForB.opened)
    server.use(
      http.post(LOGOUT, () => new HttpResponse(null, { status: 204 })),
      http.post(LOGIN, () => issuedFor(B)),
    )
    await openMyPage()
    await click('로그아웃')
    await heading(LOGIN_HEADING)

    await userEvent.type(field('이메일'), 'b@example.com')
    await userEvent.type(field('비밀번호'), 'test-password')
    await click('로그인')

    expect(await screen.findByText('불러오는 중…')).toBeInTheDocument()
    expect(screen.queryByText('a@example.com')).not.toBeInTheDocument()
    replyForB.open()
    expect(await screen.findByText('b@example.com')).toBeInTheDocument()
  })

  it('다른_계정의_토큰으로_바뀌면_이전_정보가_없다', async () => {
    const replyForB = gate()
    meApi(replyForB.opened)
    await openEdit()
    await replace('닉네임', '입력중')

    act(() => session.start(fakeToken('2')))

    expect(await screen.findByText('불러오는 중…')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('a@example.com')).not.toBeInTheDocument()
    expect(screen.queryByDisplayValue('입력중')).not.toBeInTheDocument()
    replyForB.open()
    // 새 회원의 화면은 입력 칸이 닫힌 처음 모습이다.
    expect(await screen.findByText('b@example.com')).toBeInTheDocument()
    expect(screen.getByText('비이')).toBeInTheDocument()
  })

  it('늦은_저장_응답은_다른_회원의_화면에_남지_않는다', async () => {
    const reply = gate()
    let answered = false
    updateApi(async () => {
      await reply.opened
      answered = true
      return HttpResponse.json(A)
    })
    await openEdit()
    await click('저장')

    act(() => session.start(fakeToken('2')))
    await screen.findByText('b@example.com')
    reply.open()
    await waitFor(() => expect(answered).toBe(true))
    await act(() => delay(50))

    expect(screen.getByText('b@example.com')).toBeInTheDocument()
    expect(screen.queryByText('저장했습니다.')).not.toBeInTheDocument()
  })
})
