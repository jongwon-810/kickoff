import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { MapStadium } from '../components/StadiumMap'
import { LOGIN_HEADING } from '../test/headings'
import { makePost, pagedPosts } from '../test/postFixtures'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'
import { fakeToken } from '../test/token'

// 지도는 카카오 SDK가 필요해 가짜로 바꾼다.
vi.mock('../components/StadiumMap', () => ({
  StadiumMap: (props: { stadiums: MapStadium[]; onSelect: (id: number) => void }) => (
    <div>
      {props.stadiums.map((s) => (
        <button key={s.id} type="button" data-testid={`pin-${s.id}`} onClick={() => props.onSelect(s.id)}>
          핀 {s.id}
        </button>
      ))}
    </div>
  ),
}))

const REISSUE = '*/api/v1/auth/reissue'
const MY_TEAMS = '*/api/v1/members/me/teams'
const POSTS = '*/api/v1/posts'
const POST = '*/api/v1/posts/1'

const LIGHTNING = { id: 10, name: '번개FC', region: '서울 마포구', skillLevel: 'INTERMEDIATE' }
const STAR = { id: 11, name: '별FC', region: '서울 중구', skillLevel: 'BEGINNER' }
const team = (base: typeof LIGHTNING, role: string) => ({ ...base, role })

const stadium = (id: number, name: string) => ({
  id,
  name,
  address: `서울특별시 ${name} 주소`,
  region: '서울 중구',
  latitude: 37.57,
  longitude: 126.98,
  surface: 'UNKNOWN',
  source: 'PUBLIC',
  distanceMeters: 500,
})

const field = (label: string) => screen.getByLabelText(label)
const submit = (name = '올리기') => screen.getByRole('button', { name })

function signIn(teams: object[]) {
  server.use(
    http.post(REISSUE, () => HttpResponse.json({ accessToken: fakeToken('1'), expiresIn: 1800 })),
    http.get(MY_TEAMS, () => HttpResponse.json(teams)),
    http.get('*/api/v1/stadiums', () =>
      HttpResponse.json({
        items: [stadium(1, '시청 앞 구장'), stadium(2, '연희구장')],
        page: 0,
        size: 50,
        totalElements: 2,
      }),
    ),
    http.get(POSTS, () => HttpResponse.json(pagedPosts([]))),
  )
}

/** 글 등록 요청을 모은다. */
function recordCreate(respond: () => Response = () => HttpResponse.json(makePost({ id: 5, canManage: true }), { status: 201 })) {
  const bodies: unknown[] = []
  server.use(
    http.post(POSTS, async ({ request }) => {
      bodies.push(await request.json())
      return respond()
    }),
    http.get('*/api/v1/posts/5', () => HttpResponse.json(makePost({ id: 5, canManage: true }))),
  )
  return bodies
}

async function fillRequired() {
  await userEvent.type(field('날짜'), '2099-01-02')
  await userEvent.type(field('시간'), '06:00')
  await userEvent.click(await screen.findByRole('button', { name: /연희구장/ }))
}

