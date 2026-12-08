import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { gate } from '../test/gate'
import { LOGIN_HEADING } from '../test/headings'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { NO_REPUTATION, teamProfile } from '../test/teamFixtures'
import { fakeToken } from '../test/token'

const REISSUE = '*/api/v1/auth/reissue'
const ME = '*/api/v1/members/me'
const TEAMS = '*/api/v1/teams'

const A = { id: 1, email: 'a@example.com', nickname: '에이', phone: '01011112222' }
const LIGHTNING = { id: 7, name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE' }

const field = (label: string) => screen.getByLabelText(label)
const submit = () => screen.getByRole('button', { name: '팀 만들기' })

/** 요청이 온 순서를 기록한다. */
function api(options: {
  me?: () => Response
  update?: () => Response
  create?: () => Response | Promise<Response>
}) {
  const log: { method: string; body: unknown }[] = []
  server.use(
    http.get(ME, () => (options.me ?? (() => HttpResponse.json(A)))()),
    http.patch(ME, async ({ request }) => {
      log.push({ method: 'PATCH /members/me', body: await request.json() })
      return (options.update ?? (() => HttpResponse.json({ ...A, phone: '01012345678' })))()
    }),
    http.post(TEAMS, async ({ request }) => {
      log.push({ method: 'POST /teams', body: await request.json() })
      return (options.create ?? (() => HttpResponse.json(LIGHTNING, { status: 201 })))()
    }),
  )
  return log
}

async function openCreate() {
  const view = renderRoute('/teams/new')
  await screen.findByLabelText('팀 이름')
  return view
}

async function fillTeam() {
  await userEvent.type(field('팀 이름'), 'FC 번개')
  await userEvent.selectOptions(field('지역'), '마포구')
  await userEvent.click(screen.getByRole('radio', { name: '중급' }))
}

const created = () => screen.findByRole('heading', { level: 1, name: 'FC 번개' })

describe('팀 만들기 화면', () => {
  beforeEach(() => {
    server.use(
      http.post(REISSUE, () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })),
      http.get('*/api/v1/teams/7/profile', () => HttpResponse.json(teamProfile())),
      http.get('*/api/v1/teams/7/reputation', () => HttpResponse.json(NO_REPUTATION)),
      http.get('*/api/v1/members/me/teams', () =>
        HttpResponse.json([{ ...LIGHTNING, role: 'LEADER' }]),
      ),
      http.get('*/api/v1/teams/7/members', () =>
        HttpResponse.json([{ memberId: 1, nickname: '에이', role: 'LEADER' }]),
      ),
      http.get('*/api/v1/teams/7/invite-code', () => HttpResponse.json({ inviteCode: 'ABCD2345' })),
    )
  })

  it('번호가_있으면_바로_만든다', async () => {
    const log = api({})
    const { router } = await openCreate()
    expect(screen.queryByLabelText('전화번호')).not.toBeInTheDocument()

    await fillTeam()
    await userEvent.click(submit())

    expect(await created()).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/me/teams/7')
    expect(log).toEqual([
      {
        method: 'POST /teams',
        body: { name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE' },
      },
    ])
  })

  it('번호가_없으면_먼저_저장하고_만든다', async () => {
    const log = api({ me: () => HttpResponse.json({ ...A, phone: null }) })
    await openCreate()

    await fillTeam()
    await userEvent.type(field('전화번호'), '010-1234-5678')
    await userEvent.click(submit())

    expect(await created()).toBeInTheDocument()
    expect(log.map((entry) => entry.method)).toEqual(['PATCH /members/me', 'POST /teams'])
    expect(log[0].body).toEqual({ nickname: '에이', phone: '010-1234-5678' })
  })

  it('번호_저장이_실패하면_팀을_만들지_않는다', async () => {
    const log = api({
      me: () => HttpResponse.json({ ...A, phone: null }),
      update: () =>
        HttpResponse.json(
          { code: 'INVALID_INPUT', message: '요청 값이 올바르지 않습니다.' },
          { status: 400 },
        ),
    })
    await openCreate()

    await fillTeam()
    await userEvent.type(field('전화번호'), '010-1234-5678')
    await userEvent.click(submit())

    expect(await screen.findByRole('alert')).toHaveTextContent('요청 값이 올바르지 않습니다.')
    expect(log.map((entry) => entry.method)).toEqual(['PATCH /members/me'])
  })

  it('번호_저장_뒤_만들기가_실패하면_다시_누를_때_팀만_만든다', async () => {
    let creates = 0
    const log = api({
      me: () => HttpResponse.json({ ...A, phone: null }),
      create: () => {
        creates += 1
        return creates === 1
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json(LIGHTNING, { status: 201 })
      },
    })
    await openCreate()
    await fillTeam()
    await userEvent.type(field('전화번호'), '010-1234-5678')
    await userEvent.click(submit())
    expect(await screen.findByRole('alert')).toHaveTextContent('서버 응답을 처리할 수 없습니다.')
    expect(screen.queryByLabelText('전화번호')).not.toBeInTheDocument()

    await userEvent.click(submit())

    expect(await created()).toBeInTheDocument()
    expect(log.map((entry) => entry.method)).toEqual([
      'PATCH /members/me',
      'POST /teams',
      'POST /teams',
    ])
  })

  it('PHONE_REQUIRED면_전화번호_칸을_다시_띄운다', async () => {
    let phone: string | null = A.phone
    api({
      me: () => HttpResponse.json({ ...A, phone }),
      create: () => {
        // 다른 곳에서 번호를 지운 상황.
        phone = null
        return HttpResponse.json(
          { code: 'PHONE_REQUIRED', message: '팀을 만들려면 전화번호를 먼저 등록해 주세요.' },
          { status: 409 },
        )
      },
    })
    await openCreate()

    await fillTeam()
    await userEvent.click(submit())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '팀을 만들려면 전화번호를 먼저 등록해 주세요.',
    )
    expect(await screen.findByLabelText('전화번호')).toBeInTheDocument()
  })

  it('규칙에_맞지_않으면_보내지_않는다', async () => {
    const log = api({ me: () => HttpResponse.json({ ...A, phone: null }) })
    await openCreate()

    await userEvent.type(field('팀 이름'), ' 가 ')
    await userEvent.type(field('전화번호'), '02-123-4567')
    await userEvent.click(submit())

    expect(field('팀 이름')).toHaveAccessibleDescription('팀 이름은 2~20자로 입력해 주세요.')
    expect(field('지역')).toHaveAccessibleDescription('지역을 골라 주세요.')
    expect(screen.getByRole('group', { name: '실력' })).toHaveAccessibleDescription(
      '실력을 골라 주세요.',
    )
    expect(field('전화번호')).toHaveAccessibleDescription(/휴대전화 번호를 확인해 주세요\./)
    expect(log).toHaveLength(0)
  })

  it('번호_칸이_비었으면_보내지_않는다', async () => {
    const log = api({ me: () => HttpResponse.json({ ...A, phone: null }) })
    await openCreate()

    await fillTeam()
    await userEvent.click(submit())

    expect(field('전화번호')).toHaveAccessibleDescription(/전화번호를 입력해 주세요\./)
    expect(log).toHaveLength(0)
  })

  it('제출_중에는_다시_보낼_수_없다', async () => {
    const reply = gate()
    const log = api({
      create: async () => {
        await reply.opened
        return HttpResponse.json(LIGHTNING, { status: 201 })
      },
    })
    await openCreate()

    await fillTeam()
    await userEvent.click(submit())
    await waitFor(() => expect(submit()).toBeDisabled())
    await userEvent.click(submit())
    reply.open()

    expect(await created()).toBeInTheDocument()
    expect(log).toHaveLength(1)
  })

  it('비로그인이면_로그인_화면으로', async () => {
    server.use(http.post(REISSUE, () => new HttpResponse(null, { status: 401 })))
    renderRoute('/teams/new')

    expect(
      await screen.findByRole('heading', { level: 1, name: LOGIN_HEADING }),
    ).toBeInTheDocument()
  })
})
