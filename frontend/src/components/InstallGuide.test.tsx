import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { dismissBanner, type DeviceInfo } from '../pwa/installGuide'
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

test('내 정보의 안내는 띠를 닫아도 보인다', () => {
  dismissBanner()
  render(<NotificationSection device={IPHONE_SAFARI} />)
  expect(screen.getByRole('heading', { name: '알림' })).toBeInTheDocument()
  expect(screen.getByText(/^\[공유\] → \[홈 화면에 추가\]$/)).toBeInTheDocument()
})

test('안내가 필요 없으면 알림 칸을 그리지 않는다', () => {
  render(<NotificationSection device={ANDROID_DEVICE} />)
  expect(screen.queryByRole('heading', { name: '알림' })).not.toBeInTheDocument()
})
