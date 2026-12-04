import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MapStadium } from '../components/StadiumMap'
import { makePost, pagedPosts } from '../test/postFixtures'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'

// 지도는 카카오 SDK가 필요해 가짜로 바꾼다. 받은 값만 화면에 드러낸다.
vi.mock('../components/StadiumMap', () => ({
  StadiumMap: (props: { stadiums: MapStadium[]; selectedId: number | null }) => (
    <div
      data-testid="map"
      data-names={props.stadiums.map((s) => s.name).join(',')}
      data-selected={props.selectedId ?? ''}
    />
  ),
}))

const POST = '*/api/v1/posts/1'

const postApi = (body: object, status = 200) =>
  server.use(http.get(POST, () => HttpResponse.json(body, { status })))

beforeEach(() => {
  server.use(
    http.post('*/api/v1/auth/reissue', () => new HttpResponse(null, { status: 401 })),
    http.get('*/api/v1/posts', () => HttpResponse.json(pagedPosts([]))),
  )
})

describe('모집글 상세', () => {
  it('팀의 믿을 만한 정도와 경기 정보를 보여 준다', async () => {
    postApi(makePost({ note: '아침 같이 먹어요', canManage: false }))

    renderRoute('/posts/1')

    expect(await screen.findByRole('heading', { level: 1, name: '번개FC' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '팀 보기' })).toHaveAttribute('href', '/teams/10')
    expect(screen.getByText('4.6')).toBeInTheDocument()
    expect(screen.getByText('평가 5건')).toBeInTheDocument()
    expect(screen.getByText('노쇼 1')).toBeInTheDocument()
    expect(screen.getByText('당일 취소 2')).toBeInTheDocument()
    expect(screen.getByText('서울 마포구 · 중급')).toBeInTheDocument()
    expect(screen.getByText('12/6 일 06:00 – 08:00')).toBeInTheDocument()
    expect(screen.getByText('손기정체육공원')).toBeInTheDocument()
    expect(screen.getByText('서울특별시 중구 청파로 456')).toBeInTheDocument()
    expect(screen.getByText('11:11')).toBeInTheDocument()
    expect(screen.getByText('반반')).toBeInTheDocument()
    expect(screen.getByText('아침 같이 먹어요')).toBeInTheDocument()
    expect(screen.getByTestId('map')).toHaveAttribute('data-names', '손기정체육공원')
    expect(screen.getByTestId('map')).toHaveAttribute('data-selected', '100')
    expect(screen.getByRole('link', { name: '뒤로' })).toHaveAttribute('href', '/')
  })

  it('평가가 없는 팀은 점수 대신 안내를 보여 준다', async () => {
    postApi(makePost({ host: { ...makePost().host, mannerScore: null, reviewCount: 0 }, canManage: false }))

    renderRoute('/posts/1')

    expect(await screen.findByText('평가 없음')).toBeInTheDocument()
    expect(screen.queryByText(/평가 \d+건/)).not.toBeInTheDocument()
  })

  it('메모가 없으면 메모 칸을 그리지 않는다', async () => {
    postApi(makePost({ canManage: false }))

    renderRoute('/posts/1')
    await screen.findByRole('heading', { level: 1, name: '번개FC' })

    expect(screen.queryByText('메모')).not.toBeInTheDocument()
  })

  it('신청하기는 아직 쓸 수 없다고 알려 준다', async () => {
    postApi(makePost({ canManage: false }))

    renderRoute('/posts/1')

    expect(await screen.findByRole('button', { name: '신청하기' })).toBeDisabled()
    expect(screen.getByText('신청 기능은 곧 열려요.')).toBeInTheDocument()
  })

  it('관리할 수 없는 사람에게는 수정과 삭제가 없다', async () => {
    postApi(makePost({ canManage: false }))

    renderRoute('/posts/1')
    await screen.findByRole('heading', { level: 1, name: '번개FC' })

    expect(screen.queryByRole('link', { name: '수정' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument()
  })

  it('없는 글이면 찾을 수 없다고 알려 준다', async () => {
    postApi({ code: 'POST_NOT_FOUND', message: '모집글을 찾을 수 없습니다.' }, 404)

    renderRoute('/posts/1')

    expect(await screen.findByRole('heading', { level: 1, name: '글을 찾을 수 없어요' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '홈으로' })).toHaveAttribute('href', '/')
  })

  it.each(['abc', '0', '-3', '1.5'])('주소의 번호가 %s이면 서버에 묻지 않고 찾을 수 없다고 한다', async (id) => {
    const asked = vi.fn()
    server.use(http.get('*/api/v1/posts/:id', () => (asked(), HttpResponse.json(makePost()))))

    renderRoute(`/posts/${id}`)

    expect(await screen.findByRole('heading', { level: 1, name: '글을 찾을 수 없어요' })).toBeInTheDocument()
    expect(asked).not.toHaveBeenCalled()
  })

  it('불러오지 못하면 안내하고 다시 시도할 수 있다', async () => {
    server.use(
      http.get(POST, () => HttpResponse.error(), { once: true }),
      http.get(POST, () => HttpResponse.json(makePost({ canManage: false }))),
    )

    renderRoute('/posts/1')
    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.')

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByRole('heading', { level: 1, name: '번개FC' })).toBeInTheDocument()
  })

  it('삭제된 글은 삭제됐다고만 알려 준다', async () => {
    postApi(makePost({ status: 'CANCELED', canManage: true }))

    renderRoute('/posts/1')

    expect(await screen.findByRole('heading', { level: 1, name: '삭제된 글이에요' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument()
    expect(screen.queryByText('손기정체육공원')).not.toBeInTheDocument()
  })

  it('마감된 글은 내용은 보이고 마감됐다고 알려 준다', async () => {
    postApi(makePost({ status: 'CLOSED', canManage: true }))

    renderRoute('/posts/1')

    expect(await screen.findByText('모집이 마감됐어요.')).toBeInTheDocument()
    expect(screen.getByText('손기정체육공원')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '신청하기' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '수정' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument()
  })
})

describe('모집글 상세 - 주최 팀 팀장·운영진', () => {
  it('수정 화면으로 갈 수 있다', async () => {
    postApi(makePost({ canManage: true }))

    renderRoute('/posts/1')

    expect(await screen.findByRole('link', { name: '수정' })).toHaveAttribute('href', '/posts/1/edit')
  })

  it('삭제를 확인하면 글을 지우고 홈으로 간다', async () => {
    postApi(makePost({ canManage: true }))
    let deleted = false
    server.use(http.delete(POST, () => ((deleted = true), new HttpResponse(null, { status: 204 }))))
    const { router } = renderRoute('/posts/1')

    await userEvent.click(await screen.findByRole('button', { name: '삭제' }))
    const panel = screen.getByRole('alertdialog')
    expect(panel).toHaveTextContent('모집글을 삭제할까요?')
    await userEvent.click(within(panel).getByRole('button', { name: '삭제' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(deleted).toBe(true)
  })

  it('삭제를 취소하면 그대로 남는다', async () => {
    postApi(makePost({ canManage: true }))
    renderRoute('/posts/1')

    await userEvent.click(await screen.findByRole('button', { name: '삭제' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '취소' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: '번개FC' })).toBeInTheDocument()
  })

  it('삭제에 실패하면 이유를 알려 주고 화면에 남는다', async () => {
    postApi(makePost({ canManage: true }))
    server.use(
      http.delete(POST, () =>
        HttpResponse.json({ code: 'POST_NOT_OPEN', message: '모집 중인 글만 바꿀 수 있어요.' }, { status: 409 }),
      ),
    )
    const { router } = renderRoute('/posts/1')

    await userEvent.click(await screen.findByRole('button', { name: '삭제' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('모집 중인 글만 바꿀 수 있어요.')
    expect(router.state.location.pathname).toBe('/posts/1')
  })
})
