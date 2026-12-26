import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { teamProfile, TEAM_PROFILE, useTeamProfile } from '../test/teamFixtures'
import { fakeToken } from '../test/token'

const REISSUE = '*/api/v1/auth/reissue'

const FULL = {
  intro: '주말 아침에 뛰는 마포구 팀이에요.',
  recruiting: true,
  memberCount: 14,
  formationsEleven: ['4-3-3', '4-4-2'],
  formationsSix: ['2-2-1'],
  playDays: ['SUNDAY', 'SATURDAY'],
  playTimes: ['MORNING'],
  playPlace: { stadiumName: '손기정체육공원', region: '서울 마포구' },
  recentGames: [
    { gameId: 3, matchAt: '2026-12-06T06:00:00Z', opponentName: '천둥FC', result: 'WIN' },
    { gameId: 2, matchAt: '2026-11-29T06:00:00Z', opponentName: '불꽃FC', result: 'DRAW' },
    { gameId: 1, matchAt: '2026-11-22T06:00:00Z', opponentName: '파도FC', result: 'LOSS' },
  ],
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name })

describe('팀 탭의 팀 상세', () => {
  beforeEach(() => {
    server.use(http.post(REISSUE, () => new HttpResponse(null, { status: 401 })))
  })

  it('소개, 평판·전적, 최근 경기, 활동, 포메이션을 차례로 보여 준다', async () => {
    useTeamProfile(FULL, {
      mannerScore: 4.5,
      reviewCount: 2,
      noShowCount: 0,
      lateCancelCount: 0,
      wins: 1,
      draws: 1,
      losses: 1,
    })
    renderRoute('/teams/7')

    const hero = await screen.findByRole('region', { name: '팀 소개' })
    expect(within(hero).getByRole('heading', { level: 1, name: 'FC 번개' })).toBeInTheDocument()
    expect(hero).not.toHaveTextContent('모집 중')
    expect(hero).toHaveTextContent('중급')
    expect(hero).toHaveTextContent('서울 마포구')
    expect(hero).toHaveTextContent('팀원 14명')
    expect(hero).toHaveTextContent('주말 아침에 뛰는 마포구 팀이에요.')

    await screen.findByRole('region', { name: '평판 · 전적' })
    const titles = screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent)
    expect(titles).toEqual(['전적', '최근 경기', '활동', '주요 포메이션'])

    const activity = screen.getByRole('region', { name: '활동' })
    expect(activity).toHaveTextContent('요일토 · 일')
    expect(activity).toHaveTextContent('시간대아침')
    expect(activity).toHaveTextContent('구장마포구 · 손기정체육공원')

    const recent = screen.getByRole('region', { name: '최근 경기' })
    const rows = within(recent).getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent(/12월 6일 일요일.*vs 천둥FC승/)
    expect(rows[1]).toHaveTextContent('vs 불꽃FC무')
    expect(rows[2]).toHaveTextContent('vs 파도FC패')
  })

  it('경기 방식과 포메이션을 눌러 배치와 설명이 바뀐다', async () => {
    useTeamProfile(FULL)
    renderRoute('/teams/7')
    const card = await screen.findByRole('region', { name: '주요 포메이션' })

    expect(within(card).getByRole('button', { name: '11 vs 11' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(card).getByRole('button', { name: '4-3-3' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(card).getAllByRole('button', { name: /^\d-/ })).toHaveLength(2)
    const summary = card.querySelector('.team-note')?.textContent

    await userEvent.click(within(card).getByRole('button', { name: '4-4-2' }))
    expect(within(card).getByRole('button', { name: '4-4-2' })).toHaveAttribute('aria-pressed', 'true')
    expect(card.querySelector('.team-note')?.textContent).not.toBe(summary)

    await userEvent.click(within(card).getByRole('button', { name: '6 vs 6' }))
    expect(within(card).getByRole('button', { name: '2-2-1' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(card).queryByRole('button', { name: '4-4-2' })).not.toBeInTheDocument()
  })

  it('정한 것이 없는 카드는 남에게 보이지 않고, 최근 경기는 안내만 둔다', async () => {
    useTeamProfile()
    renderRoute('/teams/7')

    expect(await heading('FC 번개')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '주요 포메이션' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '활동' })).not.toBeInTheDocument()
    expect(screen.queryByText('팀 소개를 적어 보세요')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '대표 포메이션 정하기' })).not.toBeInTheDocument()
    expect(await screen.findByRole('region', { name: '평판 · 전적' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '최근 경기' })).toHaveTextContent('치른 경기가 아직 없어요.')
    expect(screen.getByRole('link', { name: '뒤로' })).toHaveAttribute('href', '/teams')
  })

  it('팀장이어도 팀 탭에서는 남과 같은 화면이다', async () => {
    server.use(
      http.post(REISSUE, () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })),
      http.get('*/api/v1/members/me/teams', () =>
        HttpResponse.json([{ id: 7, name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE', role: 'LEADER' }]),
      ),
    )
    useTeamProfile()
    renderRoute('/teams/7')

    expect(await heading('FC 번개')).toBeInTheDocument()
    expect(screen.queryByText('팀 소개를 적어 보세요')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '대표 포메이션 정하기' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '팀 관리 메뉴' })).not.toBeInTheDocument()
    expect(screen.queryByText('초대 코드')).not.toBeInTheDocument()
  })

  it('없는 팀과 숫자가 아닌 주소는 안내한다', async () => {
    server.use(
      http.get(TEAM_PROFILE, () =>
        HttpResponse.json({ code: 'NOT_FOUND', message: '대상을 찾을 수 없습니다.' }, { status: 404 }),
      ),
    )
    renderRoute('/teams/99')

    expect(await heading('팀을 찾을 수 없어요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '팀 목록으로' })).toHaveAttribute('href', '/teams')
  })
})

describe('내 팀 화면의 빈 곳 안내', () => {
  function asLeader() {
    server.use(
      http.post(REISSUE, () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })),
      http.get('*/api/v1/members/me/teams', () =>
        HttpResponse.json([{ id: 7, name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE', role: 'LEADER' }]),
      ),
      http.get('*/api/v1/teams/7/members', () => HttpResponse.json([{ memberId: 1, nickname: '골키퍼', role: 'LEADER' }])),
      http.get('*/api/v1/teams/7/invite-code', () => HttpResponse.json({ inviteCode: 'ABCD2345' })),
    )
  }

  it('팀장에게는 소개와 대표 포메이션을 정하라는 안내가 보인다', async () => {
    asLeader()
    useTeamProfile()
    renderRoute('/me/teams/7')

    expect(await screen.findByRole('link', { name: /팀 소개를 적어 보세요/ })).toHaveAttribute('href', '/teams/7/edit')
    // 먼저 초대 코드와 팀원이 보이고, 포메이션은 팀 소개 탭에 있다.
    expect(await screen.findByText('ABCD2345')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '대표 포메이션 정하기' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: '팀 소개' }))
    expect(screen.getByRole('link', { name: '대표 포메이션 정하기' })).toHaveAttribute('href', '/teams/7/edit')
    expect(screen.queryByText('ABCD2345')).not.toBeInTheDocument()
  })

  it('팀장이 아닌 팀원에게는 안내 없이 비어 있는 곳이 숨는다', async () => {
    asLeader()
    server.use(
      http.get('*/api/v1/members/me/teams', () =>
        HttpResponse.json([{ id: 7, name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE', role: 'MEMBER' }]),
      ),
    )
    useTeamProfile()
    renderRoute('/me/teams/7')

    expect(await screen.findByText('ABCD2345')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: '팀 소개' }))
    expect(screen.queryByText('팀 소개를 적어 보세요')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '대표 포메이션 정하기' })).not.toBeInTheDocument()
  })

  it('채워져 있으면 팀장에게도 소개와 포메이션이 그대로 보인다', async () => {
    asLeader()
    server.use(http.get(TEAM_PROFILE, () => HttpResponse.json(teamProfile(FULL))))
    renderRoute('/me/teams/7')

    expect(await screen.findByText('주말 아침에 뛰는 마포구 팀이에요.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: '팀 소개' }))
    expect(screen.queryByRole('link', { name: '대표 포메이션 정하기' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: '주요 포메이션' })).toBeInTheDocument()
  })
})
