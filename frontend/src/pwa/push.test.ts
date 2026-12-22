import { http, HttpResponse } from 'msw'
import { server } from '../test/server'
import { base64UrlToBytes, disablePush, enablePush, readPushState, type PushEnv } from './push'

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
const DESKTOP = { userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0', maxTouchPoints: 0, standalone: false }
const PUBLIC_KEY = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc'

type FakeSubscription = { endpoint: string; toJSON: () => object; unsubscribe: ReturnType<typeof vi.fn> }

function fakeSubscription(): FakeSubscription {
  return {
    endpoint: ENDPOINT,
    toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'pkey', auth: 'akey' } }),
    unsubscribe: vi.fn().mockResolvedValue(true),
  }
}

function env({
  device = DESKTOP,
  permission = 'default' as NotificationPermission,
  answer = 'granted' as NotificationPermission,
  subscription = null as FakeSubscription | null,
  serviceWorker = true,
  pushManager = true,
  notification = true,
} = {}) {
  const subscribe = vi.fn().mockResolvedValue(fakeSubscription())
  const pm = { getSubscription: vi.fn().mockResolvedValue(subscription), subscribe }
  const registration = { pushManager: pm }
  const requestPermission = vi.fn().mockResolvedValue(answer)
  const value: PushEnv = {
    device,
    serviceWorker: serviceWorker
      ? { ready: Promise.resolve(registration), getRegistration: () => Promise.resolve(registration) }
      : undefined,
    hasPushManager: pushManager,
    notification: notification ? { permission, requestPermission } : undefined,
  }
  return { value, subscribe, requestPermission }
}

test.each([
  ['iOS 홈 화면 추가 전', env({ device: { userAgent: IPHONE_UA, maxTouchPoints: 5, standalone: false } }), PUBLIC_KEY, 'install'],
  ['서비스 워커 없음', env({ serviceWorker: false }), PUBLIC_KEY, 'unsupported'],
  ['PushManager 없음', env({ pushManager: false }), PUBLIC_KEY, 'unsupported'],
  ['Notification 없음', env({ notification: false }), PUBLIC_KEY, 'unsupported'],
  ['서버에 키 없음', env(), null, 'unavailable'],
  ['거부함', env({ permission: 'denied' }), PUBLIC_KEY, 'denied'],
  ['구독 있음', env({ permission: 'granted', subscription: fakeSubscription() }), PUBLIC_KEY, 'on'],
  ['허용 전', env(), PUBLIC_KEY, 'off'],
] as const)('%s → %s', async (_name, { value }, key, expected) => {
  expect(await readPushState(value, key)).toBe(expected)
})

test('공개 키를 바이트로 바꾼다', () => {
  const bytes = base64UrlToBytes(PUBLIC_KEY)
  expect(bytes).toHaveLength(65)
  expect(bytes[0]).toBe(4)
})

test('허용하면 구독하고 서버에 저장한다', async () => {
  let saved: unknown
  server.use(
    http.post('*/api/v1/push/subscriptions', async ({ request }) => {
      saved = await request.json()
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { value, subscribe } = env()

  expect(await enablePush(value, PUBLIC_KEY)).toBe('on')

  expect(subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(PUBLIC_KEY) })
  expect(saved).toEqual({ endpoint: ENDPOINT, keys: { p256dh: 'pkey', auth: 'akey' } })
})

test('거부하면 구독하지 않는다', async () => {
  const { value, subscribe } = env({ answer: 'denied' })
  expect(await enablePush(value, PUBLIC_KEY)).toBe('denied')
  expect(subscribe).not.toHaveBeenCalled()
})

test('허용 창을 그냥 닫으면 그대로 꺼져 있다', async () => {
  const { value, subscribe } = env({ answer: 'default' })
  expect(await enablePush(value, PUBLIC_KEY)).toBe('off')
  expect(subscribe).not.toHaveBeenCalled()
})

test('서버 저장에 실패하면 기기 구독도 되돌리고 오류를 낸다', async () => {
  server.use(http.post('*/api/v1/push/subscriptions', () => new HttpResponse(null, { status: 500 })))
  const created = fakeSubscription()
  const { value, subscribe } = env()
  subscribe.mockResolvedValue(created)

  await expect(enablePush(value, PUBLIC_KEY)).rejects.toThrow()
  expect(created.unsubscribe).toHaveBeenCalled()
})

test('끄면 서버에서 지운 뒤 기기 구독을 푼다', async () => {
  const order: string[] = []
  server.use(
    http.post('*/api/v1/push/subscriptions/remove', async ({ request }) => {
      expect(await request.json()).toEqual({ endpoint: ENDPOINT })
      order.push('server')
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const subscription = fakeSubscription()
  subscription.unsubscribe.mockImplementation(async () => {
    order.push('device')
    return true
  })
  const { value } = env({ permission: 'granted', subscription })

  await disablePush(value)

  expect(order).toEqual(['server', 'device'])
})
