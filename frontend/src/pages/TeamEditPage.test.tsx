import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { teamProfile, TEAM_PROFILE } from '../test/teamFixtures'
import { fakeToken } from '../test/token'

const REISSUE = '*/api/v1/auth/reissue'
const TEAM = '*/api/v1/teams/7'

const LIGHTNING = { id: 7, name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE' }
const PROFILE = teamProfile()
const field = (label: string) => screen.getByLabelText(label)
const submit = () => screen.getByRole('button', { name: '저장' })

/** 로그인과 팀 7을 준비한다. role이 null이면 내 팀이 아니다. 수정 요청의 본문을 기록한다. */
function setup(options: { role?: string | null; patch?: () => Response } = {}) {
  const bodies: unknown[] = []
  server.use(
    http.post(REISSUE, () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })),
    http.get(TEAM_PROFILE, () => HttpResponse.json(PROFILE)),
    http.get('*/api/v1/members/me/teams', () =>
      HttpResponse.json(options.role === null ? [] : [{ ...LIGHTNING, role: options.role ?? 'LEADER' }]),
    ),
    http.get('*/api/v1/teams/7/members', () => HttpResponse.json([])),
    http.get('*/api/v1/teams/7/invite-code', () => HttpResponse.json({ inviteCode: 'ABCD2345' })),
    http.patch(TEAM, async ({ request }) => {
      bodies.push(await request.json())
      return (options.patch ?? (() => HttpResponse.json({ ...LIGHTNING, name: 'FC 천둥' })))()
    }),
  )
  return bodies
}

