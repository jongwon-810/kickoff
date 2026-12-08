import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { TEAM_PROFILE, teamProfile, useTeamProfile } from '../test/teamFixtures'
import { TeamInfoDialog } from './TeamInfoDialog'

const HOST = { id: 7, name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE' as const }

function open(onClose = vi.fn()) {
  const view = renderRoute('/', [
    { path: '/', element: <TeamInfoDialog host={HOST} onClose={onClose} /> },
    { path: '/teams/:teamId', element: <p>팀 상세 화면</p> },
  ])
  return { ...view, onClose }
}

describe('팀 정보 팝업', () => {
  it('대표 포메이션을 보여 주고 자세히 보기로 팀 상세에 간다', async () => {
    useTeamProfile({ formationsEleven: ['4-3-3', '4-4-2'] })
    const { router } = open()
    const dialog = await screen.findByRole('dialog', { name: 'FC 번개' })

    expect(await within(dialog).findByText('4-3-3')).toBeInTheDocument()
    expect(dialog).toHaveTextContent('주요 포메이션')
    const more = within(dialog).getByRole('link', { name: '자세히 보기' })
    expect(more).toHaveAttribute('href', '/teams/7')

    await userEvent.click(more)

    expect(router.state.location.pathname).toBe('/teams/7')
  })

  it('11인 포메이션이 없으면 6인 대표를 보여 준다', async () => {
    useTeamProfile({ formationsSix: ['2-2-1'] })
    open()

    expect(await screen.findByText('2-2-1')).toBeInTheDocument()
  })

  it('포메이션을 정하지 않았으면 그 줄이 없다', async () => {
    useTeamProfile()
    open()
    const dialog = await screen.findByRole('dialog', { name: 'FC 번개' })
    await within(dialog).findByText('평가 없음')

    expect(dialog).not.toHaveTextContent('주요 포메이션')
    expect(within(dialog).getByRole('link', { name: '자세히 보기' })).toBeInTheDocument()
  })

  it('팀 상세를 불러오지 못해도 평판과 자세히 보기는 그대로다', async () => {
    useTeamProfile()
    server.use(http.get(TEAM_PROFILE, () => new HttpResponse(null, { status: 500 })))
    open()
    const dialog = await screen.findByRole('dialog', { name: 'FC 번개' })

    expect(await within(dialog).findByText('평가 없음')).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: '자세히 보기' })).toBeInTheDocument()
    expect(dialog).not.toHaveTextContent('주요 포메이션')
  })

  it('닫기 버튼과 Esc로 닫힌다', async () => {
    useTeamProfile()
    server.use(http.get(TEAM_PROFILE, () => HttpResponse.json(teamProfile())))
    const { onClose } = open()
    const dialog = await screen.findByRole('dialog', { name: 'FC 번개' })

    await userEvent.click(within(dialog).getByRole('button', { name: '닫기' }))
    await userEvent.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
