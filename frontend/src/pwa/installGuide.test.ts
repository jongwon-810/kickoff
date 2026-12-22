import { dismissBanner, isBannerDismissed, needsInstallGuide } from './installGuide'

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
// iPadOS 사파리는 맥 사파리로 자신을 소개한다. 터치 지점 수로 구분한다.
const IPAD_OR_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

test.each([
  ['아이폰 사파리', IPHONE, 5, false, true],
  ['아이폰 크롬', IPHONE_CHROME, 5, false, true],
  ['아이패드(맥으로 소개)', IPAD_OR_MAC, 5, false, true],
  ['홈 화면에서 연 아이폰', IPHONE, 5, true, false],
  ['맥 사파리', IPAD_OR_MAC, 0, false, false],
  ['안드로이드', ANDROID, 5, false, false],
  ['윈도우 PC', WINDOWS, 0, false, false],
])('%s → %s', (_, userAgent, maxTouchPoints, standalone, expected) => {
  expect(needsInstallGuide({ userAgent, maxTouchPoints, standalone })).toBe(expected)
})

test('띠를 닫으면 기억한다', () => {
  expect(isBannerDismissed()).toBe(false)
  dismissBanner()
  expect(isBannerDismissed()).toBe(true)
})

test('localStorage가 막혀도 예외가 나지 않는다', () => {
  const blocked = () => {
    throw new DOMException('blocked', 'SecurityError')
  }
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
  expect(isBannerDismissed()).toBe(false)
  expect(() => dismissBanner()).not.toThrow()
})