describe('모집글 쓰기 화면', () => {
  it('로그인하지 않았으면 로그인 화면으로 보낸다', async () => {
    server.use(http.post(REISSUE, () => new HttpResponse(null, { status: 401 })))

    renderRoute('/posts/new')

    expect(await screen.findByRole('heading', { level: 1, name: LOGIN_HEADING })).toBeInTheDocument()
  })

  it('팀이 하나면 주최 팀을 정해 두고, 기본값으로 글을 올린다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    const bodies = recordCreate()
    const { router } = renderRoute('/posts/new')
    await screen.findByLabelText('날짜')

    expect(screen.getByText('번개FC', { selector: '.field-value' })).toBeInTheDocument()
    expect(screen.queryByLabelText('주최 팀')).not.toBeInTheDocument()
    expect(screen.getByRole('group', { name: '진행 시간' })).toHaveTextContent('2시간')
    expect(screen.getByRole('radio', { name: '협의' })).toBeChecked()

    await fillRequired()
    await userEvent.click(submit())

    await waitFor(() => expect(router.state.location.pathname).toBe('/posts/5'))
    expect(bodies).toEqual([
      {
        hostTeamId: 10,
        stadiumId: 2,
        matchAt: '2099-01-01T21:00:00.000Z',
        durationMin: 120,
        feePolicy: 'NEGOTIABLE',
        note: null,
      },
    ])
  })

  it('고른 진행 시간, 비용 분담, 메모가 그대로 간다', async () => {
    signIn([team(LIGHTNING, 'MANAGER')])
    const bodies = recordCreate()
    renderRoute('/posts/new')
    await screen.findByLabelText('날짜')

    await fillRequired()
    await userEvent.click(screen.getByRole('button', { name: '30분 늘리기' }))
    await userEvent.click(screen.getByRole('radio', { name: '반반' }))
    await userEvent.type(field('메모'), '  아침 같이 먹어요  ')
    await userEvent.click(submit())

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ durationMin: 150, feePolicy: 'SPLIT', note: '아침 같이 먹어요' })
  })

  it('팀이 여럿이면 팀장·운영진인 팀 중에서 고른다', async () => {
    signIn([team(LIGHTNING, 'MEMBER'), team(STAR, 'LEADER'), team({ ...LIGHTNING, id: 12, name: '달FC' }, 'MANAGER')])
    const bodies = recordCreate()
    renderRoute('/posts/new')
    await screen.findByLabelText('주최 팀')

    const options = screen.getAllByRole('option').map((option) => option.textContent)
    expect(options).toContain('별FC')
    expect(options).toContain('달FC')
    expect(options).not.toContain('번개FC')

    await fillRequired()
    await userEvent.click(submit())
    expect(await screen.findByText('팀을 골라 주세요.')).toBeInTheDocument()
    expect(bodies).toHaveLength(0)

    await userEvent.selectOptions(field('주최 팀'), '별FC')
    await userEvent.click(submit())

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ hostTeamId: 11 })
  })

  it('팀이 없으면 팀부터 만들라고 알려 준다', async () => {
    signIn([])

    renderRoute('/posts/new')

    expect(await screen.findByText('팀을 먼저 만들어 주세요.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '팀 만들기' })).toHaveAttribute('href', '/teams/new')
    expect(screen.queryByLabelText('날짜')).not.toBeInTheDocument()
  })

  it('일반 멤버뿐이면 팀장이나 운영진만 쓸 수 있다고 알려 준다', async () => {
    signIn([team(LIGHTNING, 'MEMBER')])

    renderRoute('/posts/new')

    expect(await screen.findByText('팀장이나 운영진만 모집글을 올릴 수 있어요.')).toBeInTheDocument()
    expect(screen.queryByLabelText('날짜')).not.toBeInTheDocument()
  })

  it('비운 항목이 있으면 알려 주고 보내지 않는다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    const bodies = recordCreate()
    renderRoute('/posts/new')
    await screen.findByLabelText('날짜')

    await userEvent.click(submit())

    expect(await screen.findByText('날짜와 시간을 정해 주세요.')).toBeInTheDocument()
    expect(screen.getByText('구장을 골라 주세요.')).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
  })

  it('지난 시간은 고를 수 없다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    const bodies = recordCreate()
    renderRoute('/posts/new')
    await screen.findByLabelText('날짜')

    await userEvent.type(field('날짜'), '2000-01-02')
    await userEvent.type(field('시간'), '06:00')
    await userEvent.click(await screen.findByRole('button', { name: /연희구장/ }))
    await userEvent.click(submit())

    expect(await screen.findByText('지난 시간은 고를 수 없어요.')).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
  })

  it('메모가 200자를 넘으면 알려 준다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    const bodies = recordCreate()
    renderRoute('/posts/new')
    await screen.findByLabelText('날짜')
    await fillRequired()

    await userEvent.click(field('메모'))
    await userEvent.paste('가'.repeat(201))
    await userEvent.click(submit())

    expect(await screen.findByText('메모는 200자까지 쓸 수 있어요.')).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
  })

  it('구장을 고르면 접혀서 고른 구장만 남고, 다른 구장으로 바꿀 수 있다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    const bodies = recordCreate()
    renderRoute('/posts/new')
    await screen.findByLabelText('날짜')
    expect(screen.queryByRole('status', { name: '고른 구장' })).not.toBeInTheDocument()

    await userEvent.click(await screen.findByRole('button', { name: /연희구장/ }))
    expect(screen.getByRole('status', { name: '고른 구장' })).toHaveTextContent('연희구장')
    expect(screen.queryByTestId('pin-2')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '다른 구장 고르기' }))
    await userEvent.click(await screen.findByTestId('pin-1'))
    expect(screen.getByRole('status', { name: '고른 구장' })).toHaveTextContent('시청 앞 구장')

    await userEvent.type(field('날짜'), '2099-01-02')
    await userEvent.type(field('시간'), '06:00')
    await userEvent.click(submit())
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ stadiumId: 1 })
  })

  it('서버가 거절하면 이유를 알려 주고 화면에 남는다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    recordCreate(() => HttpResponse.json({ code: 'FORBIDDEN', message: '권한이 없어요.' }, { status: 403 }))
    const { router } = renderRoute('/posts/new')
    await screen.findByLabelText('날짜')
    await fillRequired()

    await userEvent.click(submit())

    expect(await screen.findByRole('alert')).toHaveTextContent('권한이 없어요.')
    expect(router.state.location.pathname).toBe('/posts/new')
    expect(submit()).toBeEnabled()
  })

  it('팀 목록을 불러오지 못하면 다시 시도할 수 있다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    server.use(http.get(MY_TEAMS, () => HttpResponse.error(), { once: true }))

    renderRoute('/posts/new')
    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.')
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByLabelText('날짜')).toBeInTheDocument()
  })
})

