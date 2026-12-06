import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { session } from '../api/session'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { fakeToken } from '../test/token'

const REISSUE = '*/api/v1/auth/reissue'
const TEAM = '*/api/v1/teams/:teamId'
const MEMBERS = '*/api/v1/teams/:teamId/members'
const INVITE_CODE = '*/api/v1/teams/:teamId/invite-code'
const MY_TEAMS = '*/api/v1/members/me/teams'
const REPUTATION = '*/api/v1/teams/:teamId/reputation'

const NO_REPUTATION = {
  mannerScore: null,
  reviewCount: 0,
  noShowCount: 0,
  lateCancelCount: 0,
  wins: 0,
  draws: 0,
  losses: 0,
}

const LIGHTNING = { id: 7, name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE' }

const heading = (name: string) => screen.findByRole('heading', { level: 1, name })

function loggedIn() {
  server.use(
    http.post(REISSUE, () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })),
  )
}

/** 팀원에게만 보이는 요청의 횟수를 센다. */
function memberOnlyApi() {
  const calls = { members: 0, inviteCode: 0 }
  server.use(
    http.get(MEMBERS, () => {
      calls.members += 1
      return HttpResponse.json([
        { memberId: 1, nickname: '골키퍼', role: 'LEADER' },
        { memberId: 2, nickname: '수비수', role: 'MEMBER' },
      ])
    }),
    http.get(INVITE_CODE, () => {
      calls.inviteCode += 1
      return HttpResponse.json({ inviteCode: 'ABCD2345' })
    }),
  )
  return calls
}

function myTeams(teams: object[]) {
  server.use(http.get(MY_TEAMS, () => HttpResponse.json(teams)))
}

describe('팀 상세 화면', () => {
  beforeEach(() => {
    server.use(
      http.post(REISSUE, () => new HttpResponse(null, { status: 401 })),
      http.get(TEAM, () => HttpResponse.json(LIGHTNING)),
      http.get(REPUTATION, () => HttpResponse.json(NO_REPUTATION)),
    )
  })

  it('비로그인은_공개_정보만_보고_명단을_요청하지_않는다', async () => {
    const calls = memberOnlyApi()
    renderRoute('/teams/7')

    expect(await heading('FC 번개')).toBeInTheDocument()
    expect(screen.getByText('서울 마포구 · 중급')).toBeInTheDocument()
    await waitFor(() => expect(session.getStatus()).toBe('anonymous'))
    expect(calls).toEqual({ members: 0, inviteCode: 0 })
  })

  it('팀원이_아니면_명단을_요청하지_않는다', async () => {
    loggedIn()
    let myTeamsCalls = 0
    server.use(
      http.get(MY_TEAMS, () => {
        myTeamsCalls += 1
        return HttpResponse.json([])
      }),
    )
    const calls = memberOnlyApi()
    renderRoute('/teams/7')

    await heading('FC 번개')
    await waitFor(() => expect(myTeamsCalls).toBe(1))
    expect(calls).toEqual({ members: 0, inviteCode: 0 })
  })

  it('팀원은_초대_코드와_명단을_본다', async () => {
    loggedIn()
    myTeams([{ ...LIGHTNING, role: 'LEADER' }])
    memberOnlyApi()
    renderRoute('/teams/7')

    expect(await screen.findByText('ABCD2345')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: '팀원 2명' })).toBeInTheDocument()
    expect(screen.getByText('골키퍼').closest('li')).toHaveTextContent('골키퍼팀장')
    expect(screen.getByText('수비수').closest('li')).toHaveTextContent('수비수멤버')
  })

  it('초대_코드를_복사한다', async () => {
    const user = userEvent.setup()
    loggedIn()
    myTeams([{ ...LIGHTNING, role: 'MEMBER' }])
    memberOnlyApi()
    renderRoute('/teams/7')
    await screen.findByText('ABCD2345')

    await user.click(screen.getByRole('button', { name: '복사' }))

    expect(await screen.findByRole('status')).toHaveTextContent('복사했어요.')
    expect(await navigator.clipboard.readText()).toBe('ABCD2345')
  })

  it('복사에_실패하면_알린다', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    loggedIn()
    myTeams([{ ...LIGHTNING, role: 'MEMBER' }])
    memberOnlyApi()
    renderRoute('/teams/7')
    await screen.findByText('ABCD2345')

    await user.click(screen.getByRole('button', { name: '복사' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '복사하지 못했어요. 코드를 직접 입력해 주세요.',
    )
  })

  it('없는_팀', async () => {
    server.use(
      http.get(TEAM, () =>
        HttpResponse.json({ code: 'NOT_FOUND', message: '대상을 찾을 수 없습니다.' }, { status: 404 }),
      ),
    )
    renderRoute('/teams/99')

    expect(await heading('팀을 찾을 수 없어요')).toBeInTheDocument()
  })

  it('숫자가_아닌_주소는_요청하지_않는다', async () => {
    let calls = 0
    server.use(
      http.get(TEAM, () => {
        calls += 1
        return HttpResponse.json(LIGHTNING)
      }),
    )
    renderRoute('/teams/abc')

    expect(await heading('팀을 찾을 수 없어요')).toBeInTheDocument()
    expect(calls).toBe(0)
  })

  it('조회_실패는_다시_시도', async () => {
    server.use(http.get(TEAM, () => new HttpResponse(null, { status: 500 }), { once: true }))
    renderRoute('/teams/7')
    expect(await screen.findByRole('alert')).toHaveTextContent('서버 응답을 처리할 수 없습니다.')

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await heading('FC 번개')).toBeInTheDocument()
  })

  it('초대_코드_조회_실패는_다시_시도', async () => {
    loggedIn()
    myTeams([{ ...LIGHTNING, role: 'MEMBER' }])
    memberOnlyApi()
    server.use(http.get(INVITE_CODE, () => new HttpResponse(null, { status: 500 }), { once: true }))
    renderRoute('/teams/7')
    expect(await screen.findByRole('alert')).toHaveTextContent('서버 응답을 처리할 수 없습니다.')

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByText('ABCD2345')).toBeInTheDocument()
  })

  it('명단_조회_실패는_다시_시도', async () => {
    loggedIn()
    myTeams([{ ...LIGHTNING, role: 'MEMBER' }])
    memberOnlyApi()
    server.use(http.get(MEMBERS, () => new HttpResponse(null, { status: 500 }), { once: true }))
    renderRoute('/teams/7')
    expect(await screen.findByRole('alert')).toHaveTextContent('서버 응답을 처리할 수 없습니다.')

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByText('수비수')).toBeInTheDocument()
  })

  it('내_팀_조회_실패는_다시_시도', async () => {
    loggedIn()
    memberOnlyApi()
    server.use(
      http.get(MY_TEAMS, () => new HttpResponse(null, { status: 500 }), { once: true }),
      http.get(MY_TEAMS, () => HttpResponse.json([{ ...LIGHTNING, role: 'MEMBER' }])),
    )
    renderRoute('/teams/7')
    expect(await screen.findByRole('alert')).toHaveTextContent('서버 응답을 처리할 수 없습니다.')

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByText('ABCD2345')).toBeInTheDocument()
  })

  it('로그아웃하면_코드와_명단이_사라진다', async () => {
    loggedIn()
    myTeams([{ ...LIGHTNING, role: 'MEMBER' }])
    memberOnlyApi()
    renderRoute('/teams/7')
    await screen.findByText('ABCD2345')

    act(() => session.end())

    await waitFor(() => expect(screen.queryByText('ABCD2345')).not.toBeInTheDocument())
    expect(screen.queryByText('골키퍼')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'FC 번개' })).toBeInTheDocument()
  })
})

