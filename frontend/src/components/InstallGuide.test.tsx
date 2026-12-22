import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { createQueryClient } from '../api/queryClient'
import { dismissBanner, type DeviceInfo } from '../pwa/installGuide'
import type { PushEnv } from '../pwa/push'
import { server } from '../test/server'
import { InstallBanner, NotificationSection } from './InstallGuide'

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
const IPHONE_SAFARI: DeviceInfo = { userAgent: IPHONE_UA, maxTouchPoints: 5, standalone: false }
const IPHONE_STANDALONE: DeviceInfo = { ...IPHONE_SAFARI, standalone: true }
const ANDROID_DEVICE: DeviceInfo = {
  userAgent:
    'Mozilla/5.0 (Linux; Android 15; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  maxTouchPoints: 5,
  standalone: false,
}

const banner = () => screen.queryByRole('region', { name: '홈 화면에 추가 안내' })

afterEach(() => localStorage.clear())

test('아이폰 사파리에서 띠가 보이고 닫으면 사라진 채로 남는다', async () => {
  const { unmount } = render(<InstallBanner device={IPHONE_SAFARI} />)
  expect(banner()).toHaveTextContent('홈 화면에 추가하면 경기·신청 알림을 받을 수 있어요')
  // 공유 버튼 위치는 기기마다 달라서(아이폰 사파리 아래, 아이패드 위, 크롬 주소창 옆) 위치를 쓰지 않는다.
  expect(within(banner()!).getByText('[공유] → [홈 화면에 추가]')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: '안내 닫기' }))
  expect(banner()).not.toBeInTheDocument()
  unmount()
  render(<InstallBanner device={IPHONE_SAFARI} />)
  expect(banner()).not.toBeInTheDocument()
})

test.each([
  ['안드로이드', ANDROID_DEVICE],
  ['홈 화면에서 연 아이폰', IPHONE_STANDALONE],
])('%s에서는 띠가 없다', (_, device) => {
  render(<InstallBanner device={device} />)
  expect(banner()).not.toBeInTheDocument()
})

function renderSection(device: DeviceInfo, options: Parameters<typeof fakeEnv>[1] = {}, publicKey: string | null = KEY) {
  server.use(http.get('*/api/v1/push/public-key', () => HttpResponse.json({ publicKey })))
  const made = fakeEnv(device, options)
  render(
    <QueryClientProvider client={createQueryClient({ retry: false })}>
      <NotificationSection env={made.env} />
    </QueryClientProvider>,
  )
  return made
}

const KEY = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'
const DESKTOP: DeviceInfo = { userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0', maxTouchPoints: 0, standalone: false }

function fakeEnv(
  device: DeviceInfo,
  {
    permission = 'default' as NotificationPermission,
    answer = 'granted' as NotificationPermission,
    subscribed = false,
    supported = true,
  } = {},
) {
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
    toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: vi.fn().mockResolvedValue(true),
  }
  let current: typeof subscription | null = subscribed ? subscription : null
  const pushManager = {
    getSubscription: vi.fn(async () => current),
    subscribe: vi.fn(async () => {
      current = subscription
      return subscription
    }),
  }
  subscription.unsubscribe.mockImplementation(async () => {
    current = null
    return true
  })
  const registration = { pushManager }
  const env: PushEnv = {
    device,
    serviceWorker: supported
      ? { ready: Promise.resolve(registration), getRegistration: () => Promise.resolve(registration) }
      : undefined,
    hasPushManager: supported,
    notification: supported ? { permission, requestPermission: vi.fn().mockResolvedValue(answer) } : undefined,
  }
  return { env, pushManager }
}

test('내 정보의 안내는 띠를 닫아도 보인다', async () => {
  dismissBanner()
  renderSection(IPHONE_SAFARI)
  expect(await screen.findByRole('heading', { name: '알림' })).toBeInTheDocument()
  expect(screen.getByText(/^\[공유\] → \[홈 화면에 추가\]$/)).toBeInTheDocument()
})

test('알림을 지원하지 않는 브라우저', async () => {
  renderSection(ANDROID_DEVICE, { supported: false })
  expect(
    await screen.findByText('이 브라우저는 알림을 지원하지 않아요. 알림 목록에서 확인해 주세요'),
  ).toBeInTheDocument()
})

test('서버에서 푸시가 꺼져 있으면 켤 수 없다고 안내한다', async () => {
  renderSection(DESKTOP, {}, null)
  expect(await screen.findByText('지금은 알림을 켤 수 없어요. 알림 목록에서 확인해 주세요')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '알림 받기' })).not.toBeInTheDocument()
})

test('브라우저에서 거부했으면 설정을 안내한다', async () => {
  renderSection(DESKTOP, { permission: 'denied' })
  expect(await screen.findByText('브라우저 설정에서 알림을 허용해 주세요')).toBeInTheDocument()
})

test('홈 화면 앱의 아이폰에서 알림 받기를 누르면 받는 중으로 바뀐다', async () => {
  server.use(http.post('*/api/v1/push/subscriptions', () => new HttpResponse(null, { status: 204 })))
  renderSection(IPHONE_STANDALONE)

  await userEvent.click(await screen.findByRole('button', { name: '알림 받기' }))

  expect(await screen.findByText('이 기기에서 알림을 받고 있어요')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '끄기' })).toBeInTheDocument()
})

test('받는 중에 끄면 알림 받기로 돌아간다', async () => {
  server.use(http.post('*/api/v1/push/subscriptions/remove', () => new HttpResponse(null, { status: 204 })))
  renderSection(DESKTOP, { permission: 'granted', subscribed: true })

  await userEvent.click(await screen.findByRole('button', { name: '끄기' }))

  expect(await screen.findByRole('button', { name: '알림 받기' })).toBeInTheDocument()
})

test('켜지 못하면 다시 시도하라고 알린다', async () => {
  server.use(http.post('*/api/v1/push/subscriptions', () => new HttpResponse(null, { status: 500 })))
  renderSection(DESKTOP)

  await userEvent.click(await screen.findByRole('button', { name: '알림 받기' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('알림을 켜지 못했어요. 다시 시도해 주세요')
  expect(screen.getByRole('button', { name: '알림 받기' })).toBeEnabled()
})