describe('모집글 쓰기 화면 - 미리보기와 입력 도구', () => {
  it('날짜와 시간을 넣기 전에는 미리보기가 안내를 보여 준다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    renderRoute('/posts/new')
    await screen.findByLabelText('날짜')

    const preview = screen.getByRole('group', { name: '미리보기' })
    expect(preview).toHaveTextContent('날짜와 시간을 정해 주세요')
    expect(preview).toHaveTextContent('번개FC')
    expect(preview).toHaveTextContent('구장을 골라 주세요')
  })

  it('미리보기가 입력한 시간, 구장, 비용을 따라 바뀐다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    renderRoute('/posts/new')
    await screen.findByLabelText('날짜')

    await fillRequired()
    await userEvent.click(screen.getByRole('radio', { name: '반반' }))

    const preview = screen.getByRole('group', { name: '미리보기' })
    expect(preview).toHaveTextContent('06:00')
    expect(preview).toHaveTextContent('– 08:00')
    expect(preview).toHaveTextContent('연희구장')
    expect(preview).toHaveTextContent('반반')

    await userEvent.click(screen.getByRole('button', { name: '30분 늘리기' }))

    expect(preview).toHaveTextContent('– 08:30')
  })

  it('비용을 고르면 그 설명이 보인다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    renderRoute('/posts/new')
    await screen.findByLabelText('날짜')
    expect(screen.getByText('만나서 비용을 정해요.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: '신청 팀 부담' }))

    expect(screen.getByText('신청한 팀이 비용을 내요.')).toBeInTheDocument()
    expect(screen.queryByText('만나서 비용을 정해요.')).not.toBeInTheDocument()
  })

  it('진행 시간은 30분씩 바뀌고 60분과 180분에서 멈춘다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    renderRoute('/posts/new')
    await screen.findByLabelText('날짜')
    const less = screen.getByRole('button', { name: '30분 줄이기' })
    const more = screen.getByRole('button', { name: '30분 늘리기' })
    const group = screen.getByRole('group', { name: '진행 시간' })

    await userEvent.click(more)
    expect(group).toHaveTextContent('2시간 30분')
    await userEvent.click(more)
    await userEvent.click(more)
    expect(group).toHaveTextContent('3시간')
    expect(more).toBeDisabled()

    for (let i = 0; i < 6; i += 1) await userEvent.click(less)
    expect(group).toHaveTextContent('1시간')
    expect(less).toBeDisabled()
  })

  it('하단에 고른 일정을 요약하고 올리기 버튼이 있다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    renderRoute('/posts/new')
    await screen.findByLabelText('날짜')
    expect(screen.getByText('날짜와 시간을 정하면 요약이 보여요')).toBeInTheDocument()

    await fillRequired()

    expect(screen.getByText('1월 2일 금요일 06:00 – 08:00 · 협의')).toBeInTheDocument()
    expect(submit()).toBeEnabled()
  })
})