describe('팀 평판과 전적', () => {
  beforeEach(() => {
    server.use(
      http.post(REISSUE, () => new HttpResponse(null, { status: 401 })),
      http.get(TEAM, () => HttpResponse.json(LIGHTNING)),
    )
  })

  it('로그인하지 않아도 매너 평균과 횟수와 전적을 본다', async () => {
    server.use(
      http.get(REPUTATION, () =>
        HttpResponse.json({
          mannerScore: 4.5,
          reviewCount: 2,
          noShowCount: 3,
          lateCancelCount: 1,
          wins: 1,
          draws: 2,
          losses: 3,
        }),
      ),
    )
    renderRoute('/teams/7')

    const reputation = await screen.findByRole('region', { name: '평판' })
    expect(within(reputation).getByText('4.5')).toBeInTheDocument()
    expect(within(reputation).getByText('평가 2건')).toBeInTheDocument()
    expect(within(reputation).getByText('노쇼 3')).toBeInTheDocument()
    expect(within(reputation).getByText('당일 취소 1')).toBeInTheDocument()
    const record = screen.getByRole('region', { name: '전적' })
    expect(record).toHaveTextContent('1승 2무 3패')
  })

  it('평가가 없으면 평가 없음, 경기가 없으면 아직 경기가 없어요를 보인다', async () => {
    server.use(http.get(REPUTATION, () => HttpResponse.json(NO_REPUTATION)))
    renderRoute('/teams/7')

    const reputation = await screen.findByRole('region', { name: '평판' })
    expect(within(reputation).getByText('평가 없음')).toBeInTheDocument()
    expect(within(reputation).queryByText(/평가 \d+건/)).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: '전적' })).toHaveTextContent('아직 경기가 없어요.')
  })

  it('평판 요청이 실패하면 그 부분만 다시 시도를 보이고 팀 정보는 그대로다', async () => {
    let calls = 0
    server.use(
      http.get(REPUTATION, () => {
        calls += 1
        return calls === 1
          ? HttpResponse.json({ code: 'INTERNAL_ERROR', message: '서버에서 오류가 발생했습니다.' }, { status: 500 })
          : HttpResponse.json(NO_REPUTATION)
      }),
    )
    renderRoute('/teams/7')

    expect(await heading('FC 번개')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('서버에서 오류가 발생했습니다.')
    expect(screen.getByText('서울 마포구 · 중급')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByRole('region', { name: '평판' })).toBeInTheDocument()
  })
})
