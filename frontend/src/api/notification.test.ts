import { formatNotificationTime } from './notification'

const NOW = new Date('2026-12-22T03:00:00Z')
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString()

test.each([
  [ago(30_000), '방금'],
  [ago(5 * 60_000), '5분 전'],
  [ago(3 * 3_600_000), '3시간 전'],
  [ago(2 * 86_400_000), '12/20'],
])('%s → %s', (createdAt, expected) => {
  expect(formatNotificationTime(createdAt, NOW)).toBe(expected)
})

test('하루가 지난 날짜는 한국 시간 날짜다', () => {
  // 12/20 15:30 UTC는 한국 시간 12/21 00:30이다.
  expect(formatNotificationTime('2026-12-20T15:30:00Z', NOW)).toBe('12/21')
})
