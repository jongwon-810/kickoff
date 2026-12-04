import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MapOrigin, MapStadium } from '../components/StadiumMap'
import { renderRoute } from '../test/renderRoute'
import { server } from '../test/server'

const STADIUMS = '*/api/v1/stadiums'

// 지도는 카카오 SDK가 필요해 가짜로 바꾼다. 받은 값을 화면에 드러내고, 핀 누르기를 흉내 내는 버튼만 둔다.
vi.mock('../components/StadiumMap', () => ({
  StadiumMap: (props: {
    origin: MapOrigin | null
    stadiums: MapStadium[]
    selectedId: number | null
    onSelect: (id: number) => void
  }) => (
    <div data-testid="map" data-origin={props.origin?.label ?? ''} data-selected={props.selectedId ?? ''}>
      <span data-testid="map-names">{props.stadiums.map((s) => s.name).join(',')}</span>
      {props.stadiums.map((s) => (
        <button key={s.id} type="button" data-testid={`pin-${s.id}`} onClick={() => props.onSelect(s.id)}>
          핀 {s.id}
        </button>
      ))}
    </div>
  ),
}))

const stadium = (id: number, name: string, address: string) => ({
  id,
  name,
  address,
  region: '서울 중구',
  latitude: 37.57,
  longitude: 126.98,
  surface: 'UNKNOWN',
  source: 'PUBLIC',
})
const NEAR = { ...stadium(1, '시청 앞 구장', '서울특별시 중구 세종대로 110'), distanceMeters: 411 }
const FAR = { ...stadium(2, '은평구립축구장', '서울특별시 은평구 진관1로 46'), distanceMeters: 8600 }
const page = (items: object[], totalElements = items.length) => ({ items, page: 0, size: 50, totalElements })

let requests: URL[]

/** 요청을 기록하고, 요청 주소에 맞는 응답을 돌려준다. */
function stadiumApi(respond: (url: URL) => object) {
  server.use(
    http.get(STADIUMS, ({ request }) => {
      const url = new URL(request.url)
      requests.push(url)
      return HttpResponse.json(respond(url))
    }),
  )
}

function mockGeolocation(getCurrentPosition: (ok: PositionCallback, fail: PositionErrorCallback) => void) {
  const spy = vi.fn(getCurrentPosition)
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: spy } })
  return spy
}

const position = (latitude: number, longitude: number) => ({ coords: { latitude, longitude } }) as GeolocationPosition
const failure = (code: number) => ({ code, PERMISSION_DENIED: 1 }) as GeolocationPositionError

const names = () => screen.getByTestId('map-names').textContent
/** 이름·주소 검색 요청만 모은다. 화면에 들어오면 내 주변 검색이 먼저 한 번 나간다. */
const keywordRequests = () => requests.filter((url) => url.searchParams.has('keyword'))

beforeEach(() => {
  requests = []
  server.use(http.post('*/api/v1/auth/reissue', () => new HttpResponse(null, { status: 401 })))
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'geolocation')
})

