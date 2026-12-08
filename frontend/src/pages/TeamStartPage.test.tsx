import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { gate } from '../test/gate'
import { LOGIN_HEADING, TEAM_START_HEADING } from '../test/headings'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { NO_REPUTATION, teamProfile } from '../test/teamFixtures'
import { fakeToken } from '../test/token'

const REISSUE = '*/api/v1/auth/reissue'
const JOIN = '*/api/v1/teams/join'
const MY_TEAMS = '*/api/v1/members/me/teams'

const LIGHTNING = { id: 7, name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE' }

const codeField = () => screen.getByLabelText('초대 코드')
const joinButton = () => screen.getByRole('button', { name: '팀 참여하기' })

/** 가입 요청 본문을 모은다. */
function joinApi(respond: () => Response | Promise<Response>) {
  const bodies: unknown[] = []
  server.use(
    http.post(JOIN, async ({ request }) => {
      bodies.push(await request.json())
      return respond()
    }),
  )
  return bodies
}

async function openStart() {
  const view = renderRoute('/teams/join')
  await screen.findByRole('heading', { level: 1, name: TEAM_START_HEADING })
  return view
}

describe('팀 시작 화면', () => {
  beforeEach(() => {
    server.use(
      http.post(REISSUE, () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })),
      http.get('*/api/v1/teams/7/profile', () => HttpResponse.json(teamProfile())),
      http.get('*/api/v1/teams/7/reputation', () => HttpResponse.json(NO_REPUTATION)),
      http.get('*/api/v1/teams/7/members', () =>
        HttpResponse.json([{ memberId: 1, nickname: '골키퍼', role: 'MEMBER' }]),
      ),
      http.get('*/api/v1/teams/7/invite-code', () => HttpResponse.json({ inviteCode: 'ABCD2345' })),
      http.get(MY_TEAMS, () => HttpResponse.json([])),
    )
  })

  it('비로그인이면_로그인_화면으로', async () => {
    server.use(http.post(REISSUE, () => new HttpResponse(null, { status: 401 })))
    renderRoute('/teams/join')

    expect(
      await screen.findByRole('heading', { level: 1, name: LOGIN_HEADING }),
    ).toBeInTheDocument()
  })

  it('팀_시작_화면을_보여준다', async () => {
    await openStart()

    expect(screen.getByRole('link', { name: '팀 만들기' })).toHaveAttribute('href', '/teams/new')
    expect(screen.getByRole('link', { name: '나중에 하고 경기 둘러보기' })).toHaveAttribute(
      'href',
      '/',
    )
    expect(screen.getByRole('link', { name: '뒤로' })).toHaveAttribute('href', '/me')
    expect(screen.queryByRole('navigation', { name: '주 메뉴' })).not.toBeInTheDocument()
  })

  it('코드로_가입하면_팀_상세로', async () => {
    let joined = false
    server.use(
      http.get(MY_TEAMS, () => HttpResponse.json(joined ? [{ ...LIGHTNING, role: 'MEMBER' }] : [])),
    )
    const bodies = joinApi(() => {
      joined = true
      return HttpResponse.json(LIGHTNING)
    })
    const { router } = await openStart()

    await userEvent.type(codeField(), ' abcd 2345 ')
    await userEvent.click(joinButton())

    expect(
      await screen.findByRole('heading', { level: 1, name: 'FC 번개' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/me/teams/7')
    expect(bodies).toEqual([{ inviteCode: 'ABCD2345' }])
  })

  it('가입하면_내_팀을_다시_불러온다', async () => {
    let joined = false
    let myTeamsCalls = 0
    server.use(
      http.get(MY_TEAMS, async () => {
        myTeamsCalls += 1
        // 가입 뒤 목록을 새로 받는 동안 낡은 캐시로 화면을 정하지 않는지 본다. 느린 서버를 흉내 낸다.
        if (joined) await delay(150)
        return HttpResponse.json(joined ? [{ ...LIGHTNING, role: 'MEMBER' }] : [])
      }),
    )
    joinApi(() => {
      joined = true
      return HttpResponse.json(LIGHTNING)
    })
    // 가입 전에 내 팀 화면을 열어 보아, 내 팀(팀원 아님)이 캐시에 남은 상태를 만든다. 팀원이 아니라서 팀 탭의 팀 상세로 간다.
    const { router } = renderRoute('/me/teams/7')
    await screen.findByRole('heading', { level: 1, name: 'FC 번개' })
    await waitFor(() => expect(myTeamsCalls).toBe(1))
    await router.navigate('/teams/join')
    await screen.findByRole('heading', { level: 1, name: TEAM_START_HEADING })

    await userEvent.type(codeField(), 'ABCD2345')
    await userEvent.click(joinButton())

    expect(await screen.findByText('ABCD2345')).toBeInTheDocument()
    expect(myTeamsCalls).toBeGreaterThanOrEqual(2)
  })

  it('틀린_코드는_서버_문구', async () => {
    joinApi(() =>
      HttpResponse.json(
        { code: 'INVITE_CODE_NOT_FOUND', message: '초대 코드를 확인해 주세요.' },
        { status: 404 },
      ),
    )
    const { router } = await openStart()

    await userEvent.type(codeField(), 'WRONG123')
    await userEvent.click(joinButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('초대 코드를 확인해 주세요.')
    expect(router.state.location.pathname).toBe('/teams/join')
    expect(codeField()).toHaveValue('WRONG123')
  })

  it('이미_가입한_팀은_서버_문구', async () => {
    joinApi(() =>
      HttpResponse.json(
        { code: 'ALREADY_TEAM_MEMBER', message: '이미 가입한 팀입니다.' },
        { status: 409 },
      ),
    )
    await openStart()

    await userEvent.type(codeField(), 'ABCD2345')
    await userEvent.click(joinButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('이미 가입한 팀입니다.')
  })

  it('빈_코드는_보내지_않는다', async () => {
    const bodies = joinApi(() => HttpResponse.json(LIGHTNING))
    await openStart()

    await userEvent.type(codeField(), '   ')
    await userEvent.click(joinButton())

    expect(codeField()).toHaveAccessibleDescription('초대 코드를 입력해 주세요.')
    expect(bodies).toHaveLength(0)
  })

  it('제출_중에는_다시_보낼_수_없다', async () => {
    const reply = gate()
    const bodies = joinApi(async () => {
      await reply.opened
      return HttpResponse.json(LIGHTNING)
    })
    await openStart()

    await userEvent.type(codeField(), 'ABCD2345')
    await userEvent.click(joinButton())
    await waitFor(() => expect(joinButton()).toBeDisabled())
    await userEvent.click(joinButton())
    reply.open()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'FC 번개' }),
    ).toBeInTheDocument()
    expect(bodies).toHaveLength(1)
  })
})
