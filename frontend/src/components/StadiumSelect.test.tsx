import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/queryClient'
import { server } from '../test/server'
import type { MapStadium } from './StadiumMap'
import { StadiumSelect, type PickedStadium } from './StadiumSelect'

vi.mock('./StadiumMap', () => ({
  StadiumMap: (props: { stadiums: MapStadium[] }) => (
    <div data-testid="map">{props.stadiums.map((s) => s.name).join(',')}</div>
  ),
}))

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
const NEAR = [stadium(1, '시청 앞 구장'), stadium(2, '연희구장')]
const FOUND = [stadium(3, '잠실주경기장')]
const page = (items: object[]) => ({ items, page: 0, size: 50, totalElements: items.length })

let requests: URL[]

function stadiumApi() {
  requests = []
  server.use(
    http.get('*/api/v1/stadiums', ({ request }) => {
      const url = new URL(request.url)
      requests.push(url)
      return HttpResponse.json(page(url.searchParams.has('keyword') ? FOUND : NEAR))
    }),
  )
}

function Harness({ initial = null }: { initial?: PickedStadium | null }) {
  const [value, setValue] = useState<PickedStadium | null>(initial)
  return <StadiumSelect value={value} onPick={(s) => setValue({ id: s.id, name: s.name, address: s.address })} />
}

function renderSelect(initial: PickedStadium | null = null) {
  stadiumApi()
  render(
    <QueryClientProvider client={createQueryClient({ retry: false })}>
      <Harness initial={initial} />
    </QueryClientProvider>,
  )
}

const summary = () => screen.getByRole('status', { name: '고른 구장' })

describe('구장 고르기(폼)', () => {
  it('처음에는 검색창 하나와 서울시청 기준 가까운 구장이 보이고, 찾는 방법을 고르지 않는다', async () => {
    renderSelect()

    expect(await screen.findByRole('button', { name: /연희구장/ })).toBeInTheDocument()
    expect(screen.getByLabelText('구장 이름 또는 주소')).toBeInTheDocument()
    expect(screen.getByText('서울시청 기준')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '찾는 방법' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('반경')).not.toBeInTheDocument()
    expect(Object.fromEntries(requests[0].searchParams)).toMatchObject({ radius: '10000', size: '50' })
    expect(screen.queryByRole('status', { name: '고른 구장' })).not.toBeInTheDocument()
  })

  it('검색어를 입력하면 이름·주소로 찾은 구장을 보여 주고, 지우면 가까운 구장으로 돌아간다', async () => {
    renderSelect()
    await screen.findByRole('button', { name: /연희구장/ })

    await userEvent.type(screen.getByLabelText('구장 이름 또는 주소'), '잠실')

    expect(await screen.findByRole('button', { name: /잠실주경기장/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /연희구장/ })).not.toBeInTheDocument()
    expect(requests.at(-1)!.searchParams.get('keyword')).toBe('잠실')

    await userEvent.clear(screen.getByLabelText('구장 이름 또는 주소'))

    expect(await screen.findByRole('button', { name: /연희구장/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /잠실주경기장/ })).not.toBeInTheDocument()
  })

  it('검색어가 30자를 넘으면 안내하고 찾지 않는다', async () => {
    renderSelect()
    await screen.findByRole('button', { name: /연희구장/ })

    await userEvent.click(screen.getByLabelText('구장 이름 또는 주소'))
    await userEvent.paste('가'.repeat(31))

    expect(await screen.findByText('검색어는 30자까지 입력할 수 있어요.')).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(requests.some((url) => url.searchParams.has('keyword'))).toBe(false)
  })

  it('구장을 고르면 목록과 지도를 접고 고른 구장만 보여 준다', async () => {
    renderSelect()

    await userEvent.click(await screen.findByRole('button', { name: /연희구장/ }))

    expect(summary()).toHaveTextContent('연희구장')
    expect(summary()).toHaveTextContent('서울특별시 연희구장 주소')
    expect(screen.queryByTestId('map')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('구장 이름 또는 주소')).not.toBeInTheDocument()
  })

  it('다른 구장 고르기를 누르면 다시 펼쳐지고, 새로 고른 구장으로 바뀐다', async () => {
    renderSelect()
    await userEvent.click(await screen.findByRole('button', { name: /연희구장/ }))

    await userEvent.click(screen.getByRole('button', { name: '다른 구장 고르기' }))
    await userEvent.click(await screen.findByRole('button', { name: /시청 앞 구장/ }))

    expect(summary()).toHaveTextContent('시청 앞 구장')
    expect(screen.queryByRole('button', { name: '다른 구장 고르기' })).toBeInTheDocument()
  })

  it('이미 정해진 구장으로 시작하면 접힌 채이고 구장을 묻지 않는다', async () => {
    renderSelect({ id: 9, name: '손기정체육공원', address: '서울특별시 중구 청파로 456' })

    expect(summary()).toHaveTextContent('손기정체육공원')
    expect(screen.queryByTestId('map')).not.toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(requests).toHaveLength(0)

    await userEvent.click(screen.getByRole('button', { name: '다른 구장 고르기' }))

    await waitFor(() => expect(requests.length).toBeGreaterThan(0))
    expect(await screen.findByRole('button', { name: /연희구장/ })).toBeInTheDocument()
  })
})
