import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { fakeToken } from '../test/token'
import { teamProfile, NO_REPUTATION } from '../test/teamFixtures'

const LIGHTNING = { id: 7, name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE' }
const MEMBERS = [
  { memberId: 1, nickname: '골키퍼', role: 'LEADER' },
  { memberId: 2, nickname: '수비수', role: 'MANAGER' },
  { memberId: 3, nickname: '공격수', role: 'MEMBER' },
]

type Call = { method: string; path: string; body?: unknown }

/**
 * 팀 7의 상세 화면을 준비한다. myId는 로그인한 회원, role은 이 팀에서의 내 역할.
 * 서버로 간 변경 요청을 calls에 순서대로 기록하고, 응답은 overrides로 바꾼다.
 */
function setup(options: {
  myId: number
  role: string | null
  members?: object[]
  overrides?: Partial<Record<'role' | 'delegate' | 'remove' | 'reissue' | 'delete', () => Response>>
}) {
  const calls: Call[] = []
  const state = { role: options.role, memberLoads: 0 }
  const members = options.members ?? MEMBERS
  const reply = (key: keyof NonNullable<typeof options.overrides>, fallback: () => Response) =>
    (options.overrides?.[key] ?? fallback)()

  server.use(
    http.post('*/api/v1/auth/reissue', () =>
      HttpResponse.json({ accessToken: fakeToken(String(options.myId)), expiresIn: 1800 }),
    ),
    http.get('*/api/v1/teams/7/profile', () => HttpResponse.json(teamProfile({ memberCount: members.length }))),
    http.get('*/api/v1/teams/7/reputation', () => HttpResponse.json(NO_REPUTATION)),
    http.get('*/api/v1/members/me/teams', () =>
      HttpResponse.json(state.role ? [{ ...LIGHTNING, role: state.role }] : []),
    ),
    http.get('*/api/v1/members/me', () =>
      HttpResponse.json({ id: options.myId, email: 'a@example.com', nickname: '에이', phone: '01011112222' }),
    ),
    http.get('*/api/v1/teams/7/members', () => {
      state.memberLoads += 1
      return HttpResponse.json(members)
    }),
    http.get('*/api/v1/teams/7/invite-code', () => HttpResponse.json({ inviteCode: 'ABCD2345' })),
    http.patch('*/api/v1/teams/7/members/:memberId/role', async ({ request, params }) => {
      calls.push({ method: 'PATCH', path: `members/${params.memberId}/role`, body: await request.json() })
      return reply('role', () => HttpResponse.json(MEMBERS[0]))
    }),
    http.post('*/api/v1/teams/7/leader', async ({ request }) => {
      calls.push({ method: 'POST', path: 'leader', body: await request.json() })
      return reply('delegate', () => new HttpResponse(null, { status: 204 }))
    }),
    http.delete('*/api/v1/teams/7/members/:memberId', ({ params }) => {
      calls.push({ method: 'DELETE', path: `members/${params.memberId}` })
      return reply('remove', () => new HttpResponse(null, { status: 204 }))
    }),
    http.post('*/api/v1/teams/7/invite-code', () => {
      calls.push({ method: 'POST', path: 'invite-code' })
      return reply('reissue', () => HttpResponse.json({ inviteCode: 'WXYZ6789' }))
    }),
    http.delete('*/api/v1/teams/7', () => {
      calls.push({ method: 'DELETE', path: 'team' })
      return reply('delete', () => new HttpResponse(null, { status: 204 }))
    }),
  )
  return { calls, state }
}

const button = (name: string) => screen.findByRole('button', { name })
/** 오른쪽 위 `⋯` 메뉴를 열고 항목을 찾는다. */
async function menuItem(name: string) {
  await userEvent.click(await screen.findByRole('button', { name: '팀 관리 메뉴' }))
  return screen.findByRole('menuitem', { name })
}
const dialog = (name: string) => screen.findByRole('alertdialog', { name })

async function openTeam(options: Parameters<typeof setup>[0]) {
  const context = setup(options)
  const view = renderRoute('/me/teams/7')
  await screen.findByText('ABCD2345')
  await screen.findByRole('heading', { level: 2, name: `팀원 ${options.members?.length ?? 3}` })
  return { ...context, ...view }
}

describe('팀 상세의 관리 기능', () => {
  describe('보이는 범위', () => {
    it.each([
      ['멤버', 3, 'MEMBER'],
      ['운영진', 2, 'MANAGER'],
    ])('%s는 관리 요소 없이 나가기만 본다', async (_name, myId, role) => {
      await openTeam({ myId, role })

      expect(await menuItem('팀 나가기')).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: '팀 삭제' })).not.toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: '팀 정보 수정' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /관리$/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '코드 새로 만들기' })).not.toBeInTheDocument()
    })

    it('팀원이 아니면 팀 탭의 팀 상세로 가고 명단을 요청하지 않는다', async () => {
      const { state } = setup({ myId: 1, role: null })
      const { router } = renderRoute('/me/teams/7')

      await screen.findByRole('heading', { level: 1, name: 'FC 번개' })
      expect(router.state.location.pathname).toBe('/teams/7')
      expect(screen.queryByRole('button', { name: '팀 나가기' })).not.toBeInTheDocument()
      expect(state.memberLoads).toBe(0)
    })

    it('팀장은 다른 팀원에게만 관리 버튼이 있다', async () => {
      await openTeam({ myId: 1, role: 'LEADER' })

      expect(screen.getByRole('button', { name: '수비수 관리' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: '공격수 관리' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '골키퍼 관리' })).not.toBeInTheDocument()
      expect(await menuItem('팀 정보 수정')).toHaveAttribute('href', '/teams/7/edit')
    })

    it('팀장은 나가기 대신 위임 안내를 본다', async () => {
      await openTeam({ myId: 1, role: 'LEADER' })

      expect(screen.getByText('팀장은 위임해야 나갈 수 있어요.')).toBeInTheDocument()
      await menuItem('팀 삭제')
      expect(screen.queryByRole('menuitem', { name: '팀 나가기' })).not.toBeInTheDocument()
    })

    it('혼자인 팀장은 위임 안내와 삭제만 본다', async () => {
      await openTeam({ myId: 1, role: 'LEADER', members: [MEMBERS[0]] })

      expect(
        screen.getByText('팀원이 들어오면 위임할 수 있어요. 그만두려면 팀을 삭제하세요.'),
      ).toBeInTheDocument()
      expect(await menuItem('팀 삭제')).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: '팀 나가기' })).not.toBeInTheDocument()
    })
  })

  describe('역할 변경', () => {
    it('멤버를 운영진으로 올린다 (확인 없음)', async () => {
      const { calls, state } = await openTeam({ myId: 1, role: 'LEADER' })

      await userEvent.click(await button('공격수 관리'))
      await userEvent.click(await button('운영진으로 올리기'))

      await waitFor(() =>
        expect(calls).toEqual([{ method: 'PATCH', path: 'members/3/role', body: { role: 'MANAGER' } }]),
      )
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      await waitFor(() => expect(state.memberLoads).toBe(2))
    })

    it('운영진을 멤버로 내린다', async () => {
      const { calls } = await openTeam({ myId: 1, role: 'LEADER' })

      await userEvent.click(await button('수비수 관리'))
      await userEvent.click(await button('멤버로 내리기'))

      await waitFor(() =>
        expect(calls).toEqual([{ method: 'PATCH', path: 'members/2/role', body: { role: 'MEMBER' } }]),
      )
    })

    it('관리 패널은 한 번에 한 명만 연다', async () => {
      await openTeam({ myId: 1, role: 'LEADER' })

      await userEvent.click(await button('수비수 관리'))
      await userEvent.click(await button('공격수 관리'))

      expect(screen.getByRole('button', { name: '수비수 관리' })).toHaveAttribute('aria-expanded', 'false')
      expect(screen.getByRole('button', { name: '공격수 관리' })).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getAllByRole('button', { name: '팀장 위임' })).toHaveLength(1)
    })
  })

  describe('위임', () => {
    it('확인하고 보내면 내 역할이 바뀌어 관리 요소가 사라진다', async () => {
      const { calls, state } = await openTeam({ myId: 1, role: 'LEADER' })
      await userEvent.click(await button('수비수 관리'))
      await userEvent.click(await button('팀장 위임'))

      const confirm = await dialog('수비수님에게 팀장을 넘길까요?')
      expect(confirm).toHaveAccessibleDescription('나는 운영진이 돼요.')
      state.role = 'MANAGER'
      await userEvent.click(within(confirm).getByRole('button', { name: '위임' }))

      await waitFor(() =>
        expect(calls).toEqual([{ method: 'POST', path: 'leader', body: { memberId: 2 } }]),
      )
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: '수비수 관리' })).not.toBeInTheDocument(),
      )
      expect(await menuItem('팀 나가기')).toBeInTheDocument()
    })

    it('취소하면 요청하지 않는다', async () => {
      const { calls } = await openTeam({ myId: 1, role: 'LEADER' })
      await userEvent.click(await button('수비수 관리'))
      await userEvent.click(await button('팀장 위임'))

      await userEvent.click(within(await dialog('수비수님에게 팀장을 넘길까요?')).getByRole('button', { name: '취소' }))

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(calls).toEqual([])
    })

    it('번호 없는 팀원이면 서버 문구를 확인창 안에 보여 준다', async () => {
      await openTeam({
        myId: 1,
        role: 'LEADER',
        overrides: {
          delegate: () =>
            HttpResponse.json(
              { code: 'TARGET_PHONE_REQUIRED', message: '전화번호가 없는 팀원에게는 위임할 수 없습니다.' },
              { status: 409 },
            ),
        },
      })
      await userEvent.click(await button('수비수 관리'))
      await userEvent.click(await button('팀장 위임'))

      const confirm = await dialog('수비수님에게 팀장을 넘길까요?')
      await userEvent.click(within(confirm).getByRole('button', { name: '위임' }))

      expect(await within(confirm).findByRole('alert')).toHaveTextContent(
        '전화번호가 없는 팀원에게는 위임할 수 없습니다.',
      )
      expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    })
  })

  describe('추방', () => {
    it('코드가 바뀐다고 알리고 보낸다', async () => {
      const { calls } = await openTeam({ myId: 1, role: 'LEADER' })
      await userEvent.click(await button('공격수 관리'))
      await userEvent.click(await button('내보내기'))

      const confirm = await dialog('공격수님을 내보낼까요?')
      expect(confirm).toHaveAccessibleDescription('초대 코드가 바뀌어요.')
      await userEvent.click(within(confirm).getByRole('button', { name: '내보내기' }))

      await waitFor(() => expect(calls).toEqual([{ method: 'DELETE', path: 'members/3' }]))
    })
  })

  describe('초대 코드 새로 만들기', () => {
    it('확인하고 새 코드를 보여 준다', async () => {
      const { calls } = await openTeam({ myId: 1, role: 'LEADER' })
      await userEvent.click(await button('코드 새로 만들기'))

      const confirm = await dialog('초대 코드를 새로 만들까요?')
      expect(confirm).toHaveAccessibleDescription('이전 코드로는 들어올 수 없어요.')
      await userEvent.click(within(confirm).getByRole('button', { name: '재발급' }))

      expect(await screen.findByText('WXYZ6789')).toBeInTheDocument()
      expect(screen.queryByText('ABCD2345')).not.toBeInTheDocument()
      expect(calls).toEqual([{ method: 'POST', path: 'invite-code' }])
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it('취소하면 요청하지 않는다', async () => {
      const { calls } = await openTeam({ myId: 1, role: 'LEADER' })
      await userEvent.click(await button('코드 새로 만들기'))

      await userEvent.click(within(await dialog('초대 코드를 새로 만들까요?')).getByRole('button', { name: '취소' }))

      expect(calls).toEqual([])
      expect(screen.getByText('ABCD2345')).toBeInTheDocument()
    })
  })

  describe('팀 삭제', () => {
    it('팀원 수를 알리고 삭제한 뒤 내 정보로 간다', async () => {
      const { calls, router } = await openTeam({ myId: 1, role: 'LEADER' })
      await userEvent.click(await menuItem('팀 삭제'))

      const confirm = await dialog('팀을 삭제할까요?')
      expect(confirm).toHaveAccessibleDescription('팀원 3명도 팀에서 빠져요. 되돌릴 수 없어요.')
      await userEvent.click(within(confirm).getByRole('button', { name: '삭제' }))

      await waitFor(() => expect(router.state.location.pathname).toBe('/me'))
      expect(calls).toEqual([{ method: 'DELETE', path: 'team' }])
    })

    it('실패하면 확인창에 문구를 보여 주고 머문다', async () => {
      const { router } = await openTeam({
        myId: 1,
        role: 'LEADER',
        overrides: {
          delete: () =>
            HttpResponse.json({ code: 'FORBIDDEN', message: '권한이 없습니다.' }, { status: 403 }),
        },
      })
      await userEvent.click(await menuItem('팀 삭제'))

      const confirm = await dialog('팀을 삭제할까요?')
      await userEvent.click(within(confirm).getByRole('button', { name: '삭제' }))

      expect(await within(confirm).findByRole('alert')).toHaveTextContent('권한이 없습니다.')
      expect(router.state.location.pathname).toBe('/me/teams/7')
    })
  })

  describe('탈퇴', () => {
    it('확인하고 탈퇴한 뒤 내 정보로 간다', async () => {
      const { calls, router } = await openTeam({ myId: 3, role: 'MEMBER' })
      await userEvent.click(await menuItem('팀 나가기'))

      await userEvent.click(within(await dialog('팀에서 나갈까요?')).getByRole('button', { name: '나가기' }))

      await waitFor(() => expect(router.state.location.pathname).toBe('/me'))
      expect(calls).toEqual([{ method: 'DELETE', path: 'members/3' }])
    })

    it('취소하면 요청하지 않는다', async () => {
      const { calls, router } = await openTeam({ myId: 3, role: 'MEMBER' })
      await userEvent.click(await menuItem('팀 나가기'))

      await userEvent.click(within(await dialog('팀에서 나갈까요?')).getByRole('button', { name: '취소' }))

      expect(calls).toEqual([])
      expect(router.state.location.pathname).toBe('/me/teams/7')
    })
  })
})