describe('모집글 수정 화면', () => {
  const open = (post = makePost({ canManage: true, note: '처음 메모', feePolicy: 'HOST', durationMin: 90 })) => {
    signIn([team(LIGHTNING, 'LEADER')])
    server.use(http.get(POST, () => HttpResponse.json(post)))
  }

  it('지금 값이 채워져 있고 주최 팀은 바꿀 수 없다', async () => {
    open()

    renderRoute('/posts/1/edit')

    expect(await screen.findByLabelText('날짜')).toHaveValue('2026-12-06')
    expect(field('시간')).toHaveValue('06:00')
    expect(screen.getByRole('group', { name: '진행 시간' })).toHaveTextContent('1시간 30분')
    expect(screen.getByRole('radio', { name: '주최 팀 부담' })).toBeChecked()
    expect(field('메모')).toHaveValue('처음 메모')
    expect(screen.getByRole('status', { name: '고른 구장' })).toHaveTextContent('손기정체육공원')
    expect(screen.queryByTestId('map')).not.toBeInTheDocument()
    expect(screen.getByText('번개FC', { selector: '.field-value' })).toBeInTheDocument()
    expect(screen.queryByLabelText('주최 팀')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '뒤로' })).toHaveAttribute('href', '/posts/1')
  })

  it('고쳐서 저장하면 글 상세로 간다', async () => {
    open(makePost({ canManage: true, matchAt: '2099-01-01T21:00:00Z' }))
    const bodies: unknown[] = []
    server.use(
      http.patch(POST, async ({ request }) => {
        bodies.push(await request.json())
        return HttpResponse.json(makePost({ canManage: true }))
      }),
    )
    const { router } = renderRoute('/posts/1/edit')
    await screen.findByLabelText('날짜')

    await userEvent.click(screen.getByRole('radio', { name: '반반' }))
    await userEvent.click(screen.getByRole('button', { name: '다른 구장 고르기' }))
    await userEvent.click(await screen.findByRole('button', { name: /연희구장/ }))
    await userEvent.click(submit('저장'))

    await waitFor(() => expect(router.state.location.pathname).toBe('/posts/1'))
    expect(bodies).toEqual([
      {
        stadiumId: 2,
        matchAt: '2099-01-01T21:00:00.000Z',
        durationMin: 120,
        feePolicy: 'SPLIT',
        note: '',
      },
    ])
  })

  it('이미 시작 시각이 지난 글은 시간을 다시 잡아야 저장된다', async () => {
    open(makePost({ canManage: true, matchAt: '2000-01-01T21:00:00Z' }))
    const bodies: unknown[] = []
    server.use(http.patch(POST, async ({ request }) => (bodies.push(await request.json()), HttpResponse.json(makePost()))))
    renderRoute('/posts/1/edit')
    await screen.findByLabelText('날짜')

    await userEvent.click(submit('저장'))

    expect(await screen.findByText('지난 시간은 고를 수 없어요.')).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
  })

  it('수정할 권한이 없으면 안내한다', async () => {
    open(makePost({ canManage: false }))

    renderRoute('/posts/1/edit')

    expect(await screen.findByText('팀장이나 운영진만 수정할 수 있어요.')).toBeInTheDocument()
    expect(screen.queryByLabelText('날짜')).not.toBeInTheDocument()
  })

  it('모집 중이 아닌 글은 수정할 수 없다고 안내한다', async () => {
    open(makePost({ status: 'CLOSED', canManage: true }))

    renderRoute('/posts/1/edit')

    expect(await screen.findByText('모집 중인 글만 수정할 수 있어요.')).toBeInTheDocument()
    expect(screen.queryByLabelText('날짜')).not.toBeInTheDocument()
  })

  it('저장할 때 이미 마감됐다고 서버가 알려 주면 그 이유를 보여 준다', async () => {
    open(makePost({ canManage: true, matchAt: '2099-01-01T21:00:00Z' }))
    server.use(
      http.patch(POST, () =>
        HttpResponse.json({ code: 'POST_NOT_OPEN', message: '모집 중인 글만 바꿀 수 있어요.' }, { status: 409 }),
      ),
    )
    renderRoute('/posts/1/edit')
    await screen.findByLabelText('날짜')

    await userEvent.click(submit('저장'))

    expect(await screen.findByRole('alert')).toHaveTextContent('모집 중인 글만 바꿀 수 있어요.')
  })

  it('없는 글이면 찾을 수 없다고 알려 준다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])
    server.use(http.get(POST, () => HttpResponse.json({ code: 'POST_NOT_FOUND', message: '없어요.' }, { status: 404 })))

    renderRoute('/posts/1/edit')

    expect(await screen.findByRole('heading', { level: 1, name: '글을 찾을 수 없어요' })).toBeInTheDocument()
  })

  it('잘못된 번호는 서버에 묻지 않고 찾을 수 없다고 한다', async () => {
    signIn([team(LIGHTNING, 'LEADER')])

    renderRoute('/posts/abc/edit')

    expect(await screen.findByRole('heading', { level: 1, name: '글을 찾을 수 없어요' })).toBeInTheDocument()
  })
})
