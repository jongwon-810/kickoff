// 앱 tsconfig에는 node 타입이 없어서 Vite의 ?raw로 서비스 워커 글을 읽는다.
import source from '../../public/sw.js?raw'

const ORIGIN = 'https://kickoff-bay.vercel.app'

type Handler = (event: unknown) => void
let handlers: Record<string, Handler>
const showNotification = vi.fn()
const matchAll = vi.fn()
const openWindow = vi.fn()

beforeEach(() => {
  handlers = {}
  showNotification.mockReset()
  matchAll.mockReset()
  openWindow.mockReset()
  const fakeSelf = {
    addEventListener: (type: string, handler: Handler) => {
      handlers[type] = handler
    },
    skipWaiting: vi.fn(),
    location: { origin: ORIGIN },
    registration: { showNotification },
    clients: { matchAll, openWindow, claim: vi.fn() },
  }
  new Function('self', source)(fakeSelf)
})

/** 이벤트를 보내고 waitUntil에 받은 약속이 끝날 때까지 기다린다. */
async function dispatch(type: string, fields: object) {
  const pending: Promise<unknown>[] = []
  handlers[type]({ ...fields, waitUntil: (promise: Promise<unknown>) => pending.push(promise) })
  await Promise.all(pending)
}

const push = (data: unknown) => dispatch('push', { data })
const close = vi.fn()
const click = (data: unknown) => dispatch('notificationclick', { notification: { data, close } })

test('푸시 데이터로 알림을 띄운다', async () => {
  await push({ json: () => ({ title: '킥오프', body: 'FC한강이 신청했어요', url: '/requests' }) })
  expect(showNotification).toHaveBeenCalledWith(
    '킥오프',
    expect.objectContaining({
      body: 'FC한강이 신청했어요',
      data: { url: '/requests' },
      icon: '/icons/icon-192.png',
    }),
  )
})

test.each([
  ['데이터 없음', null],
  [
    'JSON 아님',
    {
      json: () => {
        throw new SyntaxError('bad')
      },
    },
  ],
])('%s이면 기본 알림을 띄운다', async (_, data) => {
  await push(data)
  expect(showNotification).toHaveBeenCalledWith(
    '킥오프',
    expect.objectContaining({ body: '새 알림이 있어요', data: { url: '/' } }),
  )
})

test.each(['https://evil.com/x', '//evil.com/x', 'javascript:alert(1)', '', '/\\evil.com', '/\t/evil.com'])(
  '앱 밖 주소 "%s"는 /로 바꾼다',
  async (url) => {
    await push({ json: () => ({ body: '알림', url }) })
    expect(showNotification).toHaveBeenCalledWith(
      '킥오프',
      expect.objectContaining({ data: { url: '/' } }),
    )
  },
)

test('열린 창이 있으면 그 창으로 이동해 앞으로 가져온다', async () => {
  const win = { url: `${ORIGIN}/`, navigate: vi.fn(), focus: vi.fn() }
  win.navigate.mockResolvedValue(win)
  win.focus.mockResolvedValue(win)
  matchAll.mockResolvedValue([win])
  await click({ url: '/games/3' })
  expect(win.navigate).toHaveBeenCalledWith('/games/3')
  expect(win.focus).toHaveBeenCalled()
  expect(openWindow).not.toHaveBeenCalled()
})

test('열린 창이 없으면 새 창을 연다', async () => {
  matchAll.mockResolvedValue([])
  await click({ url: '/games/3' })
  expect(openWindow).toHaveBeenCalledWith('/games/3')
})

test('누르면 알림을 닫는다', async () => {
  matchAll.mockResolvedValue([])
  close.mockReset()
  await click({ url: '/' })
  expect(close).toHaveBeenCalled()
})

test('fetch 처리기가 없다(캐시하지 않는다)', () => {
  expect(Object.keys(handlers)).toEqual(expect.arrayContaining(['push', 'notificationclick']))
  expect(Object.keys(handlers)).not.toContain('fetch')
})

test('누른 알림의 주소가 앱 밖이면 첫 화면을 연다', async () => {
  matchAll.mockResolvedValue([])
  await click({ url: '/\\evil.com' })
  expect(openWindow).toHaveBeenCalledWith('/')
})

test('열린 창으로 이동하지 못하면 새 창을 연다', async () => {
  // 서비스 워커가 제어하지 않는 창에서는 navigate가 거부된다.
  const win = { url: `${ORIGIN}/`, navigate: vi.fn(), focus: vi.fn() }
  win.navigate.mockRejectedValue(new TypeError('not controlled'))
  win.focus.mockResolvedValue(win)
  matchAll.mockResolvedValue([win])
  await click({ url: '/games/3' })
  expect(openWindow).toHaveBeenCalledWith('/games/3')
})

test('창을 먼저 앞으로 가져온 뒤 이동한다', async () => {
  const order: string[] = []
  const win = { url: `${ORIGIN}/`, navigate: vi.fn(), focus: vi.fn() }
  win.focus.mockImplementation(async () => (order.push('focus'), win))
  win.navigate.mockImplementation(async () => (order.push('navigate'), win))
  matchAll.mockResolvedValue([win])
  await click({ url: '/games/3' })
  expect(order).toEqual(['focus', 'navigate'])
})

test('푸시가 오면 열린 창마다 알려서 화면을 갱신하게 한다', async () => {
  const win = { url: `${ORIGIN}/`, postMessage: vi.fn() }
  const other = { url: `${ORIGIN}/games/3`, postMessage: vi.fn() }
  matchAll.mockResolvedValue([win, other])

  await push({ json: () => ({ body: '새 알림', url: '/games/3' }) })

  expect(matchAll).toHaveBeenCalledWith({ type: 'window', includeUncontrolled: true })
  expect(win.postMessage).toHaveBeenCalledWith({ type: 'notification' })
  expect(other.postMessage).toHaveBeenCalledWith({ type: 'notification' })
  expect(showNotification).toHaveBeenCalled()
})