describe('구장 찾기 화면 - 내 주변', () => {
  it('위치를 묻지 않고 서울시청 기준 반경 10km의 구장을 보여 준다', async () => {
    const geolocation = mockGeolocation(() => {})
    stadiumApi(() => page([NEAR, FAR]))

    renderRoute('/stadiums')

    expect(await screen.findByRole('heading', { level: 1, name: '구장 찾기' })).toBeInTheDocument()
    expect(await screen.findByText('2곳')).toBeInTheDocument()
    expect(Object.fromEntries(requests[0].searchParams)).toEqual({
      lat: '37.5663',
      lng: '126.9779',
      radius: '10000',
      size: '50',
    })
    expect(screen.getByText('서울시청 기준')).toBeInTheDocument()
    const first = screen.getByRole('button', { name: /시청 앞 구장/ })
    expect(first).toHaveTextContent('서울특별시 중구 세종대로 110')
    expect(first).toHaveTextContent('411m')
    expect(screen.getByRole('button', { name: /은평구립축구장/ })).toHaveTextContent('8.6km')
    expect(screen.getByTestId('map')).toHaveAttribute('data-origin', '서울시청')
    expect(names()).toBe('시청 앞 구장,은평구립축구장')
    expect(geolocation).not.toHaveBeenCalled()
  })

  it('왼쪽 위 뒤로 가기가 홈으로 이어진다', async () => {
    stadiumApi(() => page([NEAR]))
    renderRoute('/stadiums')
    await screen.findByText('1곳')

    expect(screen.getByRole('link', { name: '뒤로' })).toHaveAttribute('href', '/')
  })

  it('반경을 바꾸면 그 반경으로 다시 찾는다', async () => {
    stadiumApi(() => page([NEAR]))
    renderRoute('/stadiums')
    await screen.findByText('1곳')

    await userEvent.selectOptions(screen.getByLabelText('반경'), '3km')

    await waitFor(() => expect(requests.at(-1)?.searchParams.get('radius')).toBe('3000'))
  })

  it('새 조건의 결과가 오기 전에는 이전 조건의 목록을 보여 주지 않는다', async () => {
    server.use(
      http.get(STADIUMS, async ({ request }) => {
        if (new URL(request.url).searchParams.get('radius') === '3000') {
          await delay(150)
          return HttpResponse.json(page([FAR]))
        }
        return HttpResponse.json(page([NEAR]))
      }),
    )
    renderRoute('/stadiums')
    await screen.findByRole('button', { name: /시청 앞 구장/ })

    await userEvent.selectOptions(screen.getByLabelText('반경'), '3km')

    expect(screen.queryByRole('button', { name: /시청 앞 구장/ })).not.toBeInTheDocument()
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /은평구립축구장/ })).toBeInTheDocument()
  })

  it('내 위치로 보기를 누르면 그 좌표로 다시 찾는다', async () => {
    mockGeolocation((ok) => ok(position(37.5, 127.03)))
    stadiumApi(() => page([NEAR]))
    renderRoute('/stadiums')
    await screen.findByText('서울시청 기준')

    await userEvent.click(screen.getByRole('button', { name: '내 위치로 보기' }))

    expect(await screen.findByText('내 위치 기준')).toBeInTheDocument()
    await waitFor(() => {
      expect(requests.at(-1)?.searchParams.get('lat')).toBe('37.5')
      expect(requests.at(-1)?.searchParams.get('lng')).toBe('127.03')
    })
    expect(screen.getByTestId('map')).toHaveAttribute('data-origin', '내 위치')
  })

  it.each([
    [1, '위치 권한이 없어서 내 위치를 쓸 수 없어요.'],
    [2, '내 위치를 알 수 없어요.'],
    [3, '내 위치를 확인하는 데 시간이 너무 오래 걸려요.'],
  ])('위치 오류 %i는 이유를 알리고 기준을 바꾸지 않는다', async (code, message) => {
    mockGeolocation((_, fail) => fail(failure(code)))
    stadiumApi(() => page([NEAR]))
    renderRoute('/stadiums')
    await screen.findByText('1곳')

    await userEvent.click(screen.getByRole('button', { name: '내 위치로 보기' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByText('서울시청 기준')).toBeInTheDocument()
    expect(requests).toHaveLength(1)
  })

  it('위치를 지원하지 않는 기기에서도 알리고 목록은 그대로 쓴다', async () => {
    stadiumApi(() => page([NEAR]))
    renderRoute('/stadiums')
    await screen.findByText('1곳')

    await userEvent.click(screen.getByRole('button', { name: '내 위치로 보기' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('이 기기에서는 위치를 쓸 수 없어요.')
    expect(screen.getByRole('button', { name: /시청 앞 구장/ })).toBeInTheDocument()
  })

  it('위치를 확인하는 동안 버튼을 막는다', async () => {
    mockGeolocation(() => {})
    stadiumApi(() => page([NEAR]))
    renderRoute('/stadiums')
    await screen.findByText('1곳')

    await userEvent.click(screen.getByRole('button', { name: '내 위치로 보기' }))

    expect(screen.getByRole('button', { name: '위치 확인 중…' })).toBeDisabled()
  })

  it('반경 안에 구장이 없으면 알린다', async () => {
    stadiumApi(() => page([]))

    renderRoute('/stadiums')

    expect(await screen.findByText('찾은 구장이 없어요')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('전체가 50곳을 넘으면 일부만 보여 준다고 알린다', async () => {
    stadiumApi(() => page([NEAR], 120))

    renderRoute('/stadiums')

    expect(await screen.findByText('120곳 중 가까운 1곳만 보여 드려요')).toBeInTheDocument()
  })

  it('서버 오류는 알리고 다시 시도할 수 있다', async () => {
    server.use(
      http.get(STADIUMS, () => HttpResponse.json({ code: 'INTERNAL_ERROR', message: '서버 오류' }, { status: 500 }), {
        once: true,
      }),
      http.get(STADIUMS, () => HttpResponse.json(page([NEAR]))),
    )
    renderRoute('/stadiums')
    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류')

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByRole('button', { name: /시청 앞 구장/ })).toBeInTheDocument()
  })

  it('목록 항목을 누르면 선택하고 지도에 알린다', async () => {
    stadiumApi(() => page([NEAR, FAR]))
    renderRoute('/stadiums')
    const item = await screen.findByRole('button', { name: /은평구립축구장/ })
    expect(item).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(item)

    expect(item).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /시청 앞 구장/ })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('map')).toHaveAttribute('data-selected', '2')
  })

  it('지도의 핀을 누르면 목록의 그 항목이 선택된다', async () => {
    stadiumApi(() => page([NEAR, FAR]))
    renderRoute('/stadiums')
    await screen.findByText('2곳')

    await userEvent.click(screen.getByTestId('pin-1'))

    expect(screen.getByRole('button', { name: /시청 앞 구장/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('조건이 바뀌면 선택이 풀린다', async () => {
    stadiumApi(() => page([NEAR, FAR]))
    renderRoute('/stadiums')
    await userEvent.click(await screen.findByRole('button', { name: /은평구립축구장/ }))

    await userEvent.selectOptions(screen.getByLabelText('반경'), '5km')

    await waitFor(() => expect(screen.getByTestId('map')).toHaveAttribute('data-selected', ''))
  })
})

describe('구장 찾기 화면 - 이름·주소', () => {
  async function openSearch() {
    renderRoute('/stadiums')
    await userEvent.click(screen.getByRole('button', { name: '이름·주소' }))
  }

  it('보기를 바꾸면 안내만 보이고 검색 요청은 하지 않는다', async () => {
    stadiumApi(() => page([NEAR]))
    await openSearch()

    expect(screen.getByRole('button', { name: '이름·주소' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '내 주변' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('이름이나 주소로 구장을 찾아보세요.')).toBeInTheDocument()
    expect(keywordRequests()).toHaveLength(0)
  })

  it('검색어로 찾아 거리 없이 이름 순 목록을 보여 준다', async () => {
    stadiumApi(() => page([stadium(3, '잠실어울림축구장', '서울특별시 송파구 탄천동로 211')]))
    await openSearch()

    await userEvent.type(screen.getByLabelText('구장 이름 또는 주소'), ' 잠실 ')
    await userEvent.click(screen.getByRole('button', { name: '검색' }))

    const item = await screen.findByRole('button', { name: /잠실어울림축구장/ })
    expect(Object.fromEntries(keywordRequests()[0].searchParams)).toEqual({ keyword: '잠실', size: '50' })
    expect(within(item).queryByText(/\d(m|km)$/)).not.toBeInTheDocument()
    expect(screen.getByText('1곳')).toBeInTheDocument()
    expect(screen.getByTestId('map')).toHaveAttribute('data-origin', '')
  })

  it.each([['   '], ['가'.repeat(31)]])('쓸 수 없는 검색어는 요청하지 않고 알린다: %s', async (keyword) => {
    stadiumApi(() => page([]))
    await openSearch()

    await userEvent.type(screen.getByLabelText('구장 이름 또는 주소'), keyword)
    await userEvent.click(screen.getByRole('button', { name: '검색' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('검색어는 1~30자로 입력해 주세요.')
    expect(screen.getByLabelText('구장 이름 또는 주소')).toHaveAttribute('aria-invalid', 'true')
    expect(keywordRequests()).toHaveLength(0)
  })

  it('결과가 없으면 알린다', async () => {
    stadiumApi(() => page([]))
    await openSearch()

    await userEvent.type(screen.getByLabelText('구장 이름 또는 주소'), '없는구장')
    await userEvent.click(screen.getByRole('button', { name: '검색' }))

    expect(await screen.findByText('찾은 구장이 없어요')).toBeInTheDocument()
  })

  it('전체가 50곳을 넘으면 일부만 보여 준다고 알린다', async () => {
    stadiumApi(() => page([stadium(3, '잠실어울림축구장', '주소')], 80))
    await openSearch()

    await userEvent.type(screen.getByLabelText('구장 이름 또는 주소'), '축구장')
    await userEvent.click(screen.getByRole('button', { name: '검색' }))

    expect(await screen.findByText('80곳 중 1곳만 보여 드려요')).toBeInTheDocument()
  })

  it('내 주변으로 돌아오면 기준과 반경이 그대로다', async () => {
    mockGeolocation((ok) => ok(position(37.5, 127.03)))
    stadiumApi((url) => (url.searchParams.has('keyword') ? page([]) : page([NEAR])))
    renderRoute('/stadiums')
    await screen.findByText('서울시청 기준')
    await userEvent.click(screen.getByRole('button', { name: '내 위치로 보기' }))
    await screen.findByText('내 위치 기준')
    await userEvent.selectOptions(screen.getByLabelText('반경'), '3km')

    await userEvent.click(screen.getByRole('button', { name: '이름·주소' }))
    await userEvent.click(screen.getByRole('button', { name: '내 주변' }))

    expect(screen.getByText('내 위치 기준')).toBeInTheDocument()
    expect(screen.getByLabelText('반경')).toHaveValue('3')
  })
})