describe('팀 정보 수정 화면', () => {
  it('현재 값이 채워진 폼을 보여 준다', async () => {
    setup()
    renderRoute('/teams/7/edit')

    expect(await screen.findByLabelText('팀 이름')).toHaveValue('FC 번개')
    expect(field('지역')).toHaveValue('서울 마포구')
    expect(screen.getByRole('radio', { name: '중급' })).toBeChecked()
    expect(screen.getByRole('radio', { name: '초급' })).not.toBeChecked()
  })

  it('수정하면 보내고 상세로 간다', async () => {
    const bodies = setup()
    const { router } = renderRoute('/teams/7/edit')
    await screen.findByLabelText('팀 이름')

    await userEvent.clear(field('팀 이름'))
    await userEvent.type(field('팀 이름'), ' FC 천둥 ')
    await userEvent.selectOptions(field('지역'), '강남구')
    await userEvent.click(screen.getByRole('radio', { name: '상급' }))
    await userEvent.click(submit())

    await waitFor(() => expect(router.state.location.pathname).toBe('/me/teams/7'))
    expect(bodies).toEqual([
      {
        name: 'FC 천둥',
        region: '서울 강남구',
        skillLevel: 'ADVANCED',
        intro: '',
        formationsEleven: [],
        formationsSix: [],
        playDays: [],
        playTimes: [],
      },
    ])
  })

  it('현재 소개와 포메이션과 활동이 채워져 있다', async () => {
    setup()
    server.use(
      http.get(TEAM_PROFILE, () =>
        HttpResponse.json(
          teamProfile({
            intro: '주말 아침에 뛰어요',
            formationsEleven: ['4-3-3', '4-4-2'],
            playDays: ['SATURDAY'],
            playTimes: ['MORNING'],
          }),
        ),
      ),
    )
    renderRoute('/teams/7/edit')

    expect(await screen.findByLabelText('소개')).toHaveValue('주말 아침에 뛰어요')
    expect(screen.getByText('10 / 80')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '4-3-3' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '3-5-2' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '토' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '월' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: '아침' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('뛰는 곳은 치른 경기의 구장에서 자동으로 보여줘요.')).toBeInTheDocument()
  })

  it('포메이션은 경기 방식마다 2개까지만 고르고 먼저 고른 것이 대표다', async () => {
    const bodies = setup()
    renderRoute('/teams/7/edit')
    await screen.findByLabelText('팀 이름')

    await userEvent.click(screen.getByRole('button', { name: '4-3-3' }))
    await userEvent.click(screen.getByRole('button', { name: '4-4-2' }))
    expect(screen.getByRole('button', { name: '3-5-2' })).toBeDisabled()
    expect(screen.getByText('4-3-3', { selector: 'strong' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '6 vs 6' }))
    expect(screen.getByRole('button', { name: '2-2-1' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: '2-2-1' }))
    await userEvent.click(submit())

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ formationsEleven: ['4-3-3', '4-4-2'], formationsSix: ['2-2-1'] })
  })

  it('소개와 요일과 시간대를 함께 보낸다', async () => {
    const bodies = setup()
    renderRoute('/teams/7/edit')
    await screen.findByLabelText('팀 이름')

    await userEvent.type(screen.getByLabelText('소개'), ' 토요일 아침 ')
    await userEvent.click(screen.getByRole('button', { name: '일' }))
    await userEvent.click(screen.getByRole('button', { name: '토' }))
    await userEvent.click(screen.getByRole('button', { name: '저녁' }))
    await userEvent.click(screen.getByRole('button', { name: '아침' }))
    await userEvent.click(screen.getByRole('button', { name: '아침' }))
    await userEvent.click(submit())

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({
      intro: '토요일 아침',
      playDays: ['SUNDAY', 'SATURDAY'],
      playTimes: ['EVENING'],
    })
  })

  it('잘못된 입력은 보내지 않는다', async () => {
    const bodies = setup()
    renderRoute('/teams/7/edit')
    await screen.findByLabelText('팀 이름')

    await userEvent.clear(field('팀 이름'))
    await userEvent.type(field('팀 이름'), '가')
    await userEvent.click(submit())

    expect(await screen.findByText('팀 이름은 2~20자로 입력해 주세요.')).toBeInTheDocument()
    expect(bodies).toEqual([])
  })

  it('팀장이 아니면 폼 대신 안내를 본다', async () => {
    setup({ role: 'MEMBER' })
    renderRoute('/teams/7/edit')

    expect(await screen.findByText('팀장만 수정할 수 있어요.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '팀으로 돌아가기' })).toHaveAttribute('href', '/me/teams/7')
    expect(screen.queryByLabelText('팀 이름')).not.toBeInTheDocument()
  })

  it('서버 에러를 보여 주고 폼이 남는다', async () => {
    setup({
      patch: () =>
        HttpResponse.json({ code: 'FORBIDDEN', message: '권한이 없습니다.' }, { status: 403 }),
    })
    renderRoute('/teams/7/edit')
    await screen.findByLabelText('팀 이름')

    await userEvent.click(submit())

    expect(await screen.findByRole('alert')).toHaveTextContent('권한이 없습니다.')
    expect(field('팀 이름')).toHaveValue('FC 번개')
  })

  it('없는 팀은 안내한다', async () => {
    setup()
    server.use(
      http.get(TEAM_PROFILE, () =>
        HttpResponse.json({ code: 'NOT_FOUND', message: '대상을 찾을 수 없습니다.' }, { status: 404 }),
      ),
    )
    renderRoute('/teams/7/edit')

    expect(
      await screen.findByRole('heading', { level: 1, name: '팀을 찾을 수 없어요' }),
    ).toBeInTheDocument()
  })

  it('비로그인은 로그인으로 보낸다', async () => {
    setup()
    server.use(http.post(REISSUE, () => new HttpResponse(null, { status: 401 })))
    const { router } = renderRoute('/teams/7/edit')

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  })

  it('숫자가 아닌 주소는 요청하지 않는다', async () => {
    let calls = 0
    setup()
    server.use(
      http.get(TEAM_PROFILE, () => {
        calls += 1
        return HttpResponse.json(PROFILE)
      }),
    )
    renderRoute('/teams/abc/edit')

    expect(
      await screen.findByRole('heading', { level: 1, name: '팀을 찾을 수 없어요' }),
    ).toBeInTheDocument()
    expect(calls).toBe(0)
  })
})
